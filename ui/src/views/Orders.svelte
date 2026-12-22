<script lang="ts">
  import type { Api, Item, Offer, Order, Product, Shipment, Store } from "../lib/api";
  import { b64, fiatTotal, isHotOrder, item, isPhysical, methodKey, offerOf, REPORT_REASONS } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { imageToDataUrl, saveBytes } from "../lib/files";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";

  let { api, open = () => {} }: { api: Api; open?: (p: Item<Product>) => void } = $props();

  // "Buy again": open the product's current listing page.
  let againMsg = $state("");
  async function buyAgain(r: Row) {
    againMsg = "";
    try {
      const orig = await api.originalProduct(r.order.value.product_hash);
      const rec = await api.latestProduct(orig);
      if (!rec) throw new Error();
      open(item<Product>(rec, orig));
    } catch { againMsg = r.order.key; }
  }

  type Row = {
    order: Item<Order>; product: Product | null; delivered: boolean; reviewed: boolean;
    physical: boolean; shipment: Shipment | null; address: string; reported: boolean; thanks: Offer | null;
  };
  const storeCache: Record<string, Promise<Item<Store> | null>> = {};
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
      let thanks: Offer | null = null;
      if (product) {
        const k = b64(product.store_hash);
        storeCache[k] ??= api.getStore(product.store_hash).catch(() => null);
        thanks = offerOf((await storeCache[k])?.value, "thanks");
      }
      return { order, product, delivered, reviewed, physical, shipment, address, reported, thanks };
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

  let photos: Record<string, string[]> = $state({});
  async function addPhotos(r: Row, e: Event) {
    const files = [...((e.target as HTMLInputElement).files ?? [])];
    const now = photos[r.order.key] ?? [];
    for (const f of files.slice(0, 3 - now.length)) {
      try { now.push(await imageToDataUrl(f)); } catch (err: any) { msg = err?.message ?? String(err); }
    }
    photos[r.order.key] = [...now];
    (e.target as HTMLInputElement).value = "";
  }

  async function sendReview(r: Row) {
    msg = "";
    try {
      await api.createReview({
        product_hash: await api.originalProduct(r.order.value.product_hash),
        order_hash: r.order.hash,
        rating: rating[r.order.key] ?? 5,
        comment: comment[r.order.key] ?? "",
        photos: photos[r.order.key] ?? [],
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
        <div class="trow"><b>{r.product?.title ?? "…"}</b>
          {#if r.product}<button class="ghost sm" onclick={() => buyAgain(r)}>{$t("buyAgain")}</button>{/if}</div>
        {#if r.thanks}<span class="offer">🎁 {fill($t("offerThanks"), r.thanks.percent)} <code>{r.thanks.code}</code></span>{/if}
        {#if r.order.value.personalization || r.order.value.extra_personalization?.some(Boolean)}<span class="muted small">✎ {[r.order.value.personalization, ...(r.order.value.extra_personalization ?? [])].filter(Boolean).join(" · ")}</span>{/if}
        {#if againMsg === r.order.key}<span class="muted small">{$t("noLongerSold")}</span>{/if}
        <span>{#if !isHotOrder(r.order.value)}{fiatTotal(r.order.value.price_fiat ?? "", r.order.value.quantity || 1, r.order.value.shipping_fiat ?? "", r.order.value.discount_percent || r.order.value.bundle_percent || 0, r.order.value.sale_percent ?? 0)} {r.order.value.currency} · {$t(methodKey(r.order.value.method) as any)}{#if r.order.value.sale_percent} · {$t("saleTag")} −{r.order.value.sale_percent}%{/if}{#if r.order.value.discount_percent || r.order.value.bundle_percent} · −{r.order.value.discount_percent || r.order.value.bundle_percent}%{/if}{:else}{r.physical ? orderTotal(r.order.value.price_hot, r.order.value.quantity ?? 1, r.order.value.shipping_hot ?? "") : r.order.value.price_hot} HOT{/if}{#if r.physical} · × {r.order.value.quantity ?? 1}{/if}{#if r.order.value.choices?.length} · <b>{r.order.value.choices.join(" · ")}</b>{/if} · <span class="muted small">{new Date(r.order.time).toLocaleString()}</span></span>
        {#if r.physical && r.address}
          <details><summary class="small">{$t("shipTo")}</summary><pre class="small">{r.address}</pre></details>
        {/if}
        {#if r.delivered}
          {#if r.physical}
            <span class="ok">✓ {r.order.value.method === "cash" ? $t("handedOver") : $t("shipped")}</span>
            {#if r.shipment && r.order.value.method !== "cash"}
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
                <div class="pics">
                  {#each photos[r.order.key] ?? [] as ph, j}
                    <span class="pic"><img src={ph} alt="" /><button class="link" aria-label={$t("remove")} onclick={() => photos[r.order.key].splice(j, 1)}>×</button></span>
                  {/each}
                  {#if (photos[r.order.key]?.length ?? 0) < 3}
                    <label class="ghost addpic">+ {$t("addPhotos")}<input type="file" accept="image/*" multiple hidden onchange={e => addPhotos(r, e)} /></label>
                  {/if}
                </div>
                <button class="ghost" onclick={() => sendReview(r)}>{$t("send")}</button>
              </div>
            </details>
          {/if}
        {:else}
          <span class="muted">{r.order.value.method === "cash" ? $t("waitingPickup") : r.physical ? $t("waitingShip") : $t("waiting")}</span>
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
  .trow { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
  .sm { padding: 6px 12px; font-size: 14px; min-height: 0; }
  .pics { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .pic { position: relative; } .pic img { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; display: block; } .pic button { position: absolute; top: -6px; right: -6px; background: #fff; border-radius: 50%; width: 22px; height: 22px; line-height: 1; } .addpic { cursor: pointer; padding: 8px 12px; border: 1px dashed var(--line); border-radius: 10px; }
  .order { display: flex; gap: 16px; padding: 16px 0; border-bottom: 1px solid var(--line); }
  .thumb { width: 96px; flex: none; border-radius: 12px; overflow: hidden; }
  .grow { flex: 1; display: grid; gap: 4px; align-content: start; }
  .ok { color: var(--ok); font-weight: 600; }
  pre { margin: 4px 0; white-space: pre-wrap; font: inherit; }
  .rev { display: grid; gap: 8px; margin-top: 8px; max-width: 420px; }
  .stars button { border: 0; background: none; font-size: 26px; cursor: pointer; color: #bbb; min-width: 36px; min-height: 40px; }
  .stars button.on { color: #e8a200; }
  .offer { background: #fff1e8; color: #222; border-radius: 8px; padding: 4px 8px; font-size: 13px; justify-self: start; }
</style>
