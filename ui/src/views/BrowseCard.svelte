<script lang="ts">
  // One listing in a list (Discover, favourites): tall picture, name, shop, price, quick "add to cart".
  import type { Item, Product, Store } from "../lib/api";
  import { b64, boxesOf, fiatTotal, isPhysical, priceFor, priceRange, saleFor } from "../lib/api";
  import { addToCart } from "../lib/cart";
  import { showPrice } from "../lib/fx";
  import { t } from "../lib/i18n";
  import { itemSale } from "../lib/itemsale";
  import { focusOf, titleOf } from "../lib/more";
  import Cover from "./Cover.svelte";
  import Heart from "./Heart.svelte";

  let { p, store, open, similar }: { p: Item<Product>; store?: Store; open: (p: Item<Product>) => void; similar?: (p: Item<Product>) => void } = $props();
  let v = $derived(p.value);
  let sale = $derived(v.price_fiat ? saleFor(store, v) : 0);
  let price = $derived.by(() => {
    const cur = store?.currency, range = priceRange(v);
    const n = v.price_fiat ? fiatTotal(range?.[0] ?? priceFor(v), 1, "", 0, saleFor(store, v)) : "";
    if (!n || !cur) return `${v.price_hot} HOT`;
    return range ? `${$t("from")} ${$showPrice(n, cur)}` : $showPrice(n, cur);
  });
  let sold = $derived(isPhysical(v) && v.stock === 0);
  let added = $state(false);
  function quick() {
    // Something to choose or to write first is asked on the listing's own page.
    if (!v.price_fiat || Number(v.price_fiat) <= 0 || (v.options ?? []).some(o => o.values.length) || boxesOf(v).some(b => b.required)) return open(p);
    addToCart({ key: p.key, store: b64(v.store_hash), qty: 1, choices: [] });
    added = true; setTimeout(() => (added = false), 2000);
  }
</script>

<div class="cw"><Heart id={p.key} />
  <button class="card" onclick={() => open(p)}>
    <div class="im"><Cover focus={focusOf(v)} src={v.cover_image} category={v.category} title={v.title} /></div>
    <span class="title">{$titleOf(v)}</span>
    <span class="muted small one">{store?.name ?? ""}{#if !isPhysical(v)} · {$t("instant")}{/if}</span>
    <span class="price">{price}{#if sale || $itemSale(p.key, v)} <span class="sale">−{sale || $itemSale(p.key, v)}%</span>{/if}</span>
  </button>
  <div class="acts">
    {#if !sold}<button class="ghost sm" onclick={quick}>{added ? `✓ ${$t("brAdded")}` : `+ ${$t("addToCart")}`}</button>{/if}
    {#if similar}<button class="txt" onclick={() => similar(p)}>{$t("brSim")} →</button>{/if}
  </div>
</div>

<style>
  .cw { position: relative; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .card { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
  .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 8px; }
  .im { border-radius: 8px; overflow: hidden; background: var(--card); margin-bottom: 6px; aspect-ratio: 4 / 5; display: grid; }
  .im :global(img), .im :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .card:hover .title { text-decoration: underline; }
  .title, .one { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .price { font-weight: 700; font-size: 17px; }
  .sale { color: var(--oktx); font-size: 13px; }
  .acts { display: flex; flex-wrap: wrap; gap: 4px 14px; align-items: center; margin-top: auto; }
  .sm { padding: 6px 14px; font-size: 14px; min-height: 38px; }
  .txt { border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; padding: 8px 0; cursor: pointer; }
  .txt:hover { text-decoration: underline; }
</style>
