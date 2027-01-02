<script lang="ts">
  import { loadItemSales } from "../lib/itemsale";
  loadItemSales();
  import { CATEGORIES, type Api, type Item, type Product, type Store } from "../lib/api";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf } from "../lib/more";
  import BrowseCard from "./BrowseCard.svelte";
  import { searchItems } from "../lib/search";

  let { api, query, open, shop = "", setShop = () => {} }: {
    api: Api; query: string; open: (p: Item<Product>) => void; shop?: string; setShop?: (s: string) => void;
  } = $props();

  let products: Item<Product>[] = $state([]);
  let stores: Record<string, string> = $state({});
  let storeInfo: Record<string, Store> = $state({});
  let cat = $state("all");
  let loading = $state(true);
  let error = $state("");

  async function load() {
    try {
      const [ps, ss] = await Promise.all([api.allProducts(), api.allStores()]);
      products = ps.sort((a, b) => b.time - a.time);
      stores = Object.fromEntries(ss.map((s: Item<Store>) => [s.key, s.value.name]));
      storeInfo = Object.fromEntries(ss.map((s: Item<Store>) => [s.key, s.value]));
    } catch (e: any) {
      error = e?.message ?? String(e);
    } finally {
      loading = false;
    }
  }
  load();
  const timer = setInterval(load, 15000);
  $effect(() => () => clearInterval(timer));

  // Filters, like a marketplace search page.
  let sort = $state<"" | "best" | "new" | "low" | "high">("");
  let kind = $state<"" | "physical" | "digital">("");
  let freeShip = $state(false);
  let showF = $state(false); // on a phone the filters open with a button
  let shipTo = $state("");
  let from = $state("");
  let minP = $state("");
  let maxP = $state("");
  const num = (p: Product) => Number(p.price_fiat || p.price_hot || 0);
  // A search shows the best match first, until another order is picked.
  let searching = $derived(query.trim() !== "");
  let order = $derived(sort && (sort !== "best" || searching) ? sort : searching ? "best" : "new");
  const byOrder = (a: Item<Product>, b: Item<Product>) => order === "low" ? num(a.value) - num(b.value) : order === "high" ? num(b.value) - num(a.value) : b.time - a.time;
  let filtersOn = $derived(kind !== "" || freeShip || shipTo.trim() !== "" || from.trim() !== "" || minP !== "" || maxP !== "" || sort !== "");
  function clearFilters() { sort = ""; kind = ""; freeShip = false; shipTo = ""; from = ""; minP = ""; maxP = ""; }
  // "Similar items": the same kind of listing, most words and tags in common first.
  let sim = $state<Item<Product> | null>(null);
  $effect(() => { if (query.trim()) sim = null; });
  const wordsOf = (p: Product) => new Set([...(p.tags ?? []), ...p.title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 3)]);
  let alike = $derived.by(() => {
    if (!sim) return [];
    const mine = wordsOf(sim.value), c = sim.value.category, k = sim.key;
    return products.filter(p => p.key !== k && p.value.category === c).map(p => ({ p, n: [...wordsOf(p.value)].filter(w => mine.has(w)).length }))
      .sort((a, b) => b.n - a.n).slice(0, 48).map(x => x.p);
  });
  let shown = $derived(
    sim ? alike :
    searchItems(products.filter(p => {
      const v = p.value, phys = isPhysical(v), cc = shipTo.trim().toUpperCase();
      return (!shop || b64(v.store_hash) === shop) && (cat === "all" || v.category === cat) &&
        (!kind || (kind === "physical") === phys) &&
        (!freeShip || !phys || Number(v.shipping_fiat || v.shipping_hot || 0) === 0) &&
        (!cc || !phys || !v.ships_to?.length || v.ships_to.includes(cc)) &&
        (!from.trim() || (storeInfo[b64(v.store_hash)]?.location ?? "").toLowerCase().includes(from.trim().toLowerCase())) &&
        (minP === "" || num(v) >= Number(minP)) && (maxP === "" || num(v) <= Number(maxP));
    }).sort(byOrder), query, p => ({
      title: p.value.title + " " + $titleOf(p.value), tags: (p.value.tags ?? []).filter(x => !x.startsWith("sub:")).join(" "), shop: storeInfo[b64(p.value.store_hash)]?.name ?? "",
      kind: $t(p.value.category as any) + " " + (p.value.section ?? ""), text: p.value.description,
    }), order === "best"),
  );
  import { b64, isPhysical } from "../lib/api";
  let info = $derived(shop ? storeInfo[shop] : undefined);
</script>

