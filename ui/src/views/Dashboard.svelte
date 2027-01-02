<script lang="ts">
  import { shopOnSite } from "../lib/away";
  import { IS_WEB, whoAmI } from "../lib/webseller";
  import LivePreview from "./LivePreview.svelte";
  import { SITE as SITE_URL } from "../lib/site";
  import { loadShopStats, siteDay, type ShopStats } from "../lib/shopstats";
  import type { Api, Item, Order, Product, Store } from "../lib/api";
  import { b64, isHotOrder, item, isPhysical, keptCents, NO_MARKS, orderFiat, sameHash, shipByDate, type OrderMarks } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { fill, lang, t } from "../lib/i18n";
  import { b64 as b64h } from "../lib/api";
  import Cover from "./Cover.svelte";
  import UpdateBanner from "./UpdateBanner.svelte";
  import { vaultAt, vaultOn } from "../lib/vault";
  import { stripeStatus } from "../lib/stripeconnect";
  import { lateRule } from "../lib/late";
  import { focusOf } from "../lib/more";
  import Setup from "./Setup.svelte";
  import { carryDone } from "../lib/carry";
  import { setup, stepsReal } from "../lib/setup";

  type Go = "shop" | "editshop" | "fin-pay" | "sales" | "settings" | "import" | "msgs" | "stats" | "marketing" | "reports" | "visibility" | "set-options";
  let { api, go, only = "" }: { api: Api; go: (v: Go) => void; only?: string } = $props();

  type Sale = { order: Item<Order>; product: Product | null; done: boolean; marks: OrderMarks };
  let store = $state<Item<Store> | null>(null);
  let products: Item<Product>[] = $state([]);
  let sales: Sale[] = $state([]);
  let hasFile: Record<string, boolean> = $state({});
  let rating = $state({ avg: 0, n: 0 });
  let loaded = $state(false);
  // Days since the last full backup (-1: never). Shown as a task after 7 days.
  const lastBackup = Number(localStorage.getItem("peercraft.lastBackup") || 0);
  const backupDays: number | null = lastBackup ? Math.floor((Date.now() - lastBackup) / 86_400_000) : -1;
  let days = $state(30);
  // Order e-mails (Settings > Order e-mails): off = the seller misses orders while the app is closed.
  let mailOff = $state(false);
  $effect(() => {
    const id = store?.key;
    if (id) fetch(`${SITE_URL}/api/notify/${encodeURIComponent(id)}`, { cache: "no-store" }).then(r => r.json())
      .then(x => { if (id === store?.key) mailOff = !!x?.enabled && !x?.email; }).catch(() => {});
  });
  // Stripe connected but the late-order rule not accepted yet (LateRule.svelte).
  let ruleOff = $state(false);
  $effect(() => {
    const id = store?.key;
    if (id) stripeStatus(id).then(async s => { if (s?.connected) { const r = await lateRule(id); if (id === store?.key) ruleOff = !!r && !r.accepted; } }).catch(() => {});
  });
  // Visits on the website in the period (null: the site can't be reached).
  // One request gives this period and the one before it (lib/shopstats.ts).
  let web = $state<ShopStats | null>(null);
  let seen = $state<number | null>(null);
  let seenPrev = $state(0);
  $effect(() => {
    const id = store?.key, n = days;
    if (id) loadShopStats(id, n).then(x => {
      if (n !== days) return;
      web = x;
      const from = siteDay(Date.now() - (n - 1) * 864e5);
      seen = x ? x.days.filter(d => d.day >= from).reduce((a, d) => a + d.visits, 0) : null;
      seenPrev = x ? x.days.filter(d => d.day < from).reduce((a, d) => a + d.visits, 0) : 0;
    });
  });
  let unread = $state(0);
  let openReports = $state(0);
  let reviewList: { title: string; rating: number; comment: string; time: number }[] = $state([]);

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) {
      store = (await api.getStore(store.hash)) ?? store;
      products = await api.productsForStore(store.hash);
    }
    const raw = (await api.mySales()).sort((a, b) => b.time - a.time);
    sales = await Promise.all(raw.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      return { order, product: rec ? item<Product>(rec).value : null, done: await api.isDelivered(order.hash).catch(() => false), marks: await api.orderMarks(order.hash).catch(() => NO_MARKS) };
    }));
    loaded = true;
    try {
      const me = api.me();
      const inbox = (await api.myMessages()).filter(m => !sameHash(m.from, me)).map(m => b64(m.hash));
      const seenM: string[] = JSON.parse(localStorage.getItem("peercraft.seenMsgs") || "[]");
      unread = inbox.filter(k => !seenM.includes(k)).length;
      openReports = (await api.reportsAboutMe().catch(() => [])).filter(r => r.time > Date.now() - 30 * 864e5).length;
    } catch {}
    // The rest fills in by itself: asking for each listing's file and reviews takes longer.
    await Promise.all(products.filter(p => !isPhysical(p.value)).map(async p => { hasFile[p.key] = !!(await api.fileInfo(p.hash).catch(() => null)); }));
    const rl = (await Promise.all(products.map(async p => (await api.reviewsForProduct(p.hash).catch(() => []))
      .map(r => ({ title: p.value.title, rating: r.value.rating, comment: r.value.comment, time: r.time }))))).flat();
    reviewList = rl;
    rating = { avg: rl.length ? rl.reduce((n, r) => n + r.rating, 0) / rl.length : 0, n: rl.length };
  }
  // First-run setup: shown while there is no shop (once the carry-over of a new version is done),
  // and again from the "Finish setting up" card (only for shops opened through it: sellers who
  // already had a shop never see the setup or the card). It stays open until the seller leaves it.
  let setupOpen = $state(false);
  let started = false;
  $effect(() => { if ($carryDone && !started) { started = true; void first(); } });
  // Right after the app opens, a computer on the network that just went away can make the first
  // question fail after a minute: ask again, otherwise "Opening your shop" would stay forever.
  async function first() {
    for (;;) {
      try { await load(); break; }
      catch (e) { if (loaded) break; console.error("[peercraft] dashboard", e); await new Promise(r => setTimeout(r, 2000)); }
    }
    if (!store && !only) setupOpen = true;
  }
  let setupLeft = $derived(store && $setup.started && !$setup.finished && !$setup.hidden ? stepsReal(store.value, $setup).filter(Boolean).length : 4);
  const fromSetup = (v: "shop" | "import" | "fin-pay" | "dash") => { setupOpen = false; if (v === "dash") load(); else go(v); };

  const physical = (s: Sale) => isPhysical(s.product) || !!s.order.value.ship_to;
  const units = (s: Sale) => (physical(s) ? s.order.value.quantity || 1 : 1);
  const hot = (s: Sale) => isHotOrder(s.order.value);
  const total = (s: Sale) =>
    !hot(s) ? orderFiat(s.order.value)
    : physical(s) ? orderTotal(s.order.value.price_hot, units(s), s.order.value.shipping_hot ?? "") : s.order.value.price_hot;
  /** Money kept: nothing for a cancelled order, less what was paid back. */
  const kept = (s: Sale) => (s.marks.cancelled ? 0 : hot(s) ? Math.max(0, Number(total(s)) - s.marks.refunded / 100) : keptCents(s.order.value, s.marks) / 100);
  const unit = (s: Sale) => (hot(s) ? "HOT" : s.order.value.currency ?? "");

  let open = $derived(sales.filter(s => !s.done && !s.marks.cancelled));
  let toCheck = $derived(open.filter(s => !physical(s) || (!hot(s) && !s.done)).length - open.filter(s => physical(s) && !hot(s)).length);
  let toShip = $derived(open.filter(physical).length);
  let soldOut = $derived(products.filter(p => isPhysical(p.value) && p.value.stock === 0).length);
  let low = $derived(products.filter(p => isPhysical(p.value) && p.value.stock != null && p.value.stock > 0 && p.value.stock <= 2).length);
  let noFile = $derived(products.filter(p => !isPhysical(p.value) && hasFile[p.key] === false).length);
  let delivered = $derived(sales.filter(s => s.done).length);
  const due = (s: Sale) => shipByDate(s.order.time, s.product?.processing_days ?? 3);
  const endToday = (() => { const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime(); })();
  let late = $derived(open.filter(s => physical(s) && due(s) < endToday - 864e5 + 1).length);
  let shipToday = $derived(open.filter(s => physical(s) && due(s) >= endToday - 864e5 + 1 && due(s) <= endToday).length);
  type Act = { kind: "sale" | "review"; time: number; s?: Sale; r?: (typeof reviewList)[number] };
  let actFilter = $state<"all" | "sale" | "review">("all");
  let activity = $derived.by(() => {
    const a: Act[] = [...sales.map(s => ({ kind: "sale" as const, time: s.order.time, s })), ...reviewList.map(r => ({ kind: "review" as const, time: r.time, r }))];
    return a.filter(x => actFilter === "all" || x.kind === actFilter).sort((x, y) => y.time - x.time).slice(0, 8);
  });

  let inPeriod = $derived(sales.filter(s => !s.marks.cancelled && s.order.time >= Date.now() - days * 864e5));
  let revenue = $derived.by(() => {
    const by: Record<string, number> = {};
    for (const s of inPeriod) by[unit(s)] = (by[unit(s)] ?? 0) + kept(s);
    return Object.entries(by);
  });
  let itemsSold = $derived(inPeriod.reduce((a, s) => a + units(s), 0));
  let buyers = $derived(new Set(inPeriod.map(s => s.order.value.buyer_wallet.toLowerCase())).size);

  type Tip = { h: string; p: string; to: Go };
  let tips = $derived.by(() => {
    const out: Tip[] = [];
    if (!store) return out;
    if (!store.value.wallet_address && !store.value.card_link && !store.value.paypal_me && !store.value.pickup) out.push({ h: $t("tipWallet"), p: $t("tipWalletP"), to: "editshop" });
    if (!products.length) out.push({ h: $t("tipFirst"), p: $t("tipFirstP"), to: "shop" }, { h: $t("tipImport"), p: $t("tipImportP"), to: "import" });
    if (!store.value.logo) out.push({ h: $t("tipLogo"), p: $t("tipLogoP"), to: "editshop" });
    if (delivered > 0 && rating.n < delivered) out.push({ h: $t("tipReview"), p: $t("tipReviewP"), to: "sales" });
    if (!store.value.banner) out.push({ h: $t("tipBanner"), p: $t("tipBannerP"), to: "editshop" });
    if (products.length && products.filter(p => (p.value.tags?.length ?? 0) < 5).length) out.push({ h: $t("tipTags"), p: $t("tipTagsP"), to: "marketing" });
    if (products.length && !(store.value.discounts ?? []).length) out.push({ h: $t("tipCode"), p: $t("tipCodeP"), to: "editshop" });
    if (products.length && !store.value.policies) out.push({ h: $t("tipPolicies"), p: $t("tipPoliciesP"), to: "editshop" });
    return out.slice(0, 5);
  });

  // Home / Recent activity tabs, greeting by time of day, dismissible advisor cards.
  let dtab = $state<"home" | "activity">("home");
  const hour = new Date().getHours();
  const greet = hour < 12 ? "gMorning" : hour < 18 ? "gAfternoon" : "gEvening";
  const readLS = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  let hiddenTips = $state<string[]>(readLS("peercraft.hiddenTips", []));
  function hideTip(h: string) { hiddenTips = [...hiddenTips, h]; try { localStorage.setItem("peercraft.hiddenTips", JSON.stringify(hiddenTips)); } catch {} }
  let shownTips = $derived(tips.filter(x => !hiddenTips.includes(x.h)));
  let visLater = $state(sessionStorage.getItem("peercraft.visLater") === "1");
  let visIssues = $derived.by(() => {
    if (!store) return 0;
    let n = 0;
    if (products.some(p => (p.value.images?.length ?? 0) < 1)) n++;
    if (products.some(p => (p.value.tags?.length ?? 0) < 5)) n++;
    if (products.some(p => (p.value.description ?? "").trim().length < 160)) n++;
    if (!store.value.logo || !store.value.banner || !store.value.policies) n++;
    if (late) n++;
    return n;
  });
  let weekShip = $derived(open.filter(s => physical(s) && due(s) <= endToday + 6 * 864e5).length);
  let shopLink = $derived(store ? `${SITE_URL}/shop/#/s/${encodeURIComponent(b64h(store.hash))}` : "");
  let shopPrev = $state(false);
  /** New listing: the Listings page opens it as the step-by-step questions. */
  function addNew() { sessionStorage.setItem("peercraft.newListing", "1"); go("shop"); }
  type Job = { n: number; text: string; btn: string; bad?: boolean; go: () => void };
  /** Only what waits for the seller, most urgent first; nothing at zero. */
  let todo = $derived.by(() => {
    const out: Job[] = [];
    if (!store) return out;
    const to = (v: Go) => () => go(v);
    if (!store.value.card_link && !store.value.paypal_me && !store.value.pickup && !store.value.wallet_address) out.push({ n: 1, text: $t("addPayWay"), btn: $t("dbDo"), bad: true, go: to("fin-pay") });
    if (late) out.push({ n: late, text: $t("dbLate"), btn: $t("dbOpen"), bad: true, go: to("sales") });
    if (openReports) out.push({ n: openReports, text: $t("dbReports"), btn: $t("dbOpen"), bad: true, go: to("reports") });
    if (shipToday) out.push({ n: shipToday, text: $t("dbShipToday"), btn: $t("dbOpen"), go: to("sales") });
    if (toShip - shipToday - late > 0) out.push({ n: toShip - shipToday - late, text: $t("dbToShip"), btn: $t("dbOpen"), go: to("sales") });
    if (toCheck > 0) out.push({ n: toCheck, text: $t("dbToCheck"), btn: $t("dbOpen"), go: to("sales") });
    if (unread) out.push({ n: unread, text: $t("dbUnread"), btn: $t("dbRead"), go: to("msgs") });
    if (soldOut) out.push({ n: soldOut, text: $t("dbSoldOut"), btn: $t("dbOpen"), go: to("shop") });
    if (noFile) out.push({ n: noFile, text: $t("dbNoFile"), btn: $t("dbOpen"), go: to("shop") });
    if (low) out.push({ n: low, text: $t("dbLow"), btn: $t("dbOpen"), go: to("shop") });
    if (ruleOff) out.push({ n: 1, text: $t("lrTaskP"), btn: $t("lrTask"), bad: true, go: () => go("fin-pay") });
    if (mailOff) out.push({ n: 1, text: $t("taskMailP"), btn: $t("taskMail"), bad: true, go: () => go("settings") });
    if (!vaultOn()) out.push({ n: 1, text: $t("taskKeyP"), btn: $t("taskKey"), bad: true,
      go: () => { sessionStorage.setItem("peercraft.optTab", "backup"); go("set-options"); } });
    else if (Date.now() - vaultAt() > 7 * 86_400_000 && backupDays !== null && (backupDays < 0 || backupDays >= 7)) out.push({ n: 1, text: backupDays < 0 ? $t("taskBackupNever") : fill($t("taskBackupOld"), backupDays), btn: $t("taskBackup"), bad: backupDays < 0,
      go: () => { sessionStorage.setItem("peercraft.optTab", "backup"); go("set-options"); } });
    if (visIssues && !late) out.push({ n: visIssues, text: $t("dbFind"), btn: $t("dbOpen"), go: to("visibility") });
    return out;
  });
  const fmt = (n: number) => n.toLocaleString(loc, { maximumFractionDigits: 2 });
  const stars = (a: number) => "★".repeat(Math.round(a)) + "☆".repeat(5 - Math.round(a));

  // ---- Modern home (Dec 30): everything below is worked out from what load() already read. ----
  const now = Date.now();
  /** The money most orders are in; other currencies show as a small line under it. */
  let mainUnit = $derived(revenue.length ? [...revenue].sort((a, b) => b[1] - a[1])[0][0] : (store?.value.currency || ""));
  const money = (v: number, u: string) => u === "HOT" ? `${fmt(v)} HOT`
    : (() => { try { return v.toLocaleString(loc, { style: "currency", currency: u, maximumFractionDigits: v >= 1000 ? 0 : 2 }); } catch { return `${fmt(v)} ${u}`; } })();
  let prevPeriod = $derived(sales.filter(s => !s.marks.cancelled && s.order.time < now - days * 864e5 && s.order.time >= now - 2 * days * 864e5));
  const sumIn = (list: Sale[], u: string) => list.filter(s => unit(s) === u).reduce((a, s) => a + kept(s), 0);
  let earned = $derived(sumIn(inPeriod, mainUnit));
  let earnedPrev = $derived(sumIn(prevPeriod, mainUnit));
  let otherUnits = $derived(revenue.filter(([u]) => u !== mainUnit));
  /** Change against the period before, in %; null when there is nothing to compare with. */
  const change = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
  let convNow = $derived(seen ? Math.min(100, (inPeriod.length / seen) * 100) : 0);
  let convPrev = $derived(seenPrev ? Math.min(100, (prevPeriod.length / seenPrev) * 100) : 0);

  // Buckets for the chart and the small lines: days for 7 and 30 days, weeks for a year.
  let step = $derived(days > 60 ? 7 * 864e5 : 864e5);
  let nb = $derived(Math.ceil((days * 864e5) / step));
  function bucket(list: Sale[], start: number, val: (s: Sale) => number) {
    const out = new Array(nb).fill(0);
    for (const s of list) { const i = Math.floor((s.order.time - start) / step); if (i >= 0 && i < nb) out[i] += val(s); }
    return out;
  }
  let startNow = $derived(now - nb * step);
  let startPrev = $derived(startNow - nb * step);
  const dayTime = (d: string) => new Date(d + "T12:00:00").getTime();
  function visitBuckets(start: number) {
    const out = new Array(nb).fill(0);
    for (const d of web?.days ?? []) { const i = Math.floor((dayTime(d.day) - start) / step); if (i >= 0 && i < nb) out[i] += d.visits; }
    return out;
  }
  let earnS = $derived([bucket(inPeriod, startNow, s => (unit(s) === mainUnit ? kept(s) : 0)), bucket(prevPeriod, startPrev, s => (unit(s) === mainUnit ? kept(s) : 0))]);
  let ordS = $derived([bucket(inPeriod, startNow, () => 1), bucket(prevPeriod, startPrev, () => 1)]);
  let visS = $derived([visitBuckets(startNow), visitBuckets(startPrev)]);
  let series = $state<"earn" | "ord" | "vis">("earn");
  /** Money and orders add up from the start of the period (a smooth line, easy to compare); visits are per day. */
  const runSum = (a: number[]) => { let t = 0; return a.map(v => (t += v)); };
  let cumul = $derived(series !== "vis");
  let chartS = $derived(series === "earn" ? earnS.map(runSum) : series === "ord" ? ordS.map(runSum) : visS);
  let chartHas = $derived(chartS[0].some(v => v > 0) || chartS[1].some(v => v > 0));

  /** A smooth line through the points, drawn in a w × h box. */
  function path(vals: number[], max: number, w: number, h: number, area = false) {
    if (vals.length < 2) return "";
    const x = (i: number) => (i * w) / (vals.length - 1), y = (v: number) => h - 6 - (v / (max || 1)) * (h - 18);
    let d = `M${x(0)},${y(vals[0])}`;
    for (let i = 1; i < vals.length; i++) { const cx = (x(i - 1) + x(i)) / 2; d += ` C${cx},${y(vals[i - 1])} ${cx},${y(vals[i])} ${x(i)},${y(vals[i])}`; }
    return area ? d + ` L${w},${h} L0,${h} Z` : d;
  }
  let cw = $state(700);
  const CH = 290;
  let cmax = $derived(Math.max(1, ...chartS[0], ...chartS[1]) * 1.12);
  let hover = $state<number | null>(null);
  function onMove(e: PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    hover = Math.max(0, Math.min(nb - 1, Math.round(((e.clientX - r.left) / r.width) * (nb - 1))));
  }
  const bucketDate = (i: number) => new Date(startNow + i * step + (step > 864e5 ? 0 : step / 2));
  const shortDate = (d: Date) => d.toLocaleDateString(loc, { day: "numeric", month: "short" });
  let ticks = $derived([0, 0.25, 0.5, 0.75, 1].map(f => Math.round(f * (nb - 1))));
  const showVal = (v: number) => (series === "earn" ? money(v, mainUnit) : fmt(v));

  const sparkPath = (vals: number[]) => path(vals, Math.max(...vals) * 1.1, 96, 30);

  /** Status of an order as a coloured pill. */
  function status(s: Sale): [string, string] {
    if (s.marks.cancelled) return ["mute", $t("stCancel")];
    if (s.done) return ["ok", physical(s) ? $t("stShipped") : $t("stDone")];
    if (physical(s)) return due(s) < endToday - 864e5 + 1 ? ["bad", $t("stLate")] : ["warn", $t("stShip")];
    return ["info", $t("stWait")];
  }
  let latest = $derived(sales.slice(0, 5));
  /** Listings that brought the most money in the period, in the main currency. */
  let topEarners = $derived.by(() => {
    const by: Record<string, { title: string; n: number; v: number }> = {};
    for (const s of inPeriod) {
      if (unit(s) !== mainUnit) continue;
      const k = b64(s.order.value.product_hash), r = (by[k] ??= { title: s.product?.title ?? "…", n: 0, v: 0 });
      r.n += units(s); r.v += kept(s);
    }
    return Object.values(by).sort((a, b) => b.v - a.v).slice(0, 4);
  });
  let topMax = $derived(Math.max(1, ...topEarners.map(x => x.v)));
  /** Icon and colour for each job on the to-do list. */
  const ICON: Record<string, string> = {
    clock: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 10.4 3.5 2.1-1 1.7L11 13V7h2z",
    truck: "M2 6h12v9H2zM14 9h4l3 3v3h-7zM6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    msg: "M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8l-4 4V5a1 1 0 0 1 1-1z",
    tag: "M3 3h8l10 10-8 8L3 11zm4 2.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
    shield: "M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5zm-1 14-4-4 1.4-1.4L11 13.2l4.6-4.6L17 10z",
    eye: "M12 5C6 5 2 12 2 12s4 7 10 7 10-7 10-7-4-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z",
    spark: "M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4z",
    star: "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z",
  };
  function jobIcon(j: Job): [string, string] {
    if (j.text === $t("dbLate")) return ["bad", ICON.clock];
    if (j.text === $t("dbShipToday") || j.text === $t("dbToShip")) return ["warn", ICON.truck];
    if (j.text === $t("dbUnread")) return ["info", ICON.msg];
    if (j.text === $t("dbSoldOut") || j.text === $t("dbLow") || j.text === $t("dbNoFile")) return ["mute", ICON.tag];
    if (j.text === $t("dbFind")) return ["info", ICON.eye];
    if (j.text === $t("dbToCheck")) return ["warn", ICON.clock];
    return [j.bad ? "bad" : "info", ICON.shield];
  }
  let loc = $derived($lang === "tr" ? "tr-TR" : $lang === "fr" ? "fr-CA" : "en-US");
  // PeerCraft paused this account by hand (web/src/away.js): said on top, also before there is a shop.
  let pausedAcc = $state(false);
  if (IS_WEB) whoAmI().then(m => (pausedAcc = !!m?.paused)).catch(() => {});
