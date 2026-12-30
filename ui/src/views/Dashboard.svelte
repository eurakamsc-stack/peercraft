<script lang="ts">
  import LivePreview from "./LivePreview.svelte";
  import { SITE as SITE_URL } from "../lib/site";
  import { loadShopStats, siteDay } from "../lib/shopstats";
  import type { Api, Item, Order, Product, Store } from "../lib/api";
  import { b64, isHotOrder, item, isPhysical, keptCents, NO_MARKS, orderFiat, sameHash, shipByDate, type OrderMarks } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { fill, t } from "../lib/i18n";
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
  let seen = $state<number | null>(null);
  $effect(() => {
    const id = store?.key, n = days;
    if (id) loadShopStats(id, n).then(x => { if (n === days) seen = x ? x.days.filter(d => d.day >= siteDay(Date.now() - (n - 1) * 864e5)).reduce((a, d) => a + d.visits, 0) : null; });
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
  $effect(() => { if ($carryDone && !started) { started = true; load().then(() => { if (!store && !only) setupOpen = true; }); } });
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
  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const stars = (a: number) => "★".repeat(Math.round(a)) + "☆".repeat(5 - Math.round(a));
</script>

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
  <!-- Simple home (Dec 29): one big "add" button, only the jobs that wait, three numbers, one tip at a time. -->
  <section class="hello">
    <div class="logo">
      {#if store.value.logo?.startsWith("data:image/")}<img src={store.value.logo} alt="" />{:else}<span>{store.value.name.slice(0, 1).toUpperCase()}</span>{/if}
    </div>
    <div class="hx">
      <h1>{fill($t(greet), store.value.name)}</h1>
      <p class="meta">{fill($t("activeN"), products.length)}<span class="sep"></span>{#if rating.n}<span class="stars">{stars(rating.avg)}</span> {rating.avg.toFixed(1)} ({rating.n}){:else}{$t("noRating")}{/if}
        <span class="sep"></span><a class="slink" href={shopLink} target="_blank" rel="noreferrer">{$t("dbSeeShop")}</a></p>
    </div>
    <button class="ghost big" onclick={() => (shopPrev = true)}>👁 {$t("lkLive")}</button>
    <button class="btn big" onclick={addNew}>+ {$t("dbAdd")}</button>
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
  <h2>{$t("dbToday")}</h2>
  {#if todo.length}
    <div class="todo">
      {#each todo as j}
        <button class="job" onclick={j.go}>
          <span class="cnt" class:bad={j.bad}>{j.n}</span><b>{j.text}</b><span class="go">{j.btn} ›</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="clear">✓ {$t("allClear")}</p>
  {/if}

  <div class="h2row"><h2>{$t("d30")}</h2><button class="link" onclick={() => go("stats")}>{$t("dbAllStats")} ›</button></div>
  <div class="nums">
    {#if seen !== null}<div><span>{$t("dbSeen")}</span><b>{seen}</b></div>{/if}
    <div><span>{$t("statOrders")}</span><b>{inPeriod.length}</b></div>
    <div><span>{$t("dbEarned")}</span>
      {#if !revenue.length}<b>0</b>{/if}
      {#each revenue as [u, v]}<b>{u === "HOT" ? fmt(v) : v.toLocaleString(undefined, { maximumFractionDigits: 2 })} <small>{u}</small></b>{/each}</div>
  </div>

  {#if shownTips.length}
    {@const tip = shownTips[0]}
    <div class="h2row"><h2>{$t("dbGrow")}</h2><span class="muted">{fill($t("dbOf"), 1, shownTips.length)}</span></div>
    <div class="tip1">
      <div><b>{tip.h}</b><p>{tip.p}</p></div>
      <button class="link" onclick={() => hideTip(tip.h)}>{$t("dbSkip")}</button>
      <button class="btn" onclick={() => go(tip.to)}>{$t("go")}</button>
    </div>
  {/if}
  <p class="more"><button class="link" onclick={() => (dtab = "activity")}>{$t("recent")} ›</button></p>
  {:else}
  <p class="more"><button class="link" onclick={() => (dtab = "home")}>‹ {$t("dHome")}</button></p>
  {/if}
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
  .setupcard { display: flex; align-items: center; gap: 18px; border: 1.5px solid var(--ink); border-radius: 16px; padding: 16px 20px; margin: 0 0 22px; }
  .setupcard .stx { flex: 1; } .setupcard p { margin: 2px 0 0; color: var(--soft); }
  .sring { --p: 0; width: 56px; height: 56px; border-radius: 50%; flex: none; display: grid; place-items: center; background: conic-gradient(var(--brand) calc(var(--p) * 1%), var(--card) 0); }
  .sring span { width: 44px; height: 44px; border-radius: 50%; background: var(--bg); display: grid; place-items: center; font-weight: 700; font-size: 14px; }
  .hello { display: flex; gap: 22px; align-items: center; margin-bottom: 30px; } .hello .hx { flex: 1; }
  .hello h1 { font-size: clamp(32px, 3.4vw, 44px); } .meta { font-size: 18px; color: var(--soft) !important; }
  .big { min-height: 58px; font-size: 19px; padding: 0 30px; flex: none; }
  .todo { display: grid; gap: 12px; }
  .job { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 20px; border: 1px solid var(--line); border-radius: 18px; padding: 18px 24px; font-size: 20px; }
  .job:hover { border-color: var(--ink); } .job:focus-visible { outline: 3px solid var(--blue); }
  .job b { flex: 1; font-weight: 600; } .job .go { font-weight: 700; font-size: 18px; color: var(--blue); }
  .cnt { min-width: 52px; height: 52px; padding: 0 10px; box-sizing: border-box; border-radius: 14px; display: grid; place-items: center; font-weight: 800; font-size: 24px; background: var(--mine); color: #b23d0f; }
  .cnt.bad { background: #fde3e1; color: var(--bad); }
  .clear { font-size: 20px; color: var(--ok); font-weight: 600; background: var(--okbg); border-radius: 18px; padding: 20px 24px; margin: 0; }
  .h2row { display: flex; align-items: baseline; justify-content: space-between; margin-top: 36px; } .h2row .link { font-size: 17px; } .h2row .muted { font-size: 17px; }
  .nums { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
  .nums div { background: var(--side); border-radius: 18px; padding: 22px 26px; display: grid; gap: 4px; } .nums span { font-size: 17px; color: var(--soft); }
  .nums b { font-size: 42px; font-weight: 800; letter-spacing: -.03em; } .nums small { font-size: 18px; color: var(--soft); }
  .tip1 { display: flex; align-items: center; gap: 24px; background: var(--warnbg); border-radius: 18px; padding: 24px 28px; }
  .tip1 div { flex: 1; } .tip1 b { font-size: 21px; } .tip1 p { margin: 4px 0 0; font-size: 17px; color: var(--soft); } .tip1 .link { font-size: 17px; }
  .more { margin: 30px 0 0; font-size: 17px; }
  .logo { width: 84px; height: 84px; border-radius: 14px; overflow: hidden; background: var(--card); display: grid; place-items: center; flex: none; }
  .logo img { width: 100%; height: 100%; object-fit: cover; }
  .logo span { font-size: 38px; font-weight: 600; color: var(--brand); }
  .hello h1 { margin: 0 0 4px; }
  .meta { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--ink); }
  .sep { width: 1px; height: 16px; background: var(--line); }
  .stars { color: var(--ink); letter-spacing: 1px; }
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
