<script lang="ts">
  import { onMount } from "svelte";
  import { api as makeApi, type Item, type Product } from "./lib/api";
  import { lang, t } from "./lib/i18n";
  import { loadNet } from "./lib/settings";
  import { CLIENT_CONTEXT_KEY, createClientStore } from "./contexts";
  import { setContext } from "svelte";
  import Discover from "./views/Discover.svelte";
  import MyShop from "./views/MyShop.svelte";
  import Orders from "./views/Orders.svelte";
  import ProductPage from "./views/ProductPage.svelte";
  import Sales from "./views/Sales.svelte";
  import Settings from "./views/Settings.svelte";

  const clientStore = createClientStore();
  setContext(CLIENT_CONTEXT_KEY, clientStore);
  onMount(() => clientStore.connect());

  type View = "discover" | "shop" | "orders" | "sales" | "settings";
  let view: View = $state("discover");
  let product: Item<Product> | null = $state(null);
  let query = $state("");
  let net = $state(loadNet());
  let flash = $state("");

  let api = $derived($clientStore.client ? makeApi($clientStore.client) : null);

  function go(v: View) { view = v; product = null; flash = ""; }
  const tabs: [View, "discover" | "myShop" | "orders" | "sales"][] = [["discover", "discover"], ["shop", "myShop"], ["orders", "orders"], ["sales", "sales"]];
</script>

<header>
  <div class="w top">
    <button class="logo" onclick={() => go("discover")}>PeerCraft</button>
    <form class="search" role="search" onsubmit={e => { e.preventDefault(); go("discover"); }}>
      <input type="search" bind:value={query} placeholder={$t("search")} aria-label={$t("search")} />
    </form>
    <div class="lang" role="group" aria-label="Language">
      <button aria-pressed={$lang === "en"} onclick={() => lang.set("en")}>EN</button>
      <button aria-pressed={$lang === "tr"} onclick={() => lang.set("tr")}>TR</button>
    </div>
  </div>
  <nav class="w tabs">
    {#each tabs as [v, k]}
      <button class:on={view === v && !product} onclick={() => go(v)}>{$t(k)}</button>
    {/each}
    <button class="right" class:on={view === "settings"} onclick={() => go("settings")}>{$t("settings")}</button>
  </nav>
</header>

<main class="w">
  {#if $clientStore.loading}
    <p class="muted">…</p>
  {:else if $clientStore.error}
    <p class="err">Holochain: {$clientStore.error.message}</p>
  {:else if api}
    {#if flash}<p class="flash">{flash}</p>{/if}
    {#if product}
      <ProductPage {api} {net} {product} back={() => (product = null)}
        ordered={() => { product = null; view = "orders"; flash = $t("ordered"); }} />
    {:else if view === "discover"}
      <Discover {api} {query} open={p => (product = p)} />
    {:else if view === "shop"}
      <MyShop {api} />
    {:else if view === "orders"}
      <Orders {api} />
    {:else if view === "sales"}
      <Sales {api} {net} />
    {:else}
      <Settings {net} change={n => (net = n)} close={() => go("discover")} />
    {/if}
  {/if}
</main>

<style>
  header { position: sticky; top: 0; z-index: 5; background: var(--bg); border-bottom: 1px solid var(--line); }
  .top { display: flex; align-items: center; gap: 14px; padding-block: 12px; }
  .logo { all: unset; cursor: pointer; font: 600 26px Georgia, serif; color: var(--brand); }
  .search { flex: 1; }
  .search input { border: 2px solid var(--ink); border-radius: 999px; padding: 0 18px; min-height: 44px; }
  .lang { display: flex; border: 1px solid var(--line); border-radius: 999px; overflow: hidden; }
  .lang button { border: 0; background: none; padding: 0 12px; min-height: 40px; font-weight: 600; cursor: pointer; color: var(--ink); }
  .lang button[aria-pressed="true"] { background: var(--ink); color: var(--bg); }
  .tabs { display: flex; gap: 4px; overflow-x: auto; padding-bottom: 8px; }
  .tabs button { border: 0; background: none; padding: 8px 14px; border-radius: 999px; cursor: pointer; font-weight: 500; color: var(--soft); min-height: 40px; white-space: nowrap; }
  .tabs button.on, .tabs button:hover { background: var(--card); color: var(--ink); }
  .tabs .right { margin-left: auto; }
  main { padding-block: 24px 64px; }
  .flash { background: #e6f4ec; color: #1d5c40; padding: 12px 16px; border-radius: 12px; }
  @media (max-width: 640px) { .top { flex-wrap: wrap; } .search { order: 3; flex-basis: 100%; } }
</style>
