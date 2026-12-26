<script lang="ts">
  // Monthly money summary for the seller, computed from their own orders
  // (PeerCraft takes no fees, so sales minus discounts is what the seller keeps).
  import type { Api, Item, Order, OrderMarks, Product, Store } from "../lib/api";
  import { isHotOrder, item, isPhysical, methodKey, NO_MARKS, orderCents, sameHash } from "../lib/api";
  import { fill, t } from "../lib/i18n";
  import { isIyziLink } from "../lib/iyzico";

  let { api, part = "account", go = () => {} }: { api: Api; part?: "account" | "statements"; go?: (v: "fin-pay" | "fin-statements") => void } = $props();
  let storeV = $state<Store | null>(null);
  type Row = { order: Item<Order>; title: string; done: boolean; physical: boolean; marks: OrderMarks };
  let rows = $state<Row[]>([]);
  let loaded = $state(false);

  async function load() {
    const sales = (await api.mySales()).sort((a, b) => b.time - a.time);
    rows = await Promise.all(sales.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const p = rec ? item<Product>(rec).value : null;
      return { order, title: p?.title ?? "…", done: await api.isDelivered(order.hash).catch(() => false), marks: await api.orderMarks(order.hash).catch(() => NO_MARKS), physical: isPhysical(p) || !!order.value.ship_to };
    }));
    const mine = (await api.allStores().catch(() => [])).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    if (mine[0]) storeV = ((await api.getStore(mine[0].hash).catch(() => null)) ?? mine[0]).value;
    loaded = true;
  }
  load();

  const monthKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  let mon = $state(new Date().getMonth() + 1);
  let year = $state(new Date().getFullYear());
  let month = $derived(`${year}-${String(mon).padStart(2, "0")}`);
  let years = $derived([...new Set([new Date().getFullYear(), ...rows.map(r => new Date(r.order.time).getFullYear())])].sort().reverse());
  let expand = $state(false);
  let curDefault = $derived(storeV?.currency || "USD");
  let payWays = $derived([storeV?.card_link && $t(isIyziLink(storeV.card_link) ? "mCardIyzi" : "mCard"), storeV?.paypal_me && "PayPal", storeV?.pickup && $t("mCash"), storeV?.wallet_address && "HOT"].filter(Boolean).join(" · "));
  let allCur = $derived.by(() => {
    const m = new Map<string, { done: number; open: number }>();
    for (const r of rows) { const p = parts(r); const a = m.get(p.cur) ?? { done: 0, open: 0 }; if (r.done) a.done += p.total; else a.open += p.total; m.set(p.cur, a); }
    return [...m.entries()];
  });
  const monthLabel = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  /** Money parts of one order; `back` is what was paid back (everything when it was cancelled). */
  function parts(r: Row) {
    const o = r.order.value;
    const less = (total: number) => (r.marks.cancelled ? total : Math.min(total, r.marks.refunded / 100));
    const qty = o.quantity || 1;
    if (isHotOrder(o)) {
      const items = Number(o.price_hot || 0) * qty;
      const ship = Number(o.shipping_hot || 0);
      return { cur: "HOT", items, ship, disc: 0, back: less(items + ship), total: items + ship - less(items + ship) };
    }
    const c = (v?: string) => Math.round(Number(v || "0") * 100);
    let items = c(o.price_fiat) * qty, ship = c(o.shipping_fiat);
    const total = orderCents(o);
    // Faster shipping counts as shipping, gift wrap as part of the items.
    ship += c(o.ship_upgrade_fiat); items += c(o.gift_wrap_fiat);
    const disc = items + ship - total;
    return { cur: o.currency || "", items: items / 100, ship: ship / 100, disc: disc / 100, back: less(total / 100), total: total / 100 - less(total / 100) };
  }

  let inMonth = $derived(rows.filter(r => monthKey(r.order.time) === month));
  let byCur = $derived.by(() => {
    const m = new Map<string, { orders: number; items: number; ship: number; disc: number; back: number; total: number; waiting: number }>();
    for (const r of inMonth) {
      const p = parts(r);
      const s = m.get(p.cur) ?? { orders: 0, items: 0, ship: 0, disc: 0, back: 0, total: 0, waiting: 0 };
      s.orders++; s.items += p.items; s.ship += p.ship; s.disc += p.disc; s.back += p.back;
      if (r.done) s.total += p.total; else s.waiting += p.total;
      m.set(p.cur, s);
    }
    return [...m.entries()];
  });
  let tilesCur = $derived(byCur.length ? byCur : [[curDefault, { orders: 0, items: 0, ship: 0, disc: 0, back: 0, total: 0, waiting: 0 }] as (typeof byCur)[number]]);
  const money = (v: number, cur: string) => {
    if (cur === "HOT") return `${+v.toFixed(4)} HOT`;
    try { return v.toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${v.toFixed(2)} ${cur}`; }
  };

  function csv() {
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["date", "order", "item", "quantity", "options", "payment", "currency", "items", "discount_code", "discount", "shipping", "refunded", "total", "status"];
    const lines = [head.join(",")];
    for (const r of inMonth) {
      const o = r.order.value, p = parts(r);
      lines.push([new Date(r.order.time).toISOString().slice(0, 10), r.order.key.slice(-10), r.title, o.quantity || 1, (o.choices ?? []).join(" / "),
        isHotOrder(o) ? "HOT" : o.method, p.cur, p.items.toFixed(2), o.discount_code ?? "", p.disc.toFixed(2), p.ship.toFixed(2), p.back.toFixed(2), p.total.toFixed(2),
        r.marks.cancelled ? "cancelled" : r.done ? (r.physical ? "shipped" : "delivered") : "open"].map(q).join(","));
    }
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `peercraft-${month}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

{#if part === "statements"}
<nav class="crumb"><span>{$t("nPayAccount")}</span> › <span>{$t("nStatements")}</span></nav>
<h1>{$t("fSummary")}</h1>
{#if !loaded}<p class="muted">…</p>
{:else}
  <div class="bar">
    <select aria-label={$t("fMonth")} bind:value={mon}>{#each Array.from({ length: 12 }, (_, i) => i + 1) as m}<option value={m}>{new Date(2024, m - 1, 1).toLocaleDateString(undefined, { month: "long" })}</option>{/each}</select>
    <select aria-label={$t("fYear")} bind:value={year}>{#each years as y}<option value={y}>{y}</option>{/each}</select>
    <button class="ghost" aria-pressed={expand} onclick={() => (expand = !expand)}>⤢ {expand ? $t("fCollapse") : $t("fExpand")}</button>
  </div>
  {#each tilesCur as [cur, s]}
    <p class="netline">{fill($t("fNetLine"), monthLabel(month))} <b class="pos">{money(s.total + s.waiting, cur)}</b></p>
    <h2>{$t("fSalesFees")}</h2>
    <div class="tiles">
      <div class="tile"><span>🛍 {$t("fSales")}</span><b class="pos">{money(s.items + s.ship - s.disc - s.back, cur)}</b>
        {#if expand}<dl><div><dt>{$t("fItems")}</dt><dd>{money(s.items, cur)}</dd></div><div><dt>{$t("fShipping")}</dt><dd>{money(s.ship, cur)}</dd></div><div><dt>{$t("fDiscounts")}</dt><dd>−{money(s.disc, cur)}</dd></div>{#if s.back}<div><dt>{$t("fRefunds")}</dt><dd>−{money(s.back, cur)}</dd></div>{/if}<div><dt>{$t("fOrders")}</dt><dd>{s.orders}</dd></div></dl>{/if}</div>
      <div class="tile"><span>💳 {$t("fFees")}</span><b>{money(0, cur)}</b>{#if expand}<p class="muted small">{$t("fNoFees")}</p>{/if}</div>
    </div>
    <h2>{$t("fServices")}</h2>
    <div class="tiles">
      <div class="tile"><span>📣 {$t("marketing")}</span><b>{money(0, cur)}</b>{#if expand}<p class="muted small">{$t("fMarketingNote")}</p>{/if}</div>
      <div class="tile"><span>🚚 {$t("fShippingLabels")}</span><b>{money(0, cur)}</b>{#if expand}<p class="muted small">{$t("fLabelsNote")}</p>{/if}</div>
    </div>
  {/each}
  <div class="hd"><h2>{$t("fAllActivity")}</h2><button class="ghost" onclick={csv} disabled={!inMonth.length}>{$t("fGenCsv")}</button></div>
  {#if !inMonth.length}<div class="empty">{$t("fNone")}</div>
  {:else}
  <div class="scroll"><table>
    <thead><tr><th>{$t("fDate")}</th><th>{$t("fType")}</th><th>{$t("fDesc")}</th><th>{$t("fAmount")}</th><th>{$t("fFeesTaxes")}</th><th>{$t("fNetCol")}</th></tr></thead>
    <tbody>
      {#each inMonth as r (r.order.key)}
        {@const p = parts(r)}
        <tr><td>{new Date(r.order.time).toLocaleDateString()}</td><td>{$t("fSale")}</td>
          <td>{r.title}<div class="muted small">{isHotOrder(r.order.value) ? "HOT" : $t(methodKey(r.order.value.method) as any)}{#if r.order.value.discount_code} · {r.order.value.discount_code}{/if}{#if p.back} · ↩ {money(p.back, p.cur)}{/if} · {r.marks.cancelled ? $t("evCancelled") : r.done ? (r.physical ? $t("shipped") : $t("delivered")) : $t("fOpen")}</div></td>
          <td>{money(p.total, p.cur)}</td><td>—</td><td class="pos">{money(p.total, p.cur)}</td></tr>
      {/each}
    </tbody>
  </table></div>
  {/if}
{/if}
{:else}
<h1>{$t("nPayAccount")}</h1>
{#if !loaded}<p class="muted">…</p>
{:else}
  <div class="tiles three">
    {#each allCur as [cur, a]}
      <div class="tile"><span>{$t("fCurrent")}</span><b>{money(a.done, cur)}</b><small class="muted">{$t("fCurrentP")}</small></div>
      <div class="tile"><span>{$t("fPending")}</span><b>{money(a.open, cur)}</b><small class="muted">{$t("fPendingP")}</small></div>
      <div class="tile"><span>{$t("total")}</span><b>{money(a.done + a.open, cur)}</b><small class="muted">{$t("fTotalP")}</small></div>
    {:else}
      <div class="tile"><span>{$t("fCurrent")}</span><b>{money(0, curDefault)}</b><small class="muted">{$t("fCurrentP")}</small></div>
      <div class="tile"><span>{$t("fPending")}</span><b>{money(0, curDefault)}</b><small class="muted">{$t("fPendingP")}</small></div>
      <div class="tile"><span>{$t("total")}</span><b>{money(0, curDefault)}</b><small class="muted">{$t("fTotalP")}</small></div>
    {/each}
  </div>
  <p class="note">{$t("fDirect")}</p>
  <div class="tiles">
    <div class="tile"><span>{$t("fPayWays")}</span><b class="mid">{payWays || $t("fNoWays")}</b><button class="link" onclick={() => go("fin-pay")}>{$t("nPaySettings")}</button></div>
    <div class="tile"><span>{fill($t("fDue"), monthLabel(monthKey(Date.now())))}</span><b class="mid">{$t("fNothingDue")}</b><small class="muted">{$t("fNoFees")}</small></div>
  </div>
  <div class="hd"><h2>{$t("fRecent")}</h2><button class="link" onclick={() => go("fin-statements")}>{$t("nStatements")}</button></div>
  {#if !rows.length}<div class="empty">{$t("fNone")}</div>
  {:else}
  <div class="scroll"><table>
    <thead><tr><th>{$t("fDate")}</th><th>{$t("fType")}</th><th>{$t("fDesc")}</th><th>{$t("fAmount")}</th><th></th></tr></thead>
    <tbody>
      {#each rows.slice(0, 10) as r (r.order.key)}
        {@const p = parts(r)}
        <tr><td>{new Date(r.order.time).toLocaleDateString()}</td><td>{$t("fSale")}</td><td>{r.title}</td><td>{money(p.total, p.cur)}</td>
          <td class:ok={r.done}>{r.marks.cancelled ? $t("evCancelled") : r.done ? "✓" : $t("fOpen")}</td></tr>
      {/each}
    </tbody>
  </table></div>
  {/if}
{/if}
{/if}

<style>
  .bar select { width: auto; }
  .crumb { color: var(--soft); font-size: 14px; margin-bottom: 4px; }
  .netline { font-size: 20px; margin: 18px 0 6px; }
  .pos { color: var(--ok); }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px;  margin: 10px 0 22px; }
  .tiles.three { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 760px) { .tiles.three { grid-template-columns: 1fr; } }
  .tile { border: 1px solid var(--line); border-radius: 14px; padding: 16px 18px; display: grid; gap: 6px; align-content: start; }
  .tile > span { font-weight: 600; }
  .tile b { font-size: 26px; }
  .tile b.mid { font-size: 18px; }
  .tile dl { margin-top: 6px; }
  .note { border-left: 3px solid var(--ok); padding: 6px 12px;  }
  .hd { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 22px; }
  .link { all: unset; cursor: pointer; text-decoration: underline; font-weight: 600; justify-self: start; }
  .link:focus-visible { outline: 3px solid var(--blue); }
  .bar { display: flex; gap: 14px; align-items: end; flex-wrap: wrap; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin: 0; }
  dt { color: var(--soft); font-size: 14px; }
  dd { margin: 0; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 9px 8px; border-bottom: 1px solid var(--line); }
  .scroll { overflow-x: auto;  }
  .ok { color: var(--ok); font-weight: 700; }
</style>
