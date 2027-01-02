<script lang="ts">
  // Favourite items and followed shops (kept on this computer).
  import type { Api, Item, Product, Store } from "../lib/api";
  import { b64 } from "../lib/api";
  import { favItems, followedShops, toggle } from "../lib/favs";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf } from "../lib/more";
  import BrowseCard from "./BrowseCard.svelte";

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
  let q = $state("");
  let seen = $derived(items.filter(p => { const w = q.trim().toLowerCase(); return !w || `${$titleOf(p.value)} ${p.value.title} ${(p.value.tags ?? []).join(" ")}`.toLowerCase().includes(w); }));
  const firstOf = (k: string) => products.filter(p => b64(p.value.store_hash) === k).slice(0, 4);
  const countIn = (k: string) => products.filter(p => b64(p.value.store_hash) === k).length;
</script>

<h1>{$t("favorites")}</h1>
<nav class="tabs" aria-label={$t("favorites")}>
  <button aria-pressed={tab === "items"} onclick={() => (tab = "items")}>{$t("favItemsTab")} ({items.length})</button>
  <button aria-pressed={tab === "shops"} onclick={() => (tab = "shops")}>{$t("favShopsTab")} ({shops.length})</button>
  {#if tab === "items" && items.length}<input type="search" bind:value={q} placeholder={$t("brFavFind")} aria-label={$t("brFavFind")} />{/if}
</nav>
{#if !loaded}<p class="muted">…</p>
{:else if tab === "items"}
  {#if !items.length}<div class="empty">{$t("noFavItems")}</div>
  {:else}
    <div class="grid">
      {#each seen as p (p.key)}
        <BrowseCard {p} store={stores.find(s => s.key === b64(p.value.store_hash))?.value} {open} />
      {/each}
    </div>
  {/if}
{:else}
  {#if !shops.length}<div class="empty">{$t("noFollowed")}</div>
  {:else}
    <div class="shops">
      {#each shops as s (s.key)}
        <div class="shop">
          <button class="pics" onclick={() => openShop(s.key)} tabindex="-1" aria-hidden="true">{#each [0, 1, 2, 3] as i}{@const p = firstOf(s.key)[i]}<span>{#if p}<Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} />{/if}</span>{/each}</button>
          <div class="sb">
            <button class="sl" onclick={() => openShop(s.key)}>
              <span class="logo">{#if s.value.logo?.startsWith("data:image/")}<img src={s.value.logo} alt="" />{:else}{s.value.name.charAt(0).toUpperCase()}{/if}</span>
              <span><b>{s.value.name}</b><small>{fill($t("nItems"), countIn(s.key))}</small></span>
            </button>
            <button class="ghost sm" onclick={() => toggle(followedShops, s.key)}>{$t("unfollow")}</button>
          </div>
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
  .tabs { flex-wrap: wrap; align-items: end; } .tabs input { margin: 0 0 8px auto; border-radius: 999px; padding: 8px 18px; width: min(320px, 100%); min-height: 42px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(280px, 46%), 1fr)); gap: 26px 18px; }
  .shops { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 20px; }
  .shop { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
  .pics { all: unset; cursor: pointer; display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; width: 100%; }
  .pics span { aspect-ratio: 3 / 4; background: var(--card); overflow: hidden; display: grid; } .pics :global(img), .pics :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .sb { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px; } .sm { padding: 6px 12px; font-size: 14px; }
  .sl { all: unset; cursor: pointer; display: flex; gap: 14px; align-items: center; }
  .sl small { display: block; color: var(--soft); font-size: 14px; }
  .logo { width: 46px; height: 46px; border-radius: 10px; overflow: hidden; background: var(--card); display: grid; place-items: center; font-weight: 700; font-size: 20px; flex: none; }
  .logo img { width: 100%; height: 100%; object-fit: cover; }
</style>
