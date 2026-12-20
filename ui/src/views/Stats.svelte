<script lang="ts">
  // Statistics: orders over time, each listing's results, and how well the shop serves buyers.
  import type { Api, ChatMessage, Item, Order, Product, Review, Store } from "../lib/api";
  import { b64, fiatTotal, isHotOrder, isPhysical, item, sameHash, shipByDate, shippedAt } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";

  let { api, part = "traffic" }: { api: Api; part?: "traffic" | "service" } = $props();

  type Sale = { order: Item<Order>; pkey: string; product: Product | null; done: boolean };
  let store: Item<Store> | null = $state(null);
  let products: Item<Product>[] = $state([]);
  let sales: Sale[] = $state([]);
  let reviews: Item<Review>[] = $state([]);
  let msgs: ChatMessage[] = $state([]);
  let loaded = $state(false);
  let days = $state(30);
  let sortBy = $state<"orders" | "revenue" | "units" | "title">("orders");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) products = await api.productsForStore(store.hash);
    const raw = await api.mySales();
    const cache: Record<string, Product | null> = {};
    sales = await Promise.all(raw.map(async order => {
      const pkey = b64(order.value.product_hash);
      if (!(pkey in cache)) { const rec = await api.latestProduct(order.value.product_hash).catch(() => null); cache[pkey] = rec ? item<Product>(rec).value : null; }
      return { order, pkey, product: cache[pkey], done: await api.isDelivered(order.hash).catch(() => false) };
    }));
    loaded = true;
    // Slower extras: reviews and messages.
    const rs: Item<Review>[] = [];
    for (const p of products) rs.push(...(await api.reviewsForProduct(p.hash).catch(() => [])));
    reviews = rs;
    msgs = await api.myMessages().catch(() => []);
  }
  load();

  const units = (s: Sale) => (isPhysical(s.product) || s.order.value.ship_to ? s.order.value.quantity || 1 : 1);
  const unit = (s: Sale) => (isHotOrder(s.order.value) ? "HOT" : s.order.value.currency ?? "");
  function total(s: Sale) {
    const o = s.order.value;
    if (!isHotOrder(o)) return Number(fiatTotal(o.price_fiat ?? "", units(s), o.shipping_fiat ?? "", o.discount_percent ?? 0, o.sale_percent ?? 0));
    return Number(o.ship_to ? orderTotal(o.price_hot, units(s), o.shipping_hot ?? "") : o.price_hot);
  }
  const fmt = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const money = (by: Record<string, number>) =>
    Object.entries(by).map(([u, v]) => `${u === "HOT" ? fmt(v) : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${u}`).join(" + ") || "0";

  let since = $derived(Date.now() - days * 864e5);
  let inPeriod = $derived(sales.filter(s => s.order.time >= since));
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
  let maxBar = $derived(Math.max(1, ...bars.map(b => b.n)));

  // One row per listing, including listings with no orders yet.
  type Row = { key: string; title: string; cover: string; category: string; orders: number; units: number; revenue: Record<string, number>; rating: number; nrev: number; stock: number | null | undefined; physical: boolean };
  let rows = $derived.by(() => {
    const map: Record<string, Row> = {};
    for (const p of products) map[p.key] = { key: p.key, title: p.value.title, cover: p.value.cover_image, category: p.value.category, orders: 0, units: 0, revenue: {}, rating: 0, nrev: 0, stock: p.value.stock, physical: isPhysical(p.value) };
    for (const s of inPeriod) {
      const r = map[s.pkey] ??= { key: s.pkey, title: s.product?.title ?? "…", cover: s.product?.cover_image ?? "", category: s.product?.category ?? "", orders: 0, units: 0, revenue: {}, rating: 0, nrev: 0, stock: s.product?.stock, physical: isPhysical(s.product) };
      r.orders++; r.units += units(s); r.revenue[unit(s)] = (r.revenue[unit(s)] ?? 0) + total(s);
    }
    for (const rv of reviews) {
      const r = map[b64(rv.value.product_hash)];
      if (r) { r.rating += rv.value.rating; r.nrev++; }
    }
    const list = Object.values(map);
    const rev = (r: Row) => Object.values(r.revenue).reduce((a, b) => a + b, 0);
    list.sort((a, b) => sortBy === "title" ? a.title.localeCompare(b.title) : sortBy === "revenue" ? rev(b) - rev(a) : sortBy === "units" ? b.units - a.units : b.orders - a.orders);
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
  <div class="kpis">
    <div><span>{$t("statOrders")}</span><b>{inPeriod.length}</b>
      {#if change !== null}<small class:up={change > 0} class:down={change < 0}>{change > 0 ? "▲" : change < 0 ? "▼" : "="} {Math.abs(change)}% {$t("vsBefore")}</small>{/if}</div>
    <div><span>{$t("statRevenue")}</span><b class="rev">{money(revenue)}</b></div>
    <div><span>{$t("statItems")}</span><b>{itemsSold}</b></div>
    <div><span>{$t("statBuyers")}</span><b>{buyers}</b></div>
  </div>

  <section class="chart" aria-label={$t("ordersOverTime")}>
    <h2>{$t("ordersOverTime")}</h2>
    {#if !inPeriod.length}<p class="muted">{$t("noOrdersPeriod")}</p>{/if}
    <div class="bars" style={`--n:${bars.length}`}>
      {#each bars as b, i}
        <div class="bar" title={`${b.label}: ${b.n}`}>
          <i style={`height:${(b.n / maxBar) * 100}%`} class:zero={!b.n}></i>
          {#if bars.length <= 12 || i % Math.ceil(bars.length / 8) === 0}<span>{b.label}</span>{/if}
        </div>
      {/each}
    </div>
    <p class="muted small">{$t("visitsNote")}</p>
  </section>

  <section>
    <div class="head">
      <h2>{$t("perListing")}</h2>
      <label class="per">{$t("sortBy")}
        <select bind:value={sortBy}>
          <option value="orders">{$t("statOrders")}</option><option value="revenue">{$t("statRevenue")}</option>
          <option value="units">{$t("statItems")}</option><option value="title">{$t("sTitle")}</option>
        </select>
      </label>
    </div>
    <div class="table" role="table">
      <div class="tr th" role="row">
        <span role="columnheader">{$t("listings")}</span><span role="columnheader">{$t("statOrders")}</span><span role="columnheader">{$t("statItems")}</span>
        <span role="columnheader">{$t("statRevenue")}</span><span role="columnheader">{$t("rating")}</span><span role="columnheader">{$t("stockCol")}</span>
      </div>
      {#each rows.slice(page * PER, page * PER + PER) as r (r.key)}
        <div class="tr" role="row">
          <span class="ti" role="cell"><span class="th2"><Cover src={r.cover} category={r.category} title={r.title} /></span><b>{r.title}</b></span>
          <span role="cell">{r.orders}</span><span role="cell">{r.units}</span><span role="cell">{money(r.revenue)}</span>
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
    <div class="svc">
      <div>
        <span>{$t("svcReplies")}</span><b>{pct(replies.ok, replies.n)}</b>
        <small>{replies.n ? fill($t("svcRepliesN"), replies.ok, replies.n) : $t("svcNone")}{#if replies.ok} · {$t("svcTypical")} {hours(replies.median)}{/if}</small>
      </div>
      <div>
        <span>{$t("svcOnTime")}</span><b>{pct(onTime.ok, onTime.n)}</b>
        <small>{onTime.n ? fill($t("svcOnTimeN"), onTime.ok, onTime.n) : $t("svcNone")}</small>
      </div>
      <div>
        <span>{$t("svcRating")}</span><b>{reviews.length ? avgRating.toFixed(1) : "–"}</b>
        <small>{fill($t("svcReviewsN"), reviews.length)}</small>
      </div>
    </div>
    <p class="muted small">{$t("svcLocalNote")}</p>
  </section>
  {/if}
{/if}

<style>
  .head { display: flex; justify-content: space-between; align-items: end; gap: 16px; flex-wrap: wrap; }
  .per { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .per select { width: auto; }
  section { margin-top: 40px; }
  .kpis, .svc { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); border: 1px solid var(--line); border-radius: 12px; padding: 22px 0; margin-top: 12px; }
  .svc { grid-template-columns: repeat(3, minmax(0, 1fr)); }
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
  .tr { display: grid; grid-template-columns: minmax(0, 3fr) repeat(5, minmax(0, 1fr)); gap: 12px; padding: 10px 16px; align-items: center; border-top: 1px solid var(--line); }
  .tr.th { border-top: 0; background: var(--side); font-weight: 600; font-size: 14px; }
  .ti { display: flex; gap: 12px; align-items: center; min-width: 0; }
  .ti b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .th2 { width: 44px; flex: none; border-radius: 6px; overflow: hidden; }
  .bad { color: var(--bad); font-weight: 600; }
  @media (max-width: 760px) { .tr { grid-template-columns: minmax(0, 2fr) repeat(2, minmax(0, 1fr)); } .tr > :nth-child(n + 4) { display: none; } }
  .pager { display: flex; gap: 10px; align-items: center; justify-content: center; margin-top: 12px; }
</style>
