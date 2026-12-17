<script lang="ts">
  import type { Api, Item, Method, Product, Review, Store } from "../lib/api";
  import { fiatTotal, isPhysical, methodsFor, sameHash } from "../lib/api";
  import { checkPayment, connectWallet, injected, isAddress, isTxHash, orderTotal, payWithWallet } from "../lib/eth";
  import { fill, t } from "../lib/i18n";
  import type { NetSettings } from "../lib/settings";
  import Cover from "./Cover.svelte";

  let { api, net, product, back, ordered, openShop = () => {} }: {
    api: Api; net: NetSettings; product: Item<Product>; back: () => void; ordered: () => void; openShop?: (key: string) => void;
  } = $props();

  let store = $state<Item<Store> | null>(null);
  let reviews: Item<Review>[] = $state([]);
  let buying = $state(false);
  let wallet = $state("");
  let tx = $state("");
  let busy = $state(false);
  let msg = $state("");
  let copied = $state("");

  let photos = $derived([product.value.cover_image, ...(product.value.images ?? [])].filter(x => x?.startsWith("data:image/")));
  let shown = $state(0);
  let options = $derived(product.value.options ?? []);
  let choices: string[] = $state([]);
  let choicesOk = $derived(options.every((o, i) => o.values.includes(choices[i] ?? "")));
  let asking = $state(false);
  let question = $state("");
  let sent = $state(false);
  async function ask() {
    msg = "";
    try { await api.sendMessage(product.author, question.trim(), product.hash); sent = true; question = ""; asking = false; }
    catch (e: any) { msg = e?.message ?? String(e); }
  }
  let mine = $derived(sameHash(product.author, api.me()));
  let physical = $derived(isPhysical(product.value));
  let qty = $state(1);
  let address = $state("");
  let stockLeft = $derived(product.value.stock ?? null);
  let soldOut = $derived(physical && stockLeft !== null && stockLeft <= 0);
  let maxQty = $derived(Math.min(99, stockLeft ?? 99));
  let shippingHot = $derived(physical ? product.value.shipping_hot || "0" : "");
  let total = $derived(orderTotal(product.value.price_hot, physical ? qty : 1, shippingHot));
  let methods = $derived(methodsFor(store?.value, product.value));
  let method = $state<Method | "">("");
  $effect(() => { if (!method || !methods.includes(method as Method)) method = methods[0] ?? ""; });
  let shippingFiat = $derived(physical ? product.value.shipping_fiat || "0" : "");
  let fiat = $derived(product.value.price_fiat ? fiatTotal(product.value.price_fiat, physical ? qty : 1, shippingFiat) : "");
  let cur = $derived(store?.value.currency ?? "");
  let payNote = $state("");
  let shipOk = $derived(!physical || (address.trim().length > 5 && qty >= 1 && qty <= maxQty));
  let canOrder = $derived(shipOk && choicesOk && (method === "hot" ? isAddress(wallet) && isTxHash(tx) : method !== ""));
  let paypalUrl = $derived(store?.value.paypal_me ? `https://paypal.me/${store.value.paypal_me}/${fiat}${cur}` : "");
  let avg = $derived(reviews.length ? reviews.reduce((s, r) => s + r.value.rating, 0) / reviews.length : 0);

  $effect(() => {
    api.getStore(product.value.store_hash).then(s => (store = s));
    api.reviewsForProduct(product.hash).then(r => (reviews = r));
  });

  async function copy(text: string, which: string) {
    try { await navigator.clipboard.writeText(text); copied = which; setTimeout(() => (copied = ""), 1500); } catch {}
  }

  async function payInBrowser() {
    msg = ""; busy = true;
    try {
      wallet = await connectWallet();
      tx = await payWithWallet(net, wallet, store!.value.wallet_address, total);
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function placeOrder() {
    msg = "";
    if (!canOrder) { msg = $t("errors"); return; }
    busy = true;
    try {
      // Use the latest revision so the price matches what the buyer sees.
      const latest = await api.latestProduct(product.hash);
      const revision = latest!.signed_action.hashed.hash;
      if (method !== "hot") {
        const o = {
          product_hash: revision, seller: product.author, price_hot: "", buyer_wallet: "", tx_hash: "",
          method, price_fiat: product.value.price_fiat ?? "", currency: cur, pay_note: payNote.trim().slice(0, 300),
          shipping_fiat: physical ? product.value.shipping_fiat ?? "" : "", choices: options.map((_, i) => choices[i]),
        };
        if (physical) await api.placeOrder({ ...o, quantity: qty }, address.trim());
        else await api.createOrder(o);
        ordered(); busy = false; return;
      }
      const check = await checkPayment(net, tx.trim(), wallet.trim(), store!.value.wallet_address, total)
        .catch(() => ({ ok: false, pending: true, reason: "" }) as const);
      if (!check.ok && !check.pending) { msg = check.reason; busy = false; return; }
      const order = {
        product_hash: revision, seller: product.author, price_hot: product.value.price_hot,
        buyer_wallet: wallet.trim(), tx_hash: tx.trim(), choices: options.map((_, i) => choices[i]),
      };
      if (physical) await api.placeOrder({ ...order, quantity: qty, shipping_hot: product.value.shipping_hot ?? "" }, address.trim());
      else await api.createOrder(order);
      ordered();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
</script>

<button class="link" onclick={back}>← {$t("back")}</button>
<div class="wrap">
  <div class="gal">
    <div class="im"><Cover src={photos[shown] ?? product.value.cover_image} category={product.value.category} title={product.value.title} /></div>
    {#if photos.length > 1}
      <div class="thumbs">
        {#each photos as ph, i}
          <button class:on={shown === i} onclick={() => (shown = i)} aria-label={`${i + 1} / ${photos.length}`}><img src={ph} alt="" /></button>
        {/each}
      </div>
    {/if}
  </div>
  <div>
    <p class="muted">{$t(product.value.category as any)}</p>
    <h1>{product.value.title}</h1>
    {#if store}<p>{$t("by")} <button class="slink" onclick={() => openShop(store!.key)}>{store.value.name}</button></p>{/if}
    <p class="big">{#if product.value.price_fiat}{product.value.price_fiat} {cur}{/if}{#if product.value.price_fiat && product.value.price_hot}<span class="or"> · </span>{/if}{#if product.value.price_hot}{product.value.price_hot} HOT{/if}</p>
    {#if physical}
      <p class="ship">
        {#if product.value.price_fiat}{shippingFiat === "0" ? $t("freeShipping") : `+ ${shippingFiat} ${cur}`}{:else}{shippingHot === "0" ? $t("freeShipping") : fill($t("plusShipping"), shippingHot)}{/if}
        · {product.value.ships_to?.length ? fill($t("shipsOnly"), product.value.ships_to.join(", ")) : $t("worldwide")}
        {#if product.value.processing_days}· {fill($t("readyIn"), product.value.processing_days)}{/if}
        {#if stockLeft !== null}· <b class:err={soldOut}>{soldOut ? $t("soldOut") : fill($t("left"), stockLeft)}</b>{/if}
      </p>
    {:else}<p class="ship">{$t("instant")}</p>{/if}
    {#if reviews.length}<p>{"★".repeat(Math.round(avg))}{"☆".repeat(5 - Math.round(avg))} <span class="muted">({reviews.length})</span></p>{/if}
    <p class="desc">{product.value.description}</p>

    {#if options.length && !mine}
      <div class="optsel">
        {#each options as o, i}
          <label>{o.name}<select bind:value={choices[i]}><option value={undefined}>{$t("choose")}</option>{#each o.values as v}<option value={v}>{v}</option>{/each}</select></label>
        {/each}
      </div>
    {/if}
    {#if mine}
      <p class="note">{$t("yourProduct")}</p>
    {:else if !buying}
      <div class="row">
        <button class="btn" onclick={() => (buying = true)} disabled={!store || soldOut || !methods.length || !choicesOk}>{soldOut ? $t("soldOut") : $t("buy")}</button>
        <button class="ghost" onclick={() => (asking = !asking)}>{$t("askSeller")}</button>
      </div>
      {#if options.length && !choicesOk}<p class="muted small">{$t("pickOptions")}</p>{/if}
      {#if asking}
        <div class="askbox">
          <textarea rows="3" bind:value={question} maxlength="2000" placeholder={$t("askPh")}></textarea>
          <button class="btn" onclick={ask} disabled={!question.trim()}>{$t("send")}</button>
        </div>
      {/if}
      {#if sent}<p class="ok">{$t("msgSent")}</p>{/if}
      {#if msg}<p class="err">{msg}</p>{/if}
    {:else if store}
      <div class="pay">
        <h2>{$t("payTitle")}</h2>
        {#if physical}
          <label>{$t("quantity")}<input type="number" min="1" max={maxQty} bind:value={qty} /></label>
          <label>{$t("address")}<textarea rows="4" bind:value={address} maxlength="1500"></textarea></label>
          <p class="muted small">🔒 {$t("addressNote")}</p>
        {/if}
        {#if methods.length > 1}
          <div class="methods" role="radiogroup" aria-label={$t("payWith")}>
            {#each methods as m}
              <button role="radio" aria-checked={method === m} class:on={method === m} onclick={() => (method = m)}>
                {m === "card" ? $t("mCard") : m === "paypal" ? $t("mPaypal") : $t("mHot")}</button>
            {/each}
          </div>
        {/if}
        {#if method === "hot"}
        <p>{$t("payStep1")}</p>
          <p class="small warn">⚠ {$t("protHot")}</p>
          <div class="row"><code>{total} HOT</code>{#if physical}<span class="muted small">{$t("total")}: {qty} × {product.value.price_hot} + {shippingHot}</span>{/if}</div>
          <div class="row"><code class="addr">{store.value.wallet_address}</code>
            <button class="ghost" onclick={() => copy(store!.value.wallet_address, "a")}>{copied === "a" ? $t("copied") : $t("copy")}</button></div>
          <p class="muted small">{net.label}</p>
          {#if injected()}
            <button class="btn" onclick={payInBrowser} disabled={busy}>{$t("payWallet")}</button>
          {:else}
            <p class="muted small">{$t("walletMissing")}</p>
          {/if}
          <p>{$t("payStep2")}</p>
          <label>{$t("yourWallet")}<input bind:value={wallet} placeholder="0x…" spellcheck="false" /></label>
          <label>{$t("txId")}<input bind:value={tx} placeholder="0x…" spellcheck="false" /></label>
        {:else}
          <div class="row"><span>{$t("amountDue")}:</span><code>{fiat} {cur}</code>
            {#if physical}<span class="muted small">{qty} × {product.value.price_fiat} + {shippingFiat}</span>{/if}</div>
          <p>{method === "card" ? $t("cardStep") : $t("paypalStep")}</p>
          <p class="small warn">🛡 {method === "card" ? $t("protCard") : $t("protPaypal")}</p>
          <a class="btn" href={method === "card" ? store.value.card_link : paypalUrl} target="_blank" rel="noreferrer">{method === "card" ? $t("openCard") : $t("openPaypal")} ↗</a>
          <label>{$t("payNote")}<input bind:value={payNote} maxlength="300" /></label>
          <p class="muted small">{$t("fiatWait")}</p>
        {/if}
        <button class="btn" onclick={placeOrder} disabled={busy || !canOrder}>{busy ? $t("saving") : method === "hot" ? $t("placeOrder") : $t("iPaid")}</button>
        {#if msg}<p class="err">{msg}</p>{/if}
      </div>
    {/if}
  </div>
</div>

<section>
  <h2>{$t("reviews")}</h2>
  {#if !reviews.length}<p class="muted">{$t("noReviews")}</p>{/if}
  {#each reviews as r (r.key)}
    <div class="rev"><b>{"★".repeat(r.value.rating)}{"☆".repeat(5 - r.value.rating)}</b><p>{r.value.comment}</p>
      <span class="muted small">{new Date(r.time).toLocaleDateString()}</span></div>
  {/each}
</section>

<style>
  .warn { background: var(--card); border-radius: 10px; padding: 8px 10px; }
  .slink { all: unset; cursor: pointer; font-weight: 700; text-decoration: underline; }
  .wrap { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px; margin: 12px 0 32px; }
  @media (max-width: 760px) { .wrap { grid-template-columns: 1fr; } }
  .gal { display: grid; gap: 10px; align-content: start; }
  .thumbs { display: flex; gap: 8px; flex-wrap: wrap; }
  .thumbs button { all: unset; cursor: pointer; border-radius: 10px; overflow: hidden; outline: 2px solid transparent; outline-offset: 2px; }
  .thumbs button.on { outline-color: var(--ink); }
  .thumbs button:focus-visible { outline-color: var(--blue); }
  .thumbs img { width: 64px; height: 64px; object-fit: cover; display: block; }
  .optsel { display: grid; gap: 10px; margin: 0 0 14px; max-width: 360px; }
  .askbox { display: grid; gap: 8px; margin-top: 10px; max-width: 480px; }
  .ok { color: #2f7d5b; font-weight: 600; }
  .im { border-radius: 18px; overflow: hidden; background: var(--card); }
  .big { font-size: 28px; font-weight: 700; margin: 4px 0; }
  .desc { white-space: pre-wrap; }
  .ship { color: var(--muted, #666); margin: 0 0 8px; }
  textarea, input[type=number] { width: 100%; }
  .pay { border: 1px solid var(--line); border-radius: 16px; padding: 18px; display: grid; gap: 10px; }
  .pay h2 { margin: 0; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  code { background: var(--card); padding: 8px 10px; border-radius: 8px; font-size: 15px; }
  .addr { overflow-wrap: anywhere; }
  .rev { border-bottom: 1px solid var(--line); padding: 12px 0; }
  .rev p { margin: 4px 0; }
  .methods { display: flex; gap: 8px; flex-wrap: wrap; }
  .methods button { border: 1.5px solid var(--line); background: var(--bg); border-radius: 999px; padding: 10px 18px; font-weight: 600; cursor: pointer; min-height: 44px; }
  .methods button.on { border-color: var(--ink); background: var(--ink); color: var(--bg); }
  .or { color: var(--soft); font-weight: 500; }
  a.btn { text-decoration: none; justify-self: start; }
  .note { background: var(--card); padding: 12px; border-radius: 10px; }
</style>