{#if shop}
  <div class="shead">
    <div class="slogo">{#if info?.logo?.startsWith("data:image/")}<img src={info.logo} alt="" />{:else}{(info?.name ?? "?").charAt(0).toUpperCase()}{/if}</div>
    <div><h2>{info?.name ?? "…"}</h2>{#if info?.description}<p class="muted">{info.description}</p>{/if}
      <button class="ghost" onclick={() => setShop("")}>← {$t("all")}</button></div>
  </div>
{/if}
{#if sim}
  <div class="sim"><button class="simim" onclick={() => open(sim!)} aria-label={sim.value.title}><Cover focus={focusOf(sim.value)} src={sim.value.cover_image} category={sim.value.category} title={sim.value.title} /></button>
    <div><h2>{fill($t("brSimT"), $titleOf(sim.value))}</h2><button class="ghost" onclick={() => (sim = null)}>← {$t("all")}</button></div></div>
{:else}
<div class="chips" role="group" aria-label="Categories">
  {#each ["all", ...CATEGORIES] as c}
    <button class:on={cat === c} onclick={() => (cat = c)}>{$t(c as any)}</button>
  {/each}
</div>

<button class="ghost fopen" aria-expanded={showF} onclick={() => (showF = !showF)}>☰ {$t("filters")}</button>
<div class="filters" class:showF role="group" aria-label={$t("filters")}>
  <label>{$t("sortBy")}<select value={order} onchange={e => (sort = e.currentTarget.value as typeof sort)}>{#if searching}<option value="best">{$t("sortBest")}</option>{/if}<option value="new">{$t("sortNew")}</option><option value="low">{$t("sortLow")}</option><option value="high">{$t("sortHigh")}</option></select></label>
  <label>{$t("itemType")}<select bind:value={kind}><option value="">{$t("all")}</option><option value="physical">{$t("handmadeItems")}</option><option value="digital">{$t("digitalItems")}</option></select></label>
  <label>{$t("priceRange")}<span class="pr"><input type="number" min="0" inputmode="decimal" placeholder={$t("min")} bind:value={minP} /><span aria-hidden="true">–</span><input type="number" min="0" inputmode="decimal" placeholder={$t("max")} bind:value={maxP} /></span></label>
  <label>{$t("shipsToCountry")}<input maxlength="2" placeholder="CA, TR, FR…" bind:value={shipTo} /></label>
  <label>{$t("shopLocation")}<input class="loc" maxlength="40" placeholder={$t("shopLocationPh")} bind:value={from} /></label>
  <label class="ck"><input type="checkbox" bind:checked={freeShip} /> {$t("freeShipping")}</label>
  {#if filtersOn}<button class="link" onclick={clearFilters}>{$t("clearFilters")}</button>{/if}
</div>
{/if}
{#if !loading && products.length}<p class="muted small count">{fill($t("nResults"), shown.length)}</p>{/if}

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
      <BrowseCard {p} store={storeInfo[b64(p.value.store_hash)]} {open} similar={x => { sim = x; scrollTo(0, 0); }} />
    {/each}
  </div>
{/if}

<style>
  .shead { display: flex; gap: 16px; align-items: center; margin: 0 0 18px; }
  .shead h2 { margin: 0 0 4px; }
  .shead p { margin: 0 0 6px; }
  .slogo { width: 72px; height: 72px; flex: none; border-radius: 50%; overflow: hidden; background: var(--card); display: grid; place-items: center; font-size: 30px; font-weight: 700; }
  .slogo img { width: 100%; height: 100%; object-fit: cover; }
  .chips { display: flex; gap: 6px; flex-wrap: wrap; margin: 4px 0 20px; }
  .chips button { border: 1px solid var(--line); background: var(--bg); border-radius: 999px; padding: 8px 14px; cursor: pointer; min-height: 40px; font-weight: 500; }
  .chips button.on { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(280px, 46%), 1fr)); gap: 26px 18px; }
  .sim { display: flex; gap: 16px; align-items: center; margin: 4px 0 20px; }
  .sim h2 { margin: 0 0 8px; font-size: 20px; font-weight: 600; max-width: 70ch; }
  .simim { all: unset; cursor: pointer; width: 84px; aspect-ratio: 4 / 5; flex: none; border-radius: 8px; overflow: hidden; display: grid; }
  .simim :global(img), .simim :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .filters { display: flex; flex-wrap: wrap; gap: 12px 18px; align-items: end; margin: 6px 0 10px; }
  .filters label { display: grid; gap: 4px; font-size: 13px; font-weight: 600; color: var(--soft); }
  .filters select, .filters input { min-height: 40px; padding: 6px 10px; font-size: 15px; border-radius: 999px; }
  .filters select { width: auto; }
  .pr { display: flex; gap: 6px; align-items: center; }
  .pr input { width: 90px; }
  .filters label input[maxlength] { width: 120px; }
  .filters .ck { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 15px; }
  .filters .ck input { width: 18px; height: 18px; min-height: 0; }
  .filters input.loc { width: 150px; }
  .count { margin: 0 0 12px; }
  .fopen { display: none; }
  @media (max-width: 640px) {
    .chips { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 4px -16px 12px; padding: 0 16px; } .chips button { white-space: nowrap; flex: none; }
    .fopen { display: inline-block; margin-bottom: 10px; } .filters:not(.showF) { display: none; }
  }
</style>
