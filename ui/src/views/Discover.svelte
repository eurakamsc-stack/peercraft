<script lang="ts">
  import { CATEGORIES, type Api, type Item, type Product, type Store } from "../lib/api";
  import { t } from "../lib/i18n";
  import Cover from "./Cover.svelte";

  let { api, query, open }: { api: Api; query: string; open: (p: Item<Product>) => void } = $props();

  let products: Item<Product>[] = $state([]);
  let stores: Record<string, string> = $state({});
  let cat = $state("all");
  let loading = $state(true);
  let error = $state("");

  async function load() {
    try {
      const [ps, ss] = await Promise.all([api.allProducts(), api.allStores()]);
      products = ps.sort((a, b) => b.time - a.time);
      stores = Object.fromEntries(ss.map((s: Item<Store>) => [s.key, s.value.name]));
    } catch (e: any) {
      error = e?.message ?? String(e);
    } finally {
      loading = false;
    }
  }
  load();
  const timer = setInterval(load, 15000);
  $effect(() => () => clearInterval(timer));

  let shown = $derived(
    products.filter(p => {
      const q = query.trim().toLowerCase();
      return (cat === "all" || p.value.category === cat) &&
        (!q || (p.value.title + " " + p.value.description).toLowerCase().includes(q));
    }),
  );
  import { b64 } from "../lib/api";
</script>

<div class="chips" role="group" aria-label="Categories">
  {#each ["all", ...CATEGORIES] as c}
    <button class:on={cat === c} onclick={() => (cat = c)}>{$t(c as any)}</button>
  {/each}
</div>

{#if loading}
  <p class="muted">…</p>
{:else if error}
  <p class="err">{$t("errors")}: {error}</p>
{:else if !products.length}
  <div class="empty">{$t("emptyShelves")}</div>
{:else if !shown.length}
  <div class="empty">{$t("noMatch")}</div>
{:else}
  <div class="grid">
    {#each shown as p (p.key)}
      <button class="card" onclick={() => open(p)}>
        <div class="im"><Cover src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
        <span class="title">{p.value.title}</span>
        <span class="muted small">{stores[b64(p.value.store_hash)] ?? ""}</span>
        <span class="price">{p.value.price_hot} HOT</span>
        <span class="tag">{$t("instant")}</span>
      </button>
    {/each}
  </div>
{/if}

<style>
  .chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 20px; }
  .chips button { border: 1px solid var(--line); background: var(--bg); border-radius: 999px; padding: 8px 14px; cursor: pointer; min-height: 40px; font-weight: 500; }
  .chips button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 22px 16px; }
  .card { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
  .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 14px; }
  .im { border-radius: 14px; overflow: hidden; background: var(--card); margin-bottom: 6px; }
  .card:hover .im { box-shadow: 0 6px 18px #0002; }
  .title { font-weight: 500; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .price { font-weight: 700; font-size: 17px; }
  .tag { color: var(--blue); font-size: 13px; font-weight: 600; }
</style>
