<script lang="ts">
  // Statistics: orders over time, each listing's results, and how well the shop serves buyers.
  import type { Api, ChatMessage, Item, Order, Product, Review, Store } from "../lib/api";
  import { b64, isHotOrder, isPhysical, item, keptCents, NO_MARKS, sameHash, type OrderMarks, shipByDate, shippedAt } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { fill, t } from "../lib/i18n";
  import { loadShopStats, siteDay, type ShopStats } from "../lib/shopstats";
  import { trustOf, type Trust } from "../lib/trust";
  import Cover from "./Cover.svelte";

  let { api, part = "traffic" }: { api: Api; part?: "traffic" | "service" } = $props();

  type Sale = { order: Item<Order>; pkey: string; product: Product | null; done: boolean; marks: OrderMarks };
  let store: Item<Store> | null = $state(null);
  let products: Item<Product>[] = $state([]);
  let sales: Sale[] = $state([]);
  let reviews: Item<Review>[] = $state([]);
  let msgs: ChatMessage[] = $state([]);
  let signs = $state<Trust | null>(null);
  let loaded = $state(false);
  let reports = $state(0);
  let days = $state(30);
  let sortBy = $state<"views" | "favs" | "orders" | "revenue" | "units" | "title">("views");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) trustOf(api, store).then(x => (signs = x)).catch(() => {});
    if (store) products = await api.productsForStore(store.hash);
    const raw = await api.mySales();
    const cache: Record<string, Product | null> = {};
    const all = await Promise.all(raw.map(async order => {
      const pkey = b64(order.value.product_hash);
      if (!(pkey in cache)) { const rec = await api.latestProduct(order.value.product_hash).catch(() => null); cache[pkey] = rec ? item<Product>(rec).value : null; }
      return { order, pkey, product: cache[pkey], done: await api.isDelivered(order.hash).catch(() => false), marks: await api.orderMarks(order.hash).catch(() => NO_MARKS) };
    }));
    sales = all.filter(s => !s.marks.cancelled);
    loaded = true;
    // Slower extras: reviews and messages.
    const rs: Item<Review>[] = [];
    for (const p of products) rs.push(...(await api.reviewsForProduct(p.hash).catch(() => [])));
    reviews = rs;
    msgs = await api.myMessages().catch(() => []);
    reports = (await api.reportsAboutMe().catch(() => [])).filter(r => r.time >= Date.now() - 90 * 864e5).length;
  }
  load();

  // Visits come from the website (only counts, see lib/shopstats.ts). "off" = the site can't be reached.
  let seen = $state<ShopStats | null | "off">(null);
  $effect(() => {
    const id = store?.key, n = days;
    if (id && part !== "service") loadShopStats(id, n).then(x => { if (n === days) seen = x ?? "off"; });
  });
  let web = $derived(seen && seen !== "off" ? seen : null);
  const seenBetween = (a: number, b: number, k: "visits" | "views") => {
    const from = siteDay(a), to = siteDay(b - 1);
    return (web?.days ?? []).reduce((n, d) => n + (d.day >= from && d.day <= to ? d[k] : 0), 0);
  };
  const midnight = (back: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return d.getTime(); };
  let visits = $derived(seenBetween(midnight(days - 1), Date.now(), "visits"));
  let visitsBefore = $derived(seenBetween(midnight(2 * days - 1), midnight(days - 1), "visits"));
  let views = $derived(seenBetween(midnight(days - 1), Date.now(), "views"));
  let visitChange = $derived(visitsBefore ? Math.round(((visits - visitsBefore) / visitsBefore) * 100) : null);
  let maxSource = $derived(Math.max(1, ...(web?.sources ?? []).map(x => x.n)));
  const sourceName = (k: string) => (k === "" ? $t("srcDirect") : k === "other" ? $t("srcOther") : k === "PeerCraft" ? $t("srcPeer") : k === "E-posta" ? $t("srcMail") : k);

  const units = (s: Sale) => (isPhysical(s.product) || s.order.value.ship_to ? s.order.value.quantity || 1 : 1);
  const unit = (s: Sale) => (isHotOrder(s.order.value) ? "HOT" : s.order.value.currency ?? "");
  function total(s: Sale) {
    const o = s.order.value;
    if (!isHotOrder(o)) return keptCents(o, s.marks) / 100;
    return Math.max(0, Number(o.ship_to ? orderTotal(o.price_hot, units(s), o.shipping_hot ?? "") : o.price_hot) - s.marks.refunded / 100);
  }
  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const money = (by: Record<string, number>) =>
    Object.entries(by).map(([u, v]) => `${u === "HOT" ? fmt(v) : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${u}`).join(" + ") || "0";

  let since = $derived(Date.now() - days * 864e5);
  let inPeriod = $derived(sales.filter(s => s.order.time >= since));
  // Buyers on the website out of its visitors: a basket of several items counts once.
  let webOrders = $derived(new Set(inPeriod.filter(s => s.order.value.web_ref).map(s => s.order.value.basket || s.order.key)).size);
  let prevPeriod = $derived(sales.filter(s => s.order.time >= since - days * 864e5 && s.order.time < since));
  let revenue = $derived.by(() => { const by: Record<string, number> = {}; for (const s of inPeriod) by[unit(s)] = (by[unit(s)] ?? 0) + total(s); return by; });
  let itemsSold = $derived(inPeriod.reduce((a, s) => a + units(s), 0));
  let buyers = $derived(new Set(inPeriod.map(s => s.order.value.buyer_wallet.toLowerCase() || b64(s.order.author))).size);
  let change = $derived(prevPeriod.length ? Math.round(((inPeriod.length - prevPeriod.length) / prevPeriod.length) * 100) : null);

  // Bars: one per day (7 and 30 days) or per month (12 months).
  let bars = $derived.by(() => {
    const out: { label: string; n: number }[] = [];
    if (days === 365) {
      const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 11);
      for (let i = 0; i < 12; i++) {
        const a = d.getTime(); d.setMonth(d.getMonth() + 1); const b = d.getTime();
        out.push({ label: new Date(a).toLocaleDateString(undefined, { month: "short" }), n: sales.filter(s => s.order.time >= a && s.order.time < b).length });
      }
    } else {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (days - 1));
      for (let i = 0; i < days; i++) {
        const a = d.getTime(); d.setDate(d.getDate() + 1); const b = d.getTime();
        out.push({ label: new Date(a).toLocaleDateString(undefined, { day: "numeric", month: "short" }), n: sales.filter(s => s.order.time >= a && s.order.time < b).length });
      }
    }
    return out;
  });
  // Chart can show orders or revenue (the shop currency); compare with the period before, like a second line.
  let metric = $state<"visits" | "orders" | "revenue">("visits");
  let compare = $state<"none" | "prev">("prev");
  const mainCur = () => store?.value.currency || "";
  const inRange = (a: number, b: number) => sales.filter(s => s.order.time >= a && s.order.time < b);
  const val = (list: Sale[]) => metric === "orders" ? list.length : list.filter(s => unit(s) === mainCur()).reduce((x, s) => x + total(s), 0);
  const at = (a: number, e: number) => (metric === "visits" ? seenBetween(a, e, "visits") : val(inRange(a, e)));
  let bars2 = $derived.by(() => {
    const span = days === 365 ? 0 : days * 864e5;
    return bars.map((b, i) => {
      let a: number, e: number;
      if (days === 365) { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 11 + i); a = d.getTime(); d.setMonth(d.getMonth() + 1); e = d.getTime(); }
      else { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (days - 1) + i); a = d.getTime(); e = a + 864e5; }
      const back = days === 365 ? 365 * 864e5 : span;
      return { label: b.label, n: at(a, e), p: compare === "prev" ? at(a - back, e - back) : 0 };
    });
  });
  let maxBar = $derived(Math.max(1, ...bars2.map(b => Math.max(b.n, b.p))));
  // Buyer stats for the period: reviews received, repeat buyers (bought more than once, ever).
  let periodReviews = $derived(reviews.filter(r => r.time >= since).length);
  let repeat = $derived.by(() => {
    const count: Record<string, number> = {};
    for (const s of sales) { const k = s.order.value.buyer_wallet.toLowerCase() || b64(s.order.author); count[k] = (count[k] ?? 0) + 1; }
    const inP = new Set(inPeriod.map(s => s.order.value.buyer_wallet.toLowerCase() || b64(s.order.author)));
    return [...inP].filter(k => count[k] > 1).length;
  });
  let pendingOrders = $derived(inPeriod.filter(s => !s.done).length);

  // One row per listing, including listings with no orders yet.
  type Row = { key: string; title: string; cover: string; category: string; orders: number; units: number; revenue: Record<string, number>; rating: number; nrev: number; views: number; favs: number; stock: number | null | undefined; physical: boolean };
  let rows = $derived.by(() => {
    const map: Record<string, Row> = {};
    for (const p of products) map[p.key] = { key: p.key, title: p.value.title, cover: p.value.cover_image, category: p.value.category, orders: 0, units: 0, revenue: {}, rating: 0, nrev: 0, views: web?.products[p.key]?.views ?? 0, favs: web?.products[p.key]?.favs ?? 0, stock: p.value.stock, physical: isPhysical(p.value) };
    for (const s of inPeriod) {
      const r = map[s.pkey] ??= { key: s.pkey, title: s.product?.title ?? "…", cover: s.product?.cover_image ?? "", category: s.product?.category ?? "", orders: 0, units: 0, revenue: {}, rating: 0, nrev: 0, views: 0, favs: 0, stock: s.product?.stock, physical: isPhysical(s.product) };
      r.orders++; r.units += units(s); r.revenue[unit(s)] = (r.revenue[unit(s)] ?? 0) + total(s);
    }
    for (const rv of reviews) {
      const r = map[b64(rv.value.product_hash)];
      if (r) { r.rating += rv.value.rating; r.nrev++; }
    }
    const list = Object.values(map);
    const rev = (r: Row) => Object.values(r.revenue).reduce((a, b) => a + b, 0);
    list.sort((a, b) => sortBy === "views" || sortBy === "favs" ? b[sortBy] - a[sortBy] || b.orders - a.orders : sortBy === "title" ? a.title.localeCompare(b.title) : sortBy === "revenue" ? rev(b) - rev(a) : sortBy === "units" ? b.units - a.units : b.orders - a.orders);
    return list;
  });
  let page = $state(0);
  const PER = 10;
  let pages = $derived(Math.max(1, Math.ceil(rows.length / PER)));
  $effect(() => { sortBy; days; page = 0; });

  // Customer service, over the last 90 days like most marketplaces.
  const SVC = 90 * 864e5;
  let onTime = $derived.by(() => {
    const at = shippedAt();
    const due = sales.filter(s => s.order.time >= Date.now() - SVC && (isPhysical(s.product) || s.order.value.ship_to));
    let ok = 0, n = 0;
    for (const s of due) {
      const by = shipByDate(s.order.time, s.product?.processing_days ?? 3);
      const when = at[s.order.key];
      if (when) { n++; if (when <= by) ok++; }
      else if (!s.done && Date.now() > by) n++; // late and still not shipped
    }
    return { ok, n };
  });
  let replies = $derived.by(() => {
    const me = api.me();
    // Message times come in microseconds.
    const recent = msgs.map(m => ({ ...m, time: m.time / 1000 })).filter(m => m.time >= Date.now() - SVC).sort((a, b) => a.time - b.time);
    // A conversation counts once per person: did I answer their first message, and how fast?
    const first: Record<string, number> = {};
    const answered: Record<string, number> = {};
    for (const m of recent) {
      if (!sameHash(m.from, me)) { const k = b64(m.from); if (!(k in first)) first[k] = m.time; }
      else { const k = b64(m.to); if (k in first && !(k in answered)) answered[k] = m.time - first[k]; }
    }
    const n = Object.keys(first).length;
    const times = Object.values(answered).sort((a, b) => a - b);
    return { n, ok: times.length, median: times.length ? times[Math.floor(times.length / 2)] : 0 };
  });
  let avgRating = $derived(reviews.length ? reviews.reduce((a, r) => a + r.value.rating, 0) / reviews.length : 0);
  let fast = $derived(replies.n > 0 && replies.ok / replies.n >= 0.95 && replies.median <= 864e5);
  let smooth = $derived(onTime.n > 0 && onTime.ok / onTime.n >= 0.95);
  let great = $derived(reviews.length > 0 && avgRating >= 4.8);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + "%" : "–");
  const hours = (ms: number) => (ms < 36e5 ? fill($t("inMinutes"), Math.max(1, Math.round(ms / 6e4))) : ms < 864e5 * 2 ? fill($t("inHours"), Math.round(ms / 36e5)) : fill($t("inDays"), Math.round(ms / 864e5)));
