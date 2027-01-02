<script lang="ts">
  import { saidPaid } from "../lib/paid";
  import { askedInApp, wantText, type OrderAsk, type Want } from "../lib/orderask";
  import type { Api, DeliveryInfo, Item, Offer, Order, OrderMarks, Product, Shipment, Store } from "../lib/api";
  import { b64, isHotOrder, item, isPhysical, methodKey, NO_MARKS, offerOf, orderFiat, REPORT_REASONS } from "../lib/api";
  import { orderTotal } from "../lib/eth";
  import { imageToDataUrl, saveBytes } from "../lib/files";
  import { detailsLine, orderDetails } from "../lib/orderdetails";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import PastHistory from "./PastHistory.svelte";
  import { focusOf } from "../lib/more";
  import { isFreeOrder } from "../lib/free";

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
    physical: boolean; parcels: Shipment[]; files: DeliveryInfo[]; marks: OrderMarks; address: string; wrote: string; reported: boolean; thanks: Offer | null; ask: OrderAsk | null; shop: string; paid: boolean;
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
    const msgs = await api.myMessages().catch(() => []);
    rows = await Promise.all(orders.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const product = rec ? item<Product>(rec).value : null;
      const delivered = await api.isDelivered(order.hash).catch(() => false);
      const reviewed = (await api.reviewsForOrder(order.hash).catch(() => [])).length > 0;
      const physical = isPhysical(product) || !!order.value.ship_to;
      const parcels = physical && delivered ? await api.parcels(order.hash).catch(() => []) : [];
      const files = !physical && delivered ? await api.deliveries(order.hash).catch(() => []) : [];
      const marks = await api.orderMarks(order.hash).catch(() => NO_MARKS);
      const address = physical ? (await api.readShipTo(order.hash).catch(() => null)) ?? "" : "";
      const wrote = detailsLine(await orderDetails(api, order));
      const reported = (await api.reportsForOrder(order.hash).catch(() => [])).length > 0;
      let thanks: Offer | null = null, shop = "";
      if (product) {
        const k = b64(product.store_hash);
        storeCache[k] ??= api.getStore(product.store_hash).catch(() => null);
        const st = (await storeCache[k])?.value;
        thanks = offerOf(st, "thanks"); shop = st?.name ?? "";
      }
      const paid = physical && !delivered && !marks.cancelled && await saidPaid(api, order.hash, order.value.seller);
      return { order, product, paid, delivered, reviewed, physical, parcels, files, marks, address, wrote, reported, thanks, ask: askedInApp(msgs, order), shop };
    }));
    loaded = true;
  }
  load();
  // Orders paid together are shown together, under the shop they were bought from.
  let find = $state("");
  let groups = $derived.by(() => {
    const w = find.trim().toLowerCase(), out: { k: string; rows: Row[] }[] = [];
    for (const r of rows) {
      if (w && !`${r.product?.title ?? ""} ${r.shop}`.toLowerCase().includes(w)) continue;
      const k = r.order.value.basket || r.order.key, g = out.find(g => g.k === k);
      if (g) g.rows.push(r); else out.push({ k, rows: [r] });
    }
    return out;
  });
  const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const timer = setInterval(load, 20000);
  $effect(() => () => clearInterval(timer));

  async function download(d: DeliveryInfo) {
    msg = "";
    try {
      const f = await api.openOne(d.hash);
      saveBytes(f.file_name, f.mime, f.data);
    } catch (e: any) { msg = e?.message ?? String(e); }
  }

  /** What the buyer can ask the shop for now: cancel before it is sent, return a parcel after. */
  const canAsk = (r: Row): Want | null => r.marks.cancelled || r.marks.refunded ? null : !r.delivered ? "cancel" : r.physical ? "return" : null;
  let why: Record<string, string> = $state({});
  let asking = $state("");
  async function sendAsk(r: Row, kind: Want) {
    msg = ""; asking = r.order.key;
    try {
      const head = fill($t(kind === "cancel" ? "owHeadCancel" : "owHeadReturn"), r.product?.title ?? "");
      await api.sendMessage(r.order.value.seller, wantText(kind, head, why[r.order.key] ?? ""), r.order.hash);
      await load();
    } catch (e: any) { msg = e?.message ?? String(e); }
    asking = "";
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

<div class="top"><h1>{$t("orders")}</h1>{#if rows.length}<input type="search" bind:value={find} placeholder={$t("brOrdFind")} aria-label={$t("brOrdFind")} />{/if}</div>
{#if msg}<p class="err">{msg}</p>{/if}
{#if !loaded}<p class="muted">…</p>
{:else if !rows.length}<div class="empty">{$t("noOrders")}</div>
{:else}
  {#if !groups.length}<div class="empty">{$t("noMatch")}</div>{/if}
  {#each groups as g (g.k)}
  <section class="grp">
  <div class="ghd"><b>{g.rows[0].shop ? fill($t("brFrom"), g.rows[0].shop) : ""}</b><span class="muted small">{fill($t("brOn"), day(g.rows[0].order.time))}</span></div>
  {#each g.rows as r (r.order.key)}
    <div class="order">
      <div class="thumb"><Cover focus={focusOf(r.product)} src={r.product?.cover_image} category={r.product?.category} title={r.product?.title} /></div>
      <div class="grow">
        <div class="trow"><b>{r.product?.title ?? "…"}</b>
          {#if r.product}<button class="ghost sm" onclick={() => buyAgain(r)}>{$t("buyAgain")}</button>{/if}</div>
        {#if r.thanks}<span class="offer">🎁 {fill($t("offerThanks"), r.thanks.percent)} <code>{r.thanks.code}</code></span>{/if}
        {#if r.wrote}<span class="muted small">✎ {r.wrote}</span>{/if}
        {#if againMsg === r.order.key}<span class="muted small">{$t("noLongerSold")}</span>{/if}
        <span>{#if isFreeOrder(r.order.value, r.product)}{$t("freeOrder")}{:else if !isHotOrder(r.order.value)}{orderFiat(r.order.value)} {r.order.value.currency} · {$t(methodKey(r.order.value.method) as any)}{#if r.order.value.sale_percent} · {$t("saleTag")} −{r.order.value.sale_percent}%{/if}{#if r.order.value.discount_percent || r.order.value.bundle_percent} · −{r.order.value.discount_percent || r.order.value.bundle_percent}%{/if}{#if r.order.value.discount_amount} · {r.order.value.discount_code} −{r.order.value.discount_amount}{/if}{#if r.order.value.ship_upgrade} · 🚀 {r.order.value.ship_upgrade}{/if}{#if r.order.value.gift_wrap} · 🎀 {$t("gwT")}{/if}{:else}{r.physical ? orderTotal(r.order.value.price_hot, r.order.value.quantity ?? 1, r.order.value.shipping_hot ?? "") : r.order.value.price_hot} HOT{/if}{#if r.physical} · × {r.order.value.quantity ?? 1}{/if}{#if r.order.value.choices?.length} · <b>{r.order.value.choices.join(" · ")}</b>{/if} · <span class="muted small">{new Date(r.order.time).toLocaleString()}</span></span>
        {#if r.physical && r.address}
          <details><summary class="small">{$t("shipTo")}</summary><pre class="small">{r.address}</pre></details>
        {/if}
        {#if r.marks.cancelled}<b class="err">✕ {$t("evCancelledBuyer")}</b>{/if}
        {#if r.marks.refunded}<span class="ok">↩ {fill($t("evRefunded"), `${(r.marks.refunded / 100).toFixed(2)} ${isHotOrder(r.order.value) ? "HOT" : r.order.value.currency}`)}</span>{/if}
        {#if r.delivered}
          {#if r.physical}
            <span class="ok">✓ {r.order.value.method === "cash" ? $t("handedOver") : $t("shipped")}</span>
            {#if r.order.value.method !== "cash"}{#each r.parcels as p}
              <div class="small">📦 {$t("trackingInfo")}: <b>{p.carrier}</b> {p.tracking}
                {#if p.note}<div class="muted">{p.note}</div>{/if}</div>
            {/each}{/if}
          {:else}
            <span class="ok">{$t("ready")}</span>
            <div class="dls">{#each r.files as f}<button class="btn" onclick={() => download(f)}>{$t("download")}{r.files.length > 1 || f.of > 1 ? `: ${f.file_name}` : ""}</button>{/each}</div>
            {#if r.files.length && r.files.length < r.files[0].of}<span class="muted small">{fill($t("filesComing"), r.files[0].of - r.files.length)}</span>{/if}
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
        {:else if !r.marks.cancelled}
          <span class="muted">{r.paid ? `✓ ${$t("paidOrders")} · ` : ""}{isFreeOrder(r.order.value, r.product) ? $t("freeWait") : r.order.value.method === "cash" ? $t("waitingPickup") : r.physical ? $t("waitingShip") : $t("waiting")}</span>
        {/if}
        {#if canAsk(r)}
          {@const kind = canAsk(r)!}
          {#if r.ask?.kind === kind}
            <span class="muted small">↩ {fill($t(kind === "cancel" ? "owAskedCancel" : "owAskedReturn"), new Date(r.ask.at / 1000).toLocaleDateString())}</span>
          {:else}
            <details><summary class="small">↩ {$t(kind === "cancel" ? "owCancel" : "owReturn")}</summary>
              <div class="rev">
                <span class="muted small">{$t(kind === "cancel" ? "owCancelP" : "owReturnP")}</span>
                <textarea rows="3" aria-label={$t("owWhy")} placeholder={$t("owWhy")} bind:value={why[r.order.key]} maxlength="1500"></textarea>
                <button class="ghost" disabled={asking === r.order.key} onclick={() => sendAsk(r, kind)}>{$t("owSend")}</button>
              </div>
            </details>
          {/if}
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
  </section>
  {/each}
{/if}
<PastHistory part="purchases" />

<style>
  .dls { display: flex; gap: 8px; flex-wrap: wrap; }
  .trow { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; }
  .sm { padding: 6px 12px; font-size: 14px; min-height: 0; }
  .pics { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .pic { position: relative; } .pic img { width: 64px; height: 64px; object-fit: cover; border-radius: 10px; display: block; } .pic button { position: absolute; top: -6px; right: -6px; background: #fff; border-radius: 50%; width: 22px; height: 22px; line-height: 1; } .addpic { cursor: pointer; padding: 8px 12px; border: 1px dashed var(--line); border-radius: 10px; }
  .top { display: flex; justify-content: space-between; align-items: center; gap: 12px 20px; flex-wrap: wrap; max-width: 1100px; margin-bottom: 16px; } .top h1 { margin: 0; } .top input { border-radius: 999px; padding: 8px 18px; width: min(340px, 100%); min-height: 44px; }
  .grp { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 18px; max-width: 1100px; }
  .ghd { display: flex; justify-content: space-between; gap: 4px 16px; flex-wrap: wrap; padding: 14px 20px; border-bottom: 1px solid var(--line); }
  .order { display: flex; gap: 20px; padding: 20px; } .order + .order { border-top: 1px solid var(--line); }
  .thumb { width: clamp(84px, 12vw, 110px); aspect-ratio: 1; flex: none; align-self: start; border-radius: 8px; overflow: hidden; display: grid; } .thumb :global(img), .thumb :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .grow { flex: 1; display: grid; gap: 4px; align-content: start; }
  .ok { color: var(--ok); font-weight: 600; }
  pre { margin: 4px 0; white-space: pre-wrap; font: inherit; }
  .rev { display: grid; gap: 8px; margin-top: 8px; max-width: 420px; }
  .stars button { border: 0; background: none; font-size: 26px; cursor: pointer; color: #bbb; min-width: 36px; min-height: 40px; }
  .stars button.on { color: #e8a200; }
  .offer { background: #fff1e8; color: #222; border-radius: 8px; padding: 4px 8px; font-size: 13px; justify-self: start; }
</style>
