<script lang="ts">
  import { showPrice } from "../lib/fx";
  // Favourite items and followed shops (kept on this computer).
  import type { Api, Item, Product, Store } from "../lib/api";
  import { b64 } from "../lib/api";
  import { favItems, followedShops, toggle } from "../lib/favs";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf } from "../lib/more";
  import Heart from "./Heart.svelte";

  let { api, open, openShop }: { api: Api; open: (p: Item<Product>) => void; openShop: (key: string) => void } = $props();
  let products: Item<Product>[] = $state([]);
  let stores: Item<Store>[] = $state([]);
  let loaded = $state(false);
  let tab = $state<"items" | "shops">("items");
  $effect(() => {
    Promise.all([api.allProducts(), api.allStores()]).then(([p, s]) => { products = p; stores = s; loaded = true; }).catch(() => (loaded = true));
  });
  let items = $derived($favItems.map(k => products.find(p => p.key === k)).filter((x): x is Item<Product> => !!x));
  let shops = $derived($followedShops.map(k => stores.find(s => s.key === k)).filter((x): x is Item<Store> => !!x));
  let storeName = $derived(Object.fromEntries(stores.map(s => [s.key, s.value.name])));
  const countIn = (k: string) => products.filter(p => b64(p.value.store_hash) === k).length;
  function price(p: Product) {
    const cur = stores.find(s => b64(s.hash) === b64(p.store_hash))?.value.currency;
    if (p.price_fiat && cur) { return $showPrice(p.price_fiat, cur); }
    return `${p.price_hot} HOT`;
  }
</script>

<h1>{$t("favorites")}</h1>
<nav class="tabs" aria-label={$t("favorites")}>
  <button aria-pressed={tab === "items"} onclick={() => (tab = "items")}>{$t("favItemsTab")} ({items.length})</button>
  <button aria-pressed={tab === "shops"} onclick={() => (tab = "shops")}>{$t("favShopsTab")} ({shops.length})</button>
</nav>
{#if !loaded}<p class="muted">…</p>
{:else if tab === "items"}
  {#if !items.length}<div class="empty">{$t("noFavItems")}</div>
  {:else}
    <div class="grid">
      {#each items as p (p.key)}
        <div class="cw"><Heart id={p.key} /><button class="card" onclick={() => open(p)}>
          <div class="im"><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
          <span class="title">{$titleOf(p.value)}</span>
          <span class="muted small">{storeName[b64(p.value.store_hash)] ?? ""}</span>
          <b>{price(p.value)}</b>
        </button></div>
      {/each}
    </div>
  {/if}
{:else}
  {#if !shops.length}<div class="empty">{$t("noFollowed")}</div>
  {:else}
    <div class="shops">
      {#each shops as s (s.key)}
        <div class="shop">
          <button class="sl" onclick={() => openShop(s.key)}>
            <span class="logo">{#if s.value.logo?.startsWith("data:image/")}<img src={s.value.logo} alt="" />{:else}{s.value.name.charAt(0).toUpperCase()}{/if}</span>
            <span><b>{s.value.name}</b><small>{s.value.tagline || s.value.location || ""}</small><small>{fill($t("nItems"), countIn(s.key))}</small></span>
          </button>
          <button class="ghost" onclick={() => toggle(followedShops, s.key)}>{$t("unfollow")}</button>
        </div>
      {/each}
    </div>
  {/if}
{/if}

<style>
  h1 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-weight: 400; font-size: 34px; margin: 0 0 12px; }
  .tabs { display: flex; gap: 28px; border-bottom: 1px solid var(--line); margin-bottom: 22px; }
  .tabs button { background: none; border: 0; padding: 12px 0; font-size: 16px; font-weight: 600; color: var(--soft); cursor: pointer; border-bottom: 3px solid transparent; margin-bottom: -1px; }
  .tabs button[aria-pressed="true"] { color: var(--ink); border-color: var(--ink); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 24px 16px; }
  .cw { position: relative; display: grid; }
  .card { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
  .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 12px; }
  .im { border-radius: 12px; overflow: hidden; background: var(--card); aspect-ratio: 1 / 1; display: grid; margin-bottom: 6px; }
  .im :global(img), .im :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .shops { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
  .shop { display: flex; align-items: center; justify-content: space-between; gap: 12px; border: 1px solid var(--line); border-radius: 14px; padding: 14px; }
  .sl { all: unset; cursor: pointer; display: flex; gap: 14px; align-items: center; }
  .sl small { display: block; color: var(--soft); font-size: 14px; }
  .logo { width: 64px; height: 64px; border-radius: 10px; overflow: hidden; background: var(--card); display: grid; place-items: center; font-weight: 700; font-size: 24px; flex: none; }
  .logo img { width: 100%; height: 100%; object-fit: cover; }
</style>