</script>

<div class="head">
  <h1>{part === "service" ? $t("serviceTitle") : $t("stats")}</h1>
  <label class="per">{$t("period")}
    <select bind:value={days}>
      <option value={7}>{$t("d7")}</option><option value={30}>{$t("d30")}</option><option value={365}>{$t("d365")}</option>
    </select>
  </label>
</div>

{#if !loaded}
  <p class="muted">…</p>
{:else if !store}
  <div class="empty">{$t("openShopFirst")}</div>
{:else}
  {#if part !== "service"}
  <div class="kpis three seen">
    <div><span>{$t("stVisits")}</span><b>{web ? visits : "–"}</b>
      {#if web && visitChange !== null && compare === "prev"}<small class:up={visitChange > 0} class:down={visitChange < 0}>{visitChange > 0 ? "▲" : visitChange < 0 ? "▼" : "="} {Math.abs(visitChange)}% {$t("vsBefore")}</small>{/if}</div>
    <div><span>{$t("stViews")}</span><b>{web ? views : "–"}</b></div>
    <div><span>{$t("stConv")}</span><b>{web && visits ? Math.min(100, (webOrders / visits) * 100).toLocaleString(undefined, { maximumFractionDigits: 1 }) + "%" : "–"}</b>
      {#if web && visits}<small>{fill($t("stConvN"), webOrders, visits)}</small>{/if}</div>
  </div>
  <div class="kpis">
    <div><span>{$t("statOrders")}</span><b>{inPeriod.length}</b>
      {#if change !== null && compare === "prev"}<small class:up={change > 0} class:down={change < 0}>{change > 0 ? "▲" : change < 0 ? "▼" : "="} {Math.abs(change)}% {$t("vsBefore")}</small>{/if}</div>
    <div><span>{$t("statRevenue")}</span><b class="rev">{money(revenue)}</b></div>
    <div><span>{$t("statItems")}</span><b>{itemsSold}</b></div>
    <div><span>{$t("statBuyers")}</span><b>{buyers}</b></div>
  </div>

  <section class="chart" aria-label={$t("ordersOverTime")}>
    <div class="head">
      <div class="mtabs" role="tablist">
        <button role="tab" aria-selected={metric === "visits"} class:on={metric === "visits"} onclick={() => (metric = "visits")}>{$t("stVisits")}</button>
        <button role="tab" aria-selected={metric === "orders"} class:on={metric === "orders"} onclick={() => (metric = "orders")}>{$t("statOrders")}</button>
        <button role="tab" aria-selected={metric === "revenue"} class:on={metric === "revenue"} onclick={() => (metric = "revenue")}>{$t("statRevenue")}{mainCur() ? ` (${mainCur()})` : ""}</button>
      </div>
      <label class="per">{$t("stCompare")}<select bind:value={compare}><option value="none">{$t("stNone")}</option><option value="prev">{$t("stPrev")}</option></select></label>
    </div>
    {#if metric !== "visits" && !inPeriod.length}<p class="muted">{$t("noOrdersPeriod")}</p>{/if}
    {#if metric === "visits" && seen === "off"}<p class="muted">{$t("stOff")}</p>{/if}
    <div class="bars" style={`--n:${bars2.length}`}>
      {#each bars2 as b, i}
        <div class="bar" title={`${b.label}: ${fmt(b.n)}${compare === "prev" ? ` · ${$t("stPrev")}: ${fmt(b.p)}` : ""}`}>
          {#if compare === "prev"}<em style={`height:${(b.p / maxBar) * 100}%`}></em>{/if}
          <i style={`height:${(b.n / maxBar) * 100}%`} class:zero={!b.n}></i>
          {#if bars2.length <= 12 || i % Math.ceil(bars2.length / 8) === 0}<span>{b.label}</span>{/if}
        </div>
      {/each}
    </div>
    {#if compare === "prev"}<p class="legend small"><span class="k now"></span>{$t("stThis")} <span class="k prev"></span>{$t("stPrev")}</p>{/if}
    <p class="muted small">{$t("visitsNote")}</p>
  </section>

  {#if web?.sources.length}
  <section>
    <h2>{$t("stSources")}</h2>
    <ul class="srcs">
      {#each web.sources as x}<li><span>{sourceName(x.k)}</span><i style={`width:${(x.n / maxSource) * 100}%`}></i><b>{x.n}</b></li>{/each}
    </ul>
  </section>
  {/if}

  {#if web?.words}
  <section>
    <h2>{$t("stWords")}</h2>
    <p class="muted small">{$t("stWordsP")}</p>
    {#if web.words.length}<ul class="srcs">
      {#each web.words as x}<li><span>{x.k}</span><i style={`width:${(x.n / web.words[0].n) * 100}%`}></i><b>{x.n}</b></li>{/each}
    </ul>{:else}<p class="muted">{$t("stWordsNo")}</p>{/if}
  </section>
  {/if}

  <section>
    <h2>{$t("stBuyers")}</h2>
    <div class="kpis three">
      <div><span>{$t("reviewsWord")}</span><b>{periodReviews}</b></div>
      <div><span>{$t("stRepeat")}</span><b>{repeat}</b></div>
      <div><span>{$t("stOpen")}</span><b>{pendingOrders}</b></div>
    </div>
  </section>

  <section>
    <div class="head">
      <h2>{$t("perListing")}</h2>
      <label class="per">{$t("sortBy")}
        <select bind:value={sortBy}>
          <option value="views">{$t("stViews")}</option><option value="favs">{$t("stFavs")}</option><option value="orders">{$t("statOrders")}</option><option value="revenue">{$t("statRevenue")}</option>
          <option value="units">{$t("statItems")}</option><option value="title">{$t("sTitle")}</option>
        </select>
      </label>
    </div>
    <div class="table" role="table">
      <div class="tr th" role="row">
        <span role="columnheader">{$t("listings")}</span><span role="columnheader">{$t("stViews")}</span><span role="columnheader">{$t("stFavs")}</span><span role="columnheader">{$t("statOrders")}</span><span role="columnheader">{$t("statItems")}</span>
        <span role="columnheader">{$t("statRevenue")}</span><span role="columnheader">{$t("rating")}</span><span role="columnheader">{$t("stockCol")}</span>
      </div>
      {#each rows.slice(page * PER, page * PER + PER) as r (r.key)}
        <div class="tr" role="row">
          <span class="ti" role="cell"><span class="th2"><Cover src={r.cover} category={r.category} title={r.title} /></span><b>{r.title}</b></span>
          <span role="cell">{web ? r.views : "–"}</span><span role="cell">{web ? r.favs : "–"}</span><span role="cell">{r.orders}</span><span role="cell">{r.units}</span><span role="cell">{money(r.revenue)}</span>
          <span role="cell">{r.nrev ? `★ ${(r.rating / r.nrev).toFixed(1)} (${r.nrev})` : "–"}</span>
          <span role="cell" class:bad={r.physical && r.stock === 0}>{r.physical ? (r.stock == null ? "∞" : r.stock) : "–"}</span>
        </div>
      {/each}
    </div>
    {#if pages > 1}
      <div class="pager">
        <button disabled={page === 0} onclick={() => (page -= 1)} aria-label="‹">‹</button>
        <span>{page + 1} / {pages}</span>
        <button disabled={page >= pages - 1} onclick={() => (page += 1)} aria-label="›">›</button>
      </div>
    {/if}
  </section>

  {:else}
  <section>
    <p class="muted">{$t("serviceHelp")}</p>
    <div class="badges">
      <div class:got={fast}><b>{fast ? "✓" : "○"} {$t("bFast")}</b><small>{$t("bFastP")}</small></div>
      <div class:got={smooth}><b>{smooth ? "✓" : "○"} {$t("bShip")}</b><small>{$t("bShipP")}</small></div>
      <div class:got={great}><b>{great ? "✓" : "○"} {$t("bReviews")}</b><small>{$t("bReviewsP")}</small></div>
    </div>
    <p class="star">{fast && smooth && great ? "★ " + $t("bStar") : $t("bStarHow")}</p>
    <div class="svc four">
      <div>
        <span>{$t("svcReplies")}</span><b>{pct(replies.ok, replies.n)}</b>
        <small>{replies.n ? fill($t("svcRepliesN"), replies.ok, replies.n) : $t("svcNone")}{#if replies.ok} · {$t("svcTypical")} {hours(replies.median)}{/if}</small>
        <small class="std">{$t("stdReplies")}</small><small class="std">{$t("goalReplies")}</small>
      </div>
      <div>
        <span>{$t("svcOnTime")}</span><b>{pct(onTime.ok, onTime.n)}</b>
        <small>{onTime.n ? fill($t("svcOnTimeN"), onTime.ok, onTime.n) : $t("svcNone")}</small>
        <small class="std">{$t("stdShip")}</small><small class="std">{$t("goalShip")}</small>
      </div>
      <div>
        <span>{$t("svcRating")}</span><b>{reviews.length ? avgRating.toFixed(1) : "–"}</b>
        <small>{fill($t("svcReviewsN"), reviews.length)}</small>
        <small class="std">{$t("stdRating")}</small><small class="std">{$t("goalRating")}</small>
      </div>
      <div>
        <span>{$t("svcCases")}</span><b>{reports}</b>
        <small>{fill($t("svcCasesN"), reports, sales.filter(s => s.order.time >= Date.now() - SVC).length)}</small>
        <small class="std">{$t("stdCases")}</small>
      </div>
    </div>
    <p class="muted small">{$t("svcLocalNote")}</p>
    <p class="muted small">{$t("trSeller")}{#if signs} {$t("trShown")} <b>{[signs.reply && $t(signs.reply === "h" ? "trReplyH" : "trReplyD"), signs.ship && $t("trShip")].filter(Boolean).join(" · ")}</b>{/if}</p>
  </section>
  {/if}
{/if}

<style>
  .kpis.seen { margin-bottom: 14px; }
  .srcs { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; max-width: 640px; }
  .srcs li { display: grid; grid-template-columns: 170px minmax(0, 1fr) 48px; gap: 12px; align-items: center; }
  .srcs i { height: 14px; border-radius: 4px; background: var(--brand); min-width: 3px; }
  .srcs b { text-align: right; }
  .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; flex-wrap: wrap; }
  .per { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .per select { width: auto; }
  section { margin-top: 40px; }
  .kpis, .svc { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: 12px; padding: 22px 0; margin-top: 12px; }
  .svc { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .svc.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .kpis.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 900px) { .svc.four, .kpis.three { grid-template-columns: 1fr 1fr; row-gap: 18px; } }
  .std { color: var(--soft); font-size: 13px; }
  .badges { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 16px; }
  .badges div { border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; display: grid; gap: 4px; }
  .badges div.got { border-color: var(--ok); }
  .badges div.got b { color: var(--ok); }
  .badges small { color: var(--soft); }
  .star { font-weight: 600; }
  .mtabs { display: flex; gap: 20px; }
  .mtabs button { all: unset; cursor: pointer; font-weight: 700; font-size: 20px; color: var(--soft); border-bottom: 3px solid transparent; padding-bottom: 4px; }
  .mtabs button.on { color: var(--ink); border-color: var(--ink); }
  .mtabs button:focus-visible { outline: 3px solid var(--blue); }
  .bar em { position: absolute; left: 50%; bottom: 0; width: 3px; transform: translateX(-50%); background: var(--soft); opacity: .55; border-radius: 2px; }
  .legend { display: flex; gap: 8px; align-items: center; color: var(--soft); }
  .k { width: 12px; height: 12px; border-radius: 3px; display: inline-block; }
  .k.now { background: var(--brand, #f1641e); }
  .k.prev { background: var(--soft); opacity: .55; }
  .kpis div, .svc div { display: grid; gap: 6px; padding: 0 24px; border-left: 1px solid var(--line); align-content: start; }
  .kpis div:first-child, .svc div:first-child { border-left: 0; }
  .kpis span, .svc span { font-weight: 600; }
  .kpis b, .svc b { font-size: 34px; font-weight: 600; letter-spacing: -.02em; }
  .kpis b.rev { font-size: 24px; line-height: 1.5; }
  small { color: var(--soft); }
  small.up { color: var(--ok); }
  small.down { color: var(--bad); }
  @media (max-width: 760px) { .kpis, .svc { grid-template-columns: 1fr 1fr; row-gap: 20px; } .kpis div:nth-child(3), .svc div:nth-child(3) { border-left: 0; } }
  .bars { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 3px; height: 180px; align-items: end; padding-bottom: 22px; border-bottom: 1px solid var(--line); }
  .bar { position: relative; height: 100%; display: flex; align-items: end; }
  .bar i { display: block; width: 100%; background: var(--brand); border-radius: 4px 4px 0 0; min-height: 2px; }
  .bar i.zero { background: var(--line); }
  .bar span { position: absolute; top: 100%; left: 0; margin-top: 4px; font-size: 11px; color: var(--soft); white-space: nowrap; }
  .table { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; margin-top: 12px; }
  .tr { display: grid; grid-template-columns: minmax(0, 3fr) repeat(7, minmax(0, 1fr)); gap: 12px; padding: 10px 16px; align-items: center; border-top: 1px solid var(--line); }
  .tr.th { border-top: 0; background: var(--side); font-weight: 600; font-size: 14px; }
  .ti { display: flex; gap: 12px; align-items: center; min-width: 0; }
  .ti b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .th2 { width: 44px; flex: none; border-radius: 6px; overflow: hidden; }
  .bad { color: var(--bad); font-weight: 600; }
  @media (max-width: 760px) { .tr { grid-template-columns: minmax(0, 2fr) repeat(2, minmax(0, 1fr)); } .tr > :nth-child(n + 4) { display: none; } }
  .pager { display: flex; gap: 10px; align-items: center; justify-content: center; margin-top: 12px; }
</style>