</script>

{#if pausedAcc || $shopOnSite === "paused"}<div class="pausebar" role="alert"><span>{$t("csPaused")}</span> <a href={SITE_URL + "/contact/"} target="_blank" rel="noopener">{$t("csPausedAsk")}</a></div>{/if}

{#if setupOpen}
  <Setup {api} go={fromSetup} done={load} />
{:else if !loaded || !$carryDone}
  <p class="muted">{$t("dashOpening")}</p>
{:else if !store}
  <div class="empty">{$t("openShopFirst")} <div style="margin-top:14px"><button class="btn" onclick={() => (setupOpen = true)}>{$t("openShop")}</button></div></div>
{:else}
  <UpdateBanner />
  {#if only === "stats"}
  <div class="head2">
    <h2>{$t("stats")}</h2>
    <label class="per">{$t("period")}
      <select bind:value={days}>
        <option value={7}>{$t("d7")}</option><option value={30}>{$t("d30")}</option><option value={365}>{$t("d365")}</option>
      </select>
    </label>
  </div>
  <div class="stats" class:five={seen !== null}>
    {#if seen !== null}<div><span>{$t("stVisits")}</span><b>{seen}</b></div>{/if}
    <div><span>{$t("statOrders")}</span><b>{inPeriod.length}</b></div>
    <div><span>{$t("statRevenue")}</span>
      {#if !revenue.length}<b>0</b>{/if}
      {#each revenue as [u, v]}<b>{u === "HOT" ? fmt(v) : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <small>{u}</small></b>{/each}</div>
    <div><span>{$t("statItems")}</span><b>{itemsSold}</b></div>
    <div><span>{$t("statBuyers")}</span><b>{buyers}</b></div>
  </div>
  {:else}
  <!-- Modern home (Dec 30): period switch, four numbers with their change, sales chart, jobs, latest orders, top earners, one tip. -->
  <div class="mh">
  <div class="topbar">
    <div class="seg" role="group" aria-label={$t("period")}>
      {#each [[7, "dsP7"], [30, "dsP30"], [365, "dsP365"]] as [n, k]}
        <button class:on={days === n} aria-pressed={days === n} onclick={() => (days = n as number)}>{$t(k as any)}</button>
      {/each}
    </div>
    <button class="icb" title={$t("lkLive")} aria-label={$t("lkLive")} onclick={() => (shopPrev = true)}>
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.eye} fill="currentColor"/></svg></button>
    <button class="cta" onclick={addNew}>+ {$t("dbAdd")}</button>
  </div>

  <section class="hero">
    <div class="logo">
      {#if store.value.logo?.startsWith("data:image/")}<img src={store.value.logo} alt="" />{:else}<span>{store.value.name.slice(0, 1).toUpperCase()}</span>{/if}
    </div>
    <div class="hx">
      <p class="date">{new Date().toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" })}</p>
      <h1>{fill($t(greet), store.value.name)}</h1>
      <p class="sub">{todo.length === 0 ? $t("dsNothing") : todo.length === 1 ? $t("dsWaiting1") : fill($t("dsWaiting"), todo.length)}
        {#if change(earned, earnedPrev) !== null && earned !== earnedPrev}
          <b class:pos={earned > earnedPrev} class:neg={earned < earnedPrev}>{fill($t(earned > earnedPrev ? "dsMore" : "dsLess"), "%" + Math.abs(change(earned, earnedPrev) ?? 0))}</b>
        {/if}
        <a class="slink" href={shopLink} target="_blank" rel="noreferrer">{$t("dbSeeShop")} ↗</a></p>
    </div>
    <div class="rate">
      {#if rating.n}<span class="stars">{stars(rating.avg)}</span><b>{rating.avg.toLocaleString(loc, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b><small>{fill($t("dsReviews"), rating.n)}</small>
      {:else}<small>{$t("noRating")}</small>{/if}
    </div>
  </section>

  {#if setupLeft < 4}
    <div class="setupcard">
      <div class="sring" style={`--p:${Math.round((setupLeft / 4) * 100)}`}><span>{setupLeft}/4</span></div>
      <div class="stx"><b>{$t("suCardH")}</b><p>{fill($t("suCardP"), setupLeft)}</p></div>
      <div class="row2"><button class="ghost" onclick={() => setup.update(x => ({ ...x, hidden: true }))}>{$t("suCardHide")}</button>
        <button class="btn" onclick={() => { setup.update(x => ({ ...x, closed: false })); setupOpen = true; }}>{$t("suCardGo")}</button></div>
    </div>
  {/if}

  {#if dtab === "home"}
  {#snippet kpi(title: string, value: string, ch: number | null, foot: string, line: number[], extra: string = "")}
    <div class="kpi">
      <div class="kt"><span>{title}</span>{#if ch !== null}<span class="chip" class:up={ch >= 0} class:down={ch < 0}>{ch >= 0 ? "+" : "−"}{Math.abs(ch)}%</span>{/if}</div>
      <div class="kv">{value}</div>
      {#if extra}<div class="kx">{extra}</div>{/if}
      <div class="kf"><span>{foot}</span>
        {#if line.some(v => v > 0)}<svg viewBox="0 0 96 30" class="spark" class:dn={ch !== null && ch < 0} aria-hidden="true"><path d={sparkPath(line)} /></svg>{/if}</div>
    </div>
  {/snippet}
  <section class="kpis">
    {@render kpi($t("dbEarned"), money(earned, mainUnit), change(earned, earnedPrev), $t("dsVsPrev"), earnS[0], otherUnits.map(([u, v]) => money(v, u)).join(" · "))}
    {@render kpi($t("statOrders"), String(inPeriod.length), change(inPeriod.length, prevPeriod.length),
      inPeriod.length ? fill($t("dsAvg"), money(earned / Math.max(1, inPeriod.filter(s => unit(s) === mainUnit).length), mainUnit)) : $t("dsVsPrev"), ordS[0])}
    {#if seen !== null}
      {@render kpi($t("dbSeen"), fmt(seen), change(seen, seenPrev), seen ? $t("dsVsPrev") : $t("dsNoVisits"), visS[0])}
      {@render kpi($t("dsConv"), "%" + convNow.toLocaleString(loc, { maximumFractionDigits: 1 }), convPrev ? Math.round((convNow - convPrev) / convPrev * 100) : null,
        fill($t("dsConvP"), convNow.toLocaleString(loc, { maximumFractionDigits: 1 })), [])}
    {:else}
      {@render kpi($t("dsBuyers"), String(buyers), null, $t("dsBuyersP"), [])}
    {/if}
  </section>

  <section class="g2">
    <div class="card">
      <div class="ch"><div><h2>{$t("dsSales")}</h2><p class="muted small">{cumul ? $t("dsRunning") + " " : ""}{$t("dsSalesP")}</p></div>
        <div class="seg sm" role="group" aria-label={$t("dsSales")}>
          {#each [["earn", "dsEarn"], ["ord", "dsOrders"], ...(seen !== null ? [["vis", "dsVisits"]] : [])] as [k, l]}
            <button class:on={series === k} aria-pressed={series === k} onclick={() => (series = k as any)}>{$t(l as any)}</button>
          {/each}
        </div></div>
      {#if chartHas}
        <div class="cw" bind:clientWidth={cw} onpointermove={onMove} onpointerleave={() => (hover = null)} role="img" aria-label={$t("dsSales")}>
          <svg viewBox={`0 0 ${cw} ${CH}`} width={cw} height={CH} class="chart" aria-hidden="true">
            <defs><linearGradient id="dsg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--brand)" stop-opacity=".3"/><stop offset="1" stop-color="var(--brand)" stop-opacity="0"/></linearGradient></defs>
            {#each [0.25, 0.5, 0.75] as f}<line x1="0" x2={cw} y1={CH * f} y2={CH * f} class="gl" />{/each}
            <path d={path(chartS[1], cmax, cw, CH)} class="prev" />
            <path d={path(chartS[0], cmax, cw, CH, true)} fill="url(#dsg)" />
            <path d={path(chartS[0], cmax, cw, CH)} class="ln" />
            {#if hover !== null}
              {@const hx = (hover * cw) / (nb - 1)}
              {@const hy = CH - 6 - (chartS[0][hover] / cmax) * (CH - 18)}
              <line x1={hx} x2={hx} y1="0" y2={CH} class="cur" /><circle cx={hx} cy={hy} r="6" class="dot" />
            {/if}
          </svg>
          {#if hover !== null}
            <div class="tipb" style={`left:${Math.min(Math.max((hover / (nb - 1)) * 100, 8), 92)}%`}>
              <small>{cumul ? fill($t("dsUntil"), shortDate(bucketDate(hover))) : shortDate(bucketDate(hover))}</small><b>{showVal(chartS[0][hover])}</b>
              {#if cumul && chartS[1][hover]}<span>{$t("dsPrevShort")}: {showVal(chartS[1][hover])}</span>{/if}
            </div>
          {/if}
        </div>
        <div class="xax">{#each ticks as i}<span>{shortDate(bucketDate(i))}</span>{/each}</div>
      {:else}
        <p class="nochart">{$t("dsNoChart")}</p>
      {/if}
    </div>

    <div class="card">
      <div class="ch"><h2>{$t("dbToday")}</h2>{#if todo.length}<span class="pill">{todo.length}</span>{/if}</div>
      {#if todo.length}
        <div class="jobs">
          {#each todo as j}
            {@const [c, d] = jobIcon(j)}
            <button class="job {c}" onclick={j.go}>
              <span class="jic"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="currentColor" fill-rule="evenodd"/></svg></span>
              <span class="jt"><b>{#if d !== ICON.shield}<i>{j.n}&nbsp;</i>{/if}{j.text}</b></span>
              <span class="go">{j.btn} ›</span>
            </button>
          {/each}
        </div>
      {:else}
        <p class="clear">✓ {$t("allClear")}</p>
      {/if}
    </div>
  </section>

  <section class="g3">
    <div class="card">
      <div class="ch"><h2>{$t("dsRecent")}</h2><button class="lk" onclick={() => go("sales")}>{$t("dsAll")} ›</button></div>
      {#if latest.length}
        <div class="orders">
          {#each latest as s}
            {@const [c, l] = status(s)}
            <button class="ord" onclick={() => go("sales")}>
              <span class="th"><Cover focus={focusOf(s.product)} src={s.product?.cover_image} category={s.product?.category} title={s.product?.title} /></span>
              <span class="ot"><b>{s.product?.title ?? "…"}</b><small>{new Date(s.order.time).toLocaleDateString(loc, { day: "numeric", month: "short" })}{#if physical(s) && units(s) > 1} · × {units(s)}{/if}</small></span>
              <span class="om">{hot(s) ? `${total(s)} HOT` : money(Number(total(s)) || 0, unit(s))}</span>
              <span class="st {c}">{l}</span>
            </button>
          {/each}
        </div>
      {:else}
        <p class="muted">{$t("dsNoOrders")}</p>
      {/if}
      <p class="more"><button class="link" onclick={() => (dtab = "activity")}>{$t("recent")} ›</button></p>
    </div>
    <div class="card">
      <div class="ch"><h2>{$t("dsTop")}</h2><button class="lk" onclick={() => go("shop")}>{$t("dsListings")} ›</button></div>
      {#if topEarners.length}
        {#each topEarners as x}
          <div class="tp"><div class="tpt"><b>{x.title}</b><span>{fill($t("dsSalesN"), x.n)} · <strong>{money(x.v, mainUnit)}</strong></span></div>
            <div class="bar"><i style={`width:${Math.max(3, (x.v / topMax) * 100)}%`}></i></div></div>
        {/each}
      {:else}
        <p class="muted">{$t("dsNoTop")}</p>
      {/if}
      {#if shownTips.length}
        {@const tip = shownTips[0]}
        <div class="tipcard">
          <span class="tic"><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d={ICON.spark} fill="currentColor"/></svg></span>
          <div><b>{tip.h}</b><p>{tip.p}</p><button class="link" onclick={() => hideTip(tip.h)}>{$t("dbSkip")}</button></div>
          <button class="btn sm" onclick={() => go(tip.to)}>{$t("go")}</button>
        </div>
      {/if}
    </div>
  </section>
  {:else}
  <p class="more"><button class="link" onclick={() => (dtab = "home")}>‹ {$t("dHome")}</button></p>
  {/if}
  </div>
  {/if}
  {#if only !== "stats" && dtab === "activity"}
  <div class="cols one">
    <section>
      <div class="acthead">
        <h2>{$t("recent")}</h2>
        <select bind:value={actFilter} aria-label={$t("recent")}>
          <option value="all">{$t("all")}</option><option value="sale">{$t("statOrders")}</option><option value="review">{$t("reviewsWord")}</option>
        </select>
      </div>
      {#if !activity.length}<p class="muted">{$t("noActivity")}</p>{/if}
      {#each activity as a}
        {#if a.kind === "sale" && a.s}
          {@const s = a.s}
          <div class="act">
            <div class="th"><Cover focus={focusOf(s.product)} src={s.product?.cover_image} category={s.product?.category} title={s.product?.title} /></div>
            <div class="grow"><b>{s.product?.title ?? "…"}</b>
              <span class="muted small">{new Date(s.order.time).toLocaleString()}{#if physical(s)} · × {units(s)}{/if}</span></div>
            <div class="amt">{total(s)} {unit(s)}<span class="small" class:ok={s.done}>{s.done ? (physical(s) ? $t("shipped") : $t("delivered")) : physical(s) ? $t("toShipShort") : $t("pending")}</span></div>
          </div>
        {:else if a.r}
          <div class="act">
            <div class="th star" aria-hidden="true">★</div>
            <div class="grow"><b>{stars(a.r.rating)} · {a.r.title}</b>
              <span class="muted small">{new Date(a.r.time).toLocaleString()}{#if a.r.comment} · “{a.r.comment.slice(0, 90)}”{/if}</span></div>
          </div>
        {/if}
      {/each}
    </section>
  </div>
  {/if}
{/if}

{#if store && shopPrev}<LivePreview {api} storeId={store.key} onclose={() => (shopPrev = false)} saved />{/if}

<style>
  .pausebar { margin: 0 0 18px; padding: 14px 18px; border-radius: 14px; border: 1px solid var(--bad); font-weight: 600; }
  .pausebar a { color: inherit; white-space: nowrap; }
  /* Modern home (Dec 30) */
  .mh { --panel: var(--bg); --sh: 0 1px 2px rgba(20,20,20,.04), 0 6px 24px rgba(20,20,20,.05);
    --okc: #1f8a5b; --okb: #e3f4ea; --badc: #d1352b; --badb: #fde6e3; --warnc: #b86e00; --warnb: #fff3dc; --infoc: #2d5bd6; --infob: #e6edff;
    display: flex; flex-direction: column; gap: 20px; }
  :global(:root[data-theme="dark"]) .mh { --sh: 0 10px 30px rgba(0,0,0,.3); --okc: #5fd194; --okb: #14301f; --badc: #ff7f73; --badb: #3b1714;
    --warnc: #f2b54a; --warnb: #352710; --infoc: #8fa8ff; --infob: #17224a; }
  .topbar { display: flex; justify-content: flex-end; align-items: center; gap: 10px; flex-wrap: wrap; }
  .seg { display: flex; background: var(--bg); border: 1px solid var(--line); border-radius: 11px; padding: 3px; }
  .seg button { all: unset; cursor: pointer; padding: 6px 13px; border-radius: 8px; font-size: 13.5px; font-weight: 600; color: var(--soft); }
  .seg button.on { background: var(--ink); color: var(--bg); } .seg button:focus-visible { outline: 3px solid var(--blue); }
  .icb { width: 42px; height: 42px; border-radius: 11px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); display: grid; place-items: center; cursor: pointer; }
  .cta { height: 42px; padding: 0 18px; border-radius: 11px; border: 0; background: linear-gradient(135deg, var(--brand), #ff8a4c); color: #fff; font-weight: 700; font-size: 14.5px; cursor: pointer; box-shadow: 0 6px 18px rgba(255,91,31,.28); }
  .hero { display: flex; align-items: center; gap: 18px; } .hero .hx { flex: 1; }
  .date { margin: 0; color: var(--soft); font-size: 13px; font-weight: 600; }
  .hero h1 { margin: 2px 0 4px; }
  .sub { margin: 0; color: var(--soft); font-size: 16px; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: baseline; }
  .sub b.pos { color: var(--okc); } .sub b.neg { color: var(--badc); }
  .rate { display: grid; justify-items: end; line-height: 1.25; flex: none; } .rate .stars { color: #f5a524; letter-spacing: 2px; }
  .rate b { font-size: 26px; font-weight: 700; } .rate small { color: var(--soft); }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 14px; }
  .card, .kpi { background: var(--panel); border: 1px solid var(--line); border-radius: 18px; box-shadow: var(--sh); }
  .kpi { padding: 16px 18px; display: flex; flex-direction: column; }
  .kt { display: flex; justify-content: space-between; align-items: center; gap: 8px; color: var(--soft); font-weight: 600; font-size: 13.5px; }
  .chip { font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 99px; white-space: nowrap; }
  .chip.up { background: var(--okb); color: var(--okc); } .chip.down { background: var(--badb); color: var(--badc); }
  .kv { font-size: 32px; font-weight: 700; line-height: 1.15; letter-spacing: -.03em; margin: 8px 0 2px; font-variant-numeric: tabular-nums; }
  .kx { color: var(--soft); font-size: 13px; }
  .kf { margin-top: auto; padding-top: 6px; display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; color: var(--soft); font-size: 12.5px; }
  .spark { width: 96px; height: 30px; flex: none; overflow: visible; }
  .spark path { fill: none; stroke: var(--okc); stroke-width: 2.2; stroke-linecap: round; } .spark.dn path { stroke: var(--badc); }
  .g2 { display: grid; grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); gap: 14px; }
  .g3 { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); gap: 14px; }
  @media (max-width: 1100px) { .g2, .g3 { grid-template-columns: minmax(0, 1fr); } }
  .card { padding: 18px 20px; }
  .ch { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 12px; }
  .ch h2 { margin: 0; font-size: 18px !important; } .ch p { margin: 2px 0 0; }
  .seg.sm button { padding: 5px 11px; font-size: 13px; }
  .pill { background: var(--mine); color: var(--brand); font-weight: 800; font-size: 13px; border-radius: 99px; padding: 2px 10px; }
  .cw { position: relative; height: 290px; touch-action: pan-y; } .chart { display: block; overflow: visible; }
  .gl { stroke: var(--line); stroke-dasharray: 3 5; } .ln { fill: none; stroke: var(--brand); stroke-width: 3; stroke-linecap: round; }
  .prev { fill: none; stroke: var(--soft); stroke-width: 1.6; stroke-dasharray: 5 6; opacity: .6; }
  .cur { stroke: var(--soft); stroke-dasharray: 2 4; } .dot { fill: var(--bg); stroke: var(--brand); stroke-width: 3; }
  .tipb { position: absolute; top: 0; transform: translateX(-50%); background: var(--ink); color: var(--bg); border-radius: 10px; padding: 6px 12px; display: grid; line-height: 1.25; white-space: nowrap; pointer-events: none; }
  .tipb small { opacity: .7; font-size: 11.5px; } .tipb b { font-size: 15px; } .tipb span { font-size: 12px; opacity: .8; }
  .xax { display: flex; justify-content: space-between; color: var(--soft); font-size: 12px; margin-top: 8px; }
  .nochart { color: var(--soft); background: var(--side); border-radius: 14px; padding: 20px; min-height: 290px; display: grid; place-items: center; text-align: center; margin: 0; }
  .jobs { display: grid; gap: 9px; }
  .job { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 12px; border: 1px solid var(--line); border-radius: 14px; padding: 11px 13px; }
  .job:hover { border-color: var(--soft); } .job:focus-visible { outline: 3px solid var(--blue); }
  .jic { width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; flex: none; }
  .job.bad .jic { background: var(--badb); color: var(--badc); } .job.warn .jic { background: var(--warnb); color: var(--warnc); }
  .job.info .jic { background: var(--infob); color: var(--infoc); } .job.mute .jic { background: var(--side); color: var(--soft); }
  .jt { flex: 1; } .jt b { font-weight: 600; font-size: 14.5px; } .jt i { font-style: normal; font-weight: 800; } .job.bad .jt i { color: var(--badc); }
  .job .go { background: var(--side); font-weight: 600; font-size: 13px; padding: 7px 12px; border-radius: 9px; white-space: nowrap; }
  .job.bad .go { background: var(--badc); color: #fff; }
  .clear { color: var(--okc); font-weight: 600; background: var(--okb); border-radius: 14px; padding: 18px 20px; margin: 0; }
  .lk { all: unset; cursor: pointer; color: var(--brand); font-weight: 600; font-size: 14px; }
  .orders { display: grid; }
  .ord { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line); }
  .ord:first-child { border-top: 0; } .ord:focus-visible { outline: 3px solid var(--blue); }
  .ord .th { width: 44px; flex: none; border-radius: 10px; overflow: hidden; }
  .ot { flex: 1; display: grid; } .ot b { font-weight: 600; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .ot small { color: var(--soft); font-size: 12.5px; }
  .om { font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .st { font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 99px; white-space: nowrap; min-width: 96px; text-align: center; }
  .st.ok { background: var(--okb); color: var(--okc); } .st.bad { background: var(--badb); color: var(--badc); } .st.warn { background: var(--warnb); color: var(--warnc); }
  .st.info { background: var(--infob); color: var(--infoc); } .st.mute { background: var(--side); color: var(--soft); }
  .tp { margin-bottom: 14px; } .tpt { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; margin-bottom: 6px; }
  .tpt b { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .tpt span { color: var(--soft); font-size: 13px; white-space: nowrap; } .tpt strong { color: var(--ink); }
  .bar { height: 8px; background: var(--side); border-radius: 9px; overflow: hidden; } .bar i { display: block; height: 100%; border-radius: 9px; background: linear-gradient(90deg, var(--brand), #ff8a4c); }
  .tipcard { display: flex; gap: 12px; align-items: center; background: var(--mine); border-radius: 14px; padding: 14px; margin-top: 16px; }
  .tic { width: 36px; height: 36px; border-radius: 10px; background: var(--brand); color: #fff; display: grid; place-items: center; flex: none; }
  .tipcard div { flex: 1; } .tipcard b { font-size: 14.5px; } .tipcard p { font-size: 13px; color: var(--soft); margin: 2px 0 0; } .tipcard .link { font-size: 13px; padding: 2px 0; }
  .btn.sm { min-height: 38px; padding: 0 16px; font-size: 14px; }
  .more { margin: 10px 0 0; font-size: 14px; }
  @media (max-width: 640px) { .hero { flex-wrap: wrap; } .rate { justify-items: start; } .st { min-width: 0; } }
  .setupcard { display: flex; align-items: center; gap: 18px; border: 1.5px solid var(--ink); border-radius: 16px; padding: 16px 20px; margin: 0 0 22px; }
  .setupcard .stx { flex: 1; } .setupcard p { margin: 2px 0 0; color: var(--soft); }
  .sring { --p: 0; width: 56px; height: 56px; border-radius: 50%; flex: none; display: grid; place-items: center; background: conic-gradient(var(--brand) calc(var(--p) * 1%), var(--card) 0); }
  .sring span { width: 44px; height: 44px; border-radius: 50%; background: var(--bg); display: grid; place-items: center; font-weight: 700; font-size: 14px; }
  .logo { width: 64px; height: 64px; border-radius: 14px; overflow: hidden; background: var(--card); display: grid; place-items: center; flex: none; }
  .logo img { width: 100%; height: 100%; object-fit: cover; }
  .logo span { font-size: 30px; font-weight: 600; color: var(--brand); }
  h2 { margin-top: 8px; }
  .head2 { display: flex; justify-content: space-between; align-items: end; gap: 16px; margin-top: 36px; }
  .per { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .per select { width: auto; }
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: 12px; padding: 22px 0; margin-top: 8px; }
  .stats div { display: grid; gap: 6px; padding: 0 24px; border-left: 1px solid var(--line); }
  .stats.five { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .stats div:first-child { border-left: 0; }
  .stats span { font-weight: 600; }
  .stats b { font-size: 34px; font-weight: 600; letter-spacing: -.02em; }
  .stats small { font-size: 16px; color: var(--soft); }
  @media (max-width: 760px) { .stats { grid-template-columns: repeat(2, 1fr); row-gap: 20px; } .stats div:nth-child(3) { border-left: 0; } }
  .cols { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 40px; margin-top: 36px; }
  @media (max-width: 960px) { .cols { grid-template-columns: 1fr; } }
  .act { display: flex; gap: 14px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--line); }
  .th { width: 56px; flex: none; border-radius: 8px; overflow: hidden; }
  .grow { flex: 1; display: grid; }
  .amt { display: grid; justify-items: end; font-weight: 600; white-space: nowrap; }
  .amt span { color: var(--soft); font-weight: 500; }
  .amt span.ok { color: var(--ok); }
  .acthead { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .acthead select { width: auto; }
  .th.star { display: grid; place-items: center; height: 56px; background: var(--card); font-size: 24px; }
  .slink { color: var(--soft); font-size: 14px; }
  .row2 { display: flex; gap: 8px; align-items: center; flex: none; }
  .link { all: unset; cursor: pointer; text-decoration: underline; font-weight: 600; }
  .cols.one { grid-template-columns: minmax(0, 760px); }
</style>
