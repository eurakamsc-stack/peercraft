<script lang="ts">
  // Sales and discounts overview: how codes and the shop sale did (from the seller's own orders),
  // then the kinds of offers, each with "Set up". Offers that need the next big update say so.
  import type { Api, Item, Order, Store } from "../lib/api";
  import { orderFiat, saleNow, sameHash } from "../lib/api";
  import { fill, t } from "../lib/i18n";

  let { api }: { api: Api } = $props();
  let store = $state<Item<Store> | null>(null);
  let orders: Item<Order>[] = $state([]);
  let loaded = $state(false);
  let days = $state(30);

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) store = (await api.getStore(store.hash)) ?? store;
    orders = await api.mySales().catch(() => []);
    loaded = true;
  }
  load();

  type Row = { name: string; kind: string; percent: number; uses: number; revenue: number; cur: string };
  let rows = $derived.by(() => {
    const from = Date.now() - days * 864e5;
    const inP = orders.filter(o => o.time >= from);
    const out: Row[] = [];
    const cur = store?.value.currency ?? "";
    for (const d of store?.value.discounts ?? []) {
      const used = inP.filter(o => (o.value.discount_code ?? "").toUpperCase() === d.code.toUpperCase());
      out.push({ name: d.code, kind: $t("pCode"), percent: d.percent, uses: used.length, revenue: used.reduce((a, o) => a + Number(orderFiat(o.value) || 0), 0), cur });
    }
    const sold = inP.filter(o => (o.value.sale_percent ?? 0) > 0);
    if (saleNow(store?.value ?? null) || sold.length) {
      out.push({ name: $t("pShopSale"), kind: $t("pSale"), percent: saleNow(store?.value ?? null) || sold[0]?.value.sale_percent || 0, uses: sold.length, revenue: sold.reduce((a, o) => a + Number(orderFiat(o.value) || 0), 0), cur });
    }
    return out;
  });
  const money = (v: number, cur: string) => { try { return v.toLocaleString(undefined, { style: "currency", currency: cur || "USD" }); } catch { return `${v.toFixed(2)} ${cur}`; } };
  const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
</script>

<h1>{$t("nSalesDisc")}</h1>
{#if !loaded}<p class="muted">…</p>
{:else if store}
  <section>
    <div class="hd"><h2>{$t("pTop")}</h2>
      <select bind:value={days} aria-label={$t("period")}><option value={7}>{$t("d7")}</option><option value={30}>{$t("d30")}</option><option value={365}>{$t("d365")}</option></select></div>
    {#if !rows.length}<div class="empty">{$t("pNoneYet")}</div>
    {:else}
      <div class="scroll"><table>
        <thead><tr><th>{$t("pOffer")}</th><th>{$t("pDiscount")}</th><th>{$t("pPurchases")}</th><th>{$t("statRevenue")}</th></tr></thead>
        <tbody>{#each rows as r}<tr><td><b>{r.kind}:</b> <code>{r.name}</code></td><td>{r.percent}%</td><td>{r.uses}</td><td>{money(r.revenue, r.cur)}</td></tr>{/each}</tbody>
      </table></div>
    {/if}
  </section>

  <section>
    <h2>{$t("pSendTitle")}</h2>
    <p class="muted">{$t("pSendP")}</p>
    <div class="cards">
      <div class="card"><b>{$t("pCodeT")}</b><p>{$t("pCodeP")}</p>
        <span class="state">{fill($t("pActiveN"), (store.value.discounts ?? []).length)}</span>
        <button class="btn sm" onclick={() => goTo("pc-codes")}>{$t("pSetup")}</button></div>
      <div class="card soon"><b>{$t("pThanksT")}</b><p>{$t("pThanksP")}</p><span class="tag">{$t("pSoon")}</span></div>
      <div class="card soon"><b>{$t("pCartT")}</b><p>{$t("pCartP")}</p><span class="tag">{$t("pSoon")}</span></div>
      <div class="card soon"><b>{$t("pFavT")}</b><p>{$t("pFavP")}</p><span class="tag">{$t("pSoon")}</span></div>
    </div>
  </section>

  <section>
    <h2>{$t("pTrafficTitle")}</h2>
    <p class="muted">{$t("pTrafficP")}</p>
    <div class="cards">
      <div class="card"><b>{$t("pSaleT")}</b><p>{$t("pSaleP")}</p>
        <span class="state">{saleNow(store.value) ? `${saleNow(store.value)}% · ${$t("pRunning")}` : $t("notRunning")}</span>
        <button class="btn sm" onclick={() => goTo("pc-sale")}>{$t("pSetup")}</button></div>
    </div>
  </section>

  <section>
    <h2>{$t("pOrderTitle")}</h2>
    <p class="muted">{$t("pOrderP")}</p>
    <div class="cards">
      <div class="card soon"><b>{$t("pMinT")}</b><p>{$t("pMinP")}</p><span class="tag">{$t("pSoon")}</span></div>
      <div class="card soon"><b>{$t("pBundleT")}</b><p>{$t("pBundleP")}</p><span class="tag">{$t("pSoon")}</span></div>
    </div>
  </section>
  <hr />
{/if}

<style>
  section { margin: 28px 0; max-width: 1000px; }
  .hd { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .hd select { width: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); }
  .scroll { overflow-x: auto; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 14px; margin-top: 12px; }
  .card { border: 1px solid var(--line); border-radius: 12px; padding: 16px 18px; display: grid; gap: 8px; align-content: start; }
  .card p { margin: 0; color: var(--soft); }
  .card .btn { justify-self: start; }
  .state { font-weight: 600; font-size: 14px; }
  .soon { background: var(--card); }
  .tag { justify-self: start; font-size: 12px; font-weight: 700; border-radius: 999px; padding: 3px 10px; border: 1px solid var(--line); color: var(--soft); }
  .empty { border: 1px dashed var(--line); border-radius: 12px; padding: 18px; color: var(--soft); margin-top: 10px; }
  hr { border: 0; border-top: 1px solid var(--line); margin: 8px 0 24px; }
</style>
