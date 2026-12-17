<script lang="ts">
  import type { Api, Item, Product, Review, Store } from "../lib/api";
  import { sameHash } from "../lib/api";
  import { checkPayment, connectWallet, injected, isAddress, isTxHash, payWithWallet } from "../lib/eth";
  import { t } from "../lib/i18n";
  import type { NetSettings } from "../lib/settings";
  import Cover from "./Cover.svelte";

  let { api, net, product, back, ordered }: {
    api: Api; net: NetSettings; product: Item<Product>; back: () => void; ordered: () => void;
  } = $props();

  let store: Item<Store> | null = $state(null);
  let reviews: Item<Review>[] = $state([]);
  let buying = $state(false);
  let wallet = $state("");
  let tx = $state("");
  let busy = $state(false);
  let msg = $state("");
  let copied = $state("");

  let mine = $derived(sameHash(product.author, api.me()));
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
      tx = await payWithWallet(net, wallet, store!.value.wallet_address, product.value.price_hot);
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function placeOrder() {
    msg = "";
    if (!isAddress(wallet) || !isTxHash(tx)) { msg = $t("errors"); return; }
    busy = true;
    try {
      // Use the latest revision so the price matches what the buyer sees.
      const latest = await api.latestProduct(product.hash);
      const revision = latest!.signed_action.hashed.hash;
      const check = await checkPayment(net, tx.trim(), wallet.trim(), store!.value.wallet_address, product.value.price_hot)
        .catch(() => ({ ok: false, pending: true, reason: "" }) as const);
      if (!check.ok && !check.pending) { msg = check.reason; busy = false; return; }
      await api.createOrder({
        product_hash: revision, seller: product.author, price_hot: product.value.price_hot,
        buyer_wallet: wallet.trim(), tx_hash: tx.trim(),
      });
      ordered();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
</script>

<button class="link" onclick={back}>← {$t("back")}</button>
<div class="wrap">
  <div class="im"><Cover src={product.value.cover_image} category={product.value.category} title={product.value.title} /></div>
  <div>
    <p class="muted">{$t(product.value.category as any)}</p>
    <h1>{product.value.title}</h1>
    {#if store}<p>{$t("by")} <b>{store.value.name}</b></p>{/if}
    <p class="big">{product.value.price_hot} HOT</p>
    {#if reviews.length}<p>{"★".repeat(Math.round(avg))}{"☆".repeat(5 - Math.round(avg))} <span class="muted">({reviews.length})</span></p>{/if}
    <p class="desc">{product.value.description}</p>

    {#if mine}
      <p class="note">{$t("yourProduct")}</p>
    {:else if !buying}
      <button class="btn" onclick={() => (buying = true)} disabled={!store}>{$t("buy")}</button>
    {:else if store}
      <div class="pay">
        <h2>{$t("payTitle")}</h2>
        <p>{$t("payStep1")}</p>
        <div class="row"><code>{product.value.price_hot} HOT</code></div>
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
        <button class="btn" onclick={placeOrder} disabled={busy || !isAddress(wallet) || !isTxHash(tx)}>{busy ? $t("saving") : $t("placeOrder")}</button>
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
  .wrap { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px; margin: 12px 0 32px; }
  @media (max-width: 760px) { .wrap { grid-template-columns: 1fr; } }
  .im { border-radius: 18px; overflow: hidden; background: var(--card); }
  .big { font-size: 28px; font-weight: 700; margin: 4px 0; }
  .desc { white-space: pre-wrap; }
  .pay { border: 1px solid var(--line); border-radius: 16px; padding: 18px; display: grid; gap: 10px; }
  .pay h2 { margin: 0; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  code { background: var(--card); padding: 8px 10px; border-radius: 8px; font-size: 15px; }
  .addr { overflow-wrap: anywhere; }
  .rev { border-bottom: 1px solid var(--line); padding: 12px 0; }
  .rev p { margin: 4px 0; }
  .note { background: var(--card); padding: 12px; border-radius: 10px; }
</style>
