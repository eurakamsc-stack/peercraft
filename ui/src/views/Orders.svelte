<script lang="ts">
  import type { Api, Item, Order, Product, Shipment } from "../lib/api";
  import { fiatTotal, isHotOrder, item, isPhysical, REPORT_REASONS } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { saveBytes } from "../lib/files";
  import { t } from "../lib/i18n";
  import Cover from "./Cover.svelte";

  let { api }: { api: Api } = $props();

  type Row = {
    order: Item<Order>; product: Product | null; delivered: boolean; reviewed: boolean;
    physical: boolean; shipment: Shipment | null; address: string; reported: boolean;
  };
  let reason: Record<string, string> = $state({});
  let repText: Record<string, string> = $state({});
  let rows: Row[] = $state([]);
  let loaded = $state(false);
  let rating: Record<string, number> = $state({});
  let comment: Record<string, string> = $state({});
  let msg = $state("");

  async function load() {
    const orders = (await api.myOrders()).sort((a, b) => b.time - a.time);
    rows = await Promise.all(orders.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const product = rec ? item<Product>(rec).value : null;
      const delivered = await api.isDelivered(order.hash).catch(() => false);
      const reviewed = (await api.reviewsForOrder(order.hash).catch(() => [])).length > 0;
      const physical = isPhysical(product) || !!order.value.ship_to;
      const shipment = physical && delivered ? await api.shipment(order.hash).catch(() => null) : null;
      const address = physical ? (await api.readShipTo(order.hash).catch(() => null)) ?? "" : "";
      const reported = (await api.reportsForOrder(order.hash).catch(() => [])).length > 0;
      return { order, product, delivered, reviewed, physical, shipment, address, reported };
    }));
    loaded = true;
  }
  load();
  const timer = setInterval(load, 20000);
  $effect(() => () => clearInterval(timer));

  async function download(r: Row) {
    msg = "";
    try {
      const f = await api.openDelivery(r.order.hash);
      if (f) saveBytes(f.file_name, f.mime, f.data);
    } catch (e: any) { msg = e?.message ?? String(e); }
  }

  async function sendReport(r: Row) {
    msg = "";
    const text = (repText[r.order.key] ?? "").trim();
    if (!text) { msg = $t("repMsg"); return; }
    try {
      await api.reportProblem(r.order.hash, reason[r.order.key] ?? "not_received", text);
      await load();
    } catch (e: any) { msg = e?.message ?? String(e); }
  }

  async function sendReview(r: Row) {
    msg = "";
    try {
      await api.createReview({
        product_hash: await api.originalProduct(r.order.value.product_hash),
        order_hash: r.order.hash,
        rating: rating[r.order.key] ?? 5,
        comment: comment[r.order.key] ?? "",
      });
      await load();
    } catch (e: any) { msg = e?.message ?? String(e); }
  }
</script>

<h1>{$t("orders")}</h1>
{#if msg}<p class="err">{msg}</p>{/if}
{#if !loaded}<p class="muted">…</p>
{:else if !rows.length}<div class="empty">{$t("noOrders")}</div>
{:else}
  {#each rows as r (r.order.key)}
    <div class="order">
      <div class="thumb"><Cover src={r.product?.cover_image} category={r.product?.category} title={r.product?.title} /></div>
      <div class="grow">
        <b>{r.product?.title ?? "…"}</b>
        <span>{#if !isHotOrder(r.order.value)}{fiatTotal(r.order.value.price_fiat ?? "", r.order.value.quantity || 1, r.order.value.shipping_fiat ?? "")} {r.order.value.currency} · {r.order.value.method === "card" ? $t("mCard") : $t("mPaypal")}{:else}{r.physical ? orderTotal(r.order.value.price_hot, r.order.value.quantity ?? 1, r.order.value.shipping_hot ?? "") : r.order.value.price_hot} HOT{/if}{#if r.physical} · × {r.order.value.quantity ?? 1}{/if}{#if r.order.value.choices?.length} · <b>{r.order.value.choices.join(" · ")}</b>{/if} · <span class="muted small">{new Date(r.order.time).toLocaleString()}</span></span>
        {#if r.physical && r.address}
          <details><summary class="small">{$t("shipTo")}</summary><pre class="small">{r.address}</pre></details>
        {/if}
        {#if r.delivered}
          {#if r.physical}
            <span class="ok">✓ {$t("shipped")}</span>
            {#if r.shipment}
              <div class="small">{$t("trackingInfo")}: <b>{r.shipment.carrier}</b> {r.shipment.tracking}
                {#if r.shipment.note}<div class="muted">{r.shipment.note}</div>{/if}</div>
            {/if}
          {:else}
            <span class="ok">{$t("ready")}</span>
            <div><button class="btn" onclick={() => download(r)}>{$t("download")}</button></div>
          {/if}
          {#if r.reviewed}
            <span class="muted small">{$t("thanks")}</span>
          {:else}
            <details><summary>{$t("review")}</summary>
              <div class="rev">
                <div class="stars" role="radiogroup" aria-label="Rating">
                  {#each [1, 2, 3, 4, 5] as n}
                    <button role="radio" aria-checked={(rating[r.order.key] ?? 5) === n} aria-label={String(n)}
                      class:on={(rating[r.order.key] ?? 5) >= n} onclick={() => (rating[r.order.key] = n)}>★</button>
                  {/each}
                </div>
                <textarea rows="2" bind:value={comment[r.order.key]} maxlength="2000"></textarea>
                <button class="ghost" onclick={() => sendReview(r)}>{$t("send")}</button>
              </div>
            </details>
          {/if}
        {:else}
          <span class="muted">{r.physical ? $t("waitingShip") : $t("waiting")}</span>
        {/if}
        {#if r.reported}
          <span class="muted small">⚑ {$t("repDone")}</span>
        {:else}
          <details><summary class="small">⚑ {$t("rep")}</summary>
            <div class="rev">
              <select bind:value={reason[r.order.key]}>
                {#each REPORT_REASONS as k}<option value={k}>{$t(("r_" + k) as any)}</option>{/each}
              </select>
              <textarea rows="3" placeholder={$t("repMsg")} bind:value={repText[r.order.key]} maxlength="2000"></textarea>
              <button class="ghost" onclick={() => sendReport(r)}>{$t("repSend")}</button>
            </div>
          </details>
        {/if}
      </div>
    </div>
  {/each}
{/if}

<style>
  .order { display: flex; gap: 16px; padding: 16px 0; border-bottom: 1px solid var(--line); }
  .thumb { width: 96px; flex: none; border-radius: 12px; overflow: hidden; }
  .grow { flex: 1; display: grid; gap: 4px; align-content: start; }
  .ok { color: #2f7d5b; font-weight: 600; }
  pre { margin: 4px 0; white-space: pre-wrap; font: inherit; }
  .rev { display: grid; gap: 8px; margin-top: 8px; max-width: 420px; }
  .stars button { border: 0; background: none; font-size: 26px; cursor: pointer; color: #bbb; min-width: 36px; min-height: 40px; }
  .stars button.on { color: #e8a200; }
</style>
