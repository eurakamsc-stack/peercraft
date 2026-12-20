<script lang="ts">
  // Monthly money summary for the seller, computed from their own orders
  // (PeerCraft takes no fees, so sales minus discounts is what the seller keeps).
  import type { Api, Item, Order, Product } from "../lib/api";
  import { isHotOrder, item, isPhysical, methodKey, orderFiat } from "../lib/api";
  import { t } from "../lib/i18n";

  let { api, part = "account" }: { api: Api; part?: "account" | "statements" } = $props();
  type Row = { order: Item<Order>; title: string; done: boolean; physical: boolean };
  let rows = $state<Row[]>([]);
  let loaded = $state(false);

  async function load() {
    const sales = (await api.mySales()).sort((a, b) => b.time - a.time);
    rows = await Promise.all(sales.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const p = rec ? item<Product>(rec).value : null;
      return { order, title: p?.title ?? "…", done: await api.isDelivered(order.hash).catch(() => false), physical: isPhysical(p) || !!order.value.ship_to };
    }));
    loaded = true;
  }
  load();

  const monthKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  let months = $derived([...new Set([monthKey(Date.now()), ...rows.map(r => monthKey(r.order.time))])].sort().reverse());
  let month = $state(monthKey(Date.now()));
  const monthLabel = (k: string) => new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

  /** Money parts of one order, in cents (fiat) or HOT units. */
  function parts(o: Order) {
    const qty = o.quantity || 1;
    if (isHotOrder(o)) {
      const items = Number(o.price_hot || 0) * qty;
      const ship = Number(o.shipping_hot || 0);
      return { cur: "HOT", items, ship, disc: 0, total: items + ship };
    }
    const c = (v?: string) => Math.round(Number(v || "0") * 100);
    const items = c(o.price_fiat) * qty;
    const ship = c(o.shipping_fiat);
    const total = Math.round(Number(orderFiat(o)) * 100);
    const disc = items + ship - total;
    return { cur: o.currency || "", items: items / 100, ship: ship / 100, disc: disc / 100, total: total / 100 };
  }

  let inMonth = $derived(rows.filter(r => monthKey(r.order.time) === month));
  let byCur = $derived.by(() => {
    const m = new Map<string, { orders: number; items: number; ship: number; disc: number; total: number; waiting: number }>();
    for (const r of inMonth) {
      const p = parts(r.order.value);
      const s = m.get(p.cur) ?? { orders: 0, items: 0, ship: 0, disc: 0, total: 0, waiting: 0 };
      s.orders++; s.items += p.items; s.ship += p.ship; s.disc += p.disc;
      if (r.done) s.total += p.total; else s.waiting += p.total;
      m.set(p.cur, s);
    }
    return [...m.entries()];
  });
  const money = (v: number, cur: string) => {
    if (cur === "HOT") return `${+v.toFixed(4)} HOT`;
    try { return v.toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${v.toFixed(2)} ${cur}`; }
  };

  function csvFor(m: string) { const keep = month; month = m; csv(); month = keep; }
  function monthSum(m: string) { const out = new Map<string, number>(); for (const r of rows.filter(r => monthKey(r.order.time) === m)) { const p = parts(r.order.value); out.set(p.cur, (out.get(p.cur) ?? 0) + p.total); } return [...out.entries()]; }
  function csv() {
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const head = ["date", "order", "item", "quantity", "options", "payment", "currency", "items", "discount_code", "discount", "shipping", "total", "status"];
    const lines = [head.join(",")];
    for (const r of inMonth) {
      const o = r.order.value, p = parts(o);
      lines.push([new Date(r.order.time).toISOString().slice(0, 10), r.order.key.slice(-10), r.title, o.quantity || 1, (o.choices ?? []).join(" / "),
        isHotOrder(o) ? "HOT" : o.method, p.cur, p.items.toFixed(2), o.discount_code ?? "", p.disc.toFixed(2), p.ship.toFixed(2), p.total.toFixed(2),
        r.done ? (r.physical ? "shipped" : "delivered") : "open"].map(q).join(","));
    }
    const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `peercraft-${month}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

{#if part === "statements"}
<h1>{$t("nStatements")}</h1>
<p class="muted">{$t("fStatementsHelp")}</p>
{#if !loaded}<p class="muted">…</p>
{:else}
  <div class="scroll"><table>
    <thead><tr><th>{$t("fMonth")}</th><th>{$t("fOrders")}</th><th>{$t("total")}</th><th></th></tr></thead>
    <tbody>
      {#each months as m}
        {@const n = rows.filter(r => monthKey(r.order.time) === m).length}
        <tr><td>{monthLabel(m)}</td><td>{n}</td><td>{monthSum(m).map(([c, v]) => money(v, c)).join(" · ") || "—"}</td>
          <td><button class="ghost sm" disabled={!n} onclick={() => csvFor(m)}>⬇ {$t("fCsv")}</button></td></tr>
      {/each}
    </tbody>
  </table></div>
{/if}
{:else}
<h1>{$t("nPayAccount")}</h1>
<div class="bar">
  <label>{$t("fMonth")}<select bind:value={month}>{#each months as m}<option value={m}>{monthLabel(m)}</option>{/each}</select></label>
  <button class="ghost" onclick={csv} disabled={!inMonth.length}>⬇ {$t("fCsv")}</button>
</div>
<p class="muted">{$t("fNote")}</p>
{#if !loaded}<p class="muted">…</p>
{:else if !inMonth.length}<div class="empty">{$t("fNone")}</div>
{:else}
  {#each byCur as [cur, s]}
    <section class="sum">
      <div class="big"><span>{$t("fNet")}</span><b>{money(s.total, cur)}</b>{#if s.waiting}<small>+ {money(s.waiting, cur)} {$t("fWaiting")}</small>{/if}</div>
      <dl>
        <div><dt>{$t("fOrders")}</dt><dd>{s.orders}</dd></div>
        <div><dt>{$t("fSales")}</dt><dd>{money(s.items, cur)}</dd></div>
        <div><dt>{$t("fDiscounts")}</dt><dd>−{money(s.disc, cur)}</dd></div>
        <div><dt>{$t("fShipping")}</dt><dd>{money(s.ship, cur)}</dd></div>
        <div><dt>{$t("fFees")}</dt><dd>{money(0, cur)}</dd></div>
      </dl>
    </section>
  {/each}
  <h2>{$t("fActivity")}</h2>
  <div class="scroll"><table>
    <thead><tr><th>{$t("fDate")}</th><th>{$t("title")}</th><th>{$t("payWith").replace("?", "")}</th><th>{$t("total")}</th><th></th></tr></thead>
    <tbody>
      {#each inMonth as r (r.order.key)}
        {@const p = parts(r.order.value)}
        <tr><td>{new Date(r.order.time).toLocaleDateString()}</td><td>{r.title}{#if r.order.value.discount_code}<div class="muted small">{r.order.value.discount_code} −{r.order.value.discount_percent}%</div>{/if}</td>
          <td>{isHotOrder(r.order.value) ? "HOT" : $t(methodKey(r.order.value.method) as any)}</td><td>{money(p.total, p.cur)}</td>
          <td class:ok={r.done}>{r.done ? "✓" : $t("fOpen")}</td></tr>
      {/each}
    </tbody>
  </table></div>
{/if}

{/if}

<style>
  .bar { display: flex; gap: 14px; align-items: end; flex-wrap: wrap; }
  .bar label { display: grid; gap: 4px; }
  .sum { border: 1px solid var(--line); border-radius: 16px; padding: 18px 22px; margin: 14px 0; display: grid; gap: 14px; max-width: 760px; }
  .big { display: grid; }
  .big b { font-size: 34px; }
  .big small { color: var(--soft); }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin: 0; }
  dt { color: var(--soft); font-size: 14px; }
  dd { margin: 0; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 9px 8px; border-bottom: 1px solid var(--line); }
  .scroll { overflow-x: auto; max-width: 900px; }
  .ok { color: var(--ok); font-weight: 700; }
</style>
