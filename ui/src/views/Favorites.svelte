<script lang="ts">
  // Favourite items and followed shops (kept on this computer).
  import type { Api, Item, Product, Store } from "../lib/api";
  import { b64, fiatTotal, priceFor, priceRange, saleFor } from "../lib/api";
  import { dropList, favItems, favListOf, favLists, favPrices, followedShops, toggle } from "../lib/favs";
  import { showPrice } from "../lib/fx";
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
  const storeOf = (p: Item<Product>) => stores.find(s => s.key === b64(p.value.store_hash))?.value;
  const DROP = "\u0000drop";
  let list = $state(""), naming = $state(false), newName = $state("");
  const now = (p: Item<Product>) => { const s = storeOf(p); return p.value.price_fiat && s ? Number(fiatTotal(priceRange(p.value)?.[0] ?? priceFor(p.value), 1, "", 0, saleFor(s, p.value))) || 0 : 0; };
  // Items without a known price get today's: the one to compare with. Items no longer a favourite are forgotten.
  $effect(() => {
    if (!loaded) return;
    const old = $favPrices, next: typeof old = {};
    for (const k of $favItems) { const p = items.find(x => x.key === k), n = p && now(p); if (old[k]) next[k] = old[k]; else if (p && n) next[k] = [n, storeOf(p)!.currency ?? ""]; }
    if (JSON.stringify(next) !== JSON.stringify(old)) favPrices.set(next);
  });
  /** The price it had, when it is lower now. */
  const was = (p: Item<Product>) => { const x = $favPrices[p.key], n = now(p); return x && x[1] === (storeOf(p)?.currency ?? "") && n > 0 && n < x[0] - 0.004 ? x[0] : 0; };
  let dropped = $derived(items.filter(was));
  function addList() { const n = newName.trim().slice(0, 40); if (n && !$favLists.includes(n)) favLists.update(l => [...l, n].slice(0, 30)); newName = ""; naming = false; }
  const putIn = (k: string, n: string) => favListOf.update(m => { const o = { ...m }; if (n) o[k] = n; else delete o[k]; return o; });
  let seen = $derived(items.filter(p => !list || (list === DROP ? was(p) > 0 : $favListOf[p.key] === list)).filter(p => { const w = q.trim().toLowerCase(); return !w || `${$titleOf(p.value)} ${p.value.title} ${(p.value.tags ?? []).join(" ")}`.toLowerCase().includes(w); }));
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
    <div class="lists">
      <button aria-pressed={!list} onclick={() => (list = "")}>{$t("flAll")} ({items.length})</button>
      {#if dropped.length}<button aria-pressed={list === DROP} onclick={() => (list = DROP)}>↓ {$t("flDrop")} ({dropped.length})</button>{/if}
      {#each $favLists as l}<button aria-pressed={list === l} onclick={() => (list = l)}>{l} ({items.filter(p => $favListOf[p.key] === l).length})</button>{/each}
      <button onclick={() => (naming = !naming)}>{$t("flNew")}</button>
      {#if list && list !== DROP}<button class="link" onclick={() => { dropList(list); list = ""; }}>{$t("flDel")}</button>{/if}
      <!-- svelte-ignore a11y_autofocus -->
      {#if naming}<form onsubmit={e => { e.preventDefault(); addList(); }}><input bind:value={newName} maxlength="40" required placeholder={$t("flName")} aria-label={$t("flName")} autofocus /><button>{$t("flSave")}</button></form>{/if}
    </div>
    <div class="grid">
      {#each seen as p (p.key)}
        <div class="one"><BrowseCard {p} store={storeOf(p)} {open} />
          {#if was(p)}<span class="drop">↓ {$t("flDrop")} · {$t("flWas").replace("{p}", $showPrice(was(p).toFixed(2), storeOf(p)?.currency ?? ""))}</span>{/if}
          {#if $favLists.length}<select value={$favListOf[p.key] ?? ""} onchange={e => putIn(p.key, e.currentTarget.value)} aria-label={$t("flTo")}><option value="">{$favListOf[p.key] ? $t("flNo") : $t("flTo")}</option>{#each $favLists as l}<option>{l}</option>{/each}</select>{/if}
        </div>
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
  .lists { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 20px; align-items: center; } .lists form { display: flex; gap: 8px; } .lists input { width: 200px; margin: 0; }
  .lists button:not(.link) { border: 1px solid var(--line); background: none; color: inherit; font: inherit; font-size: 14px; border-radius: 999px; padding: 8px 16px; cursor: pointer; }
  .lists button[aria-pressed="true"] { border-color: var(--ink); font-weight: 700; }
  .one { display: grid; gap: 8px; align-content: start; min-width: 0; } .one select { font-size: 14px; } .drop { color: var(--oktx); font-size: 14px; font-weight: 600; }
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
