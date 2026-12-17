<script lang="ts">
  import { onMount } from "svelte";
  import { api as makeApi, type Item, type Product } from "./lib/api";
  import { lang, t } from "./lib/i18n";
  import { loadNet } from "./lib/settings";
  import { CLIENT_CONTEXT_KEY, createClientStore } from "./contexts";
  import { setContext } from "svelte";
  import Dashboard from "./views/Dashboard.svelte";
  import Discover from "./views/Discover.svelte";
  import MyShop from "./views/MyShop.svelte";
  import Orders from "./views/Orders.svelte";
  import ProductPage from "./views/ProductPage.svelte";
  import Sales from "./views/Sales.svelte";
  import Settings from "./views/Settings.svelte";

  const clientStore = createClientStore();
  setContext(CLIENT_CONTEXT_KEY, clientStore);
  onMount(() => clientStore.connect());

  type View = "discover" | "dash" | "shop" | "orders" | "sales" | "settings";
  let view: View = $state("discover");
  let product: Item<Product> | null = $state(null);
  let query = $state("");
  let shopFilter = $state("");
  let net = $state(loadNet());
  let flash = $state("");

  let api = $derived($clientStore.client ? makeApi($clientStore.client) : null);

  function go(v: View | "import") { view = v === "import" ? "shop" : v; product = null; flash = ""; }
  const managerViews: View[] = ["dash", "shop", "sales", "settings"];
  let inManager = $derived(managerViews.includes(view) && !product);
  const side: [View, "dashboard" | "listings" | "ordersShipping" | "settings", string][] = [
    ["dash", "dashboard", "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"],
    ["shop", "listings", "M4 7h16M4 12h16M4 17h10"],
    ["sales", "ordersShipping", "M3 7h11v9H3zM14 10h4l3 3v3h-7M6.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm11 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z"],
    ["settings", "settings", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z"],
  ];
</script>

<header>
  <div class="top">
    <button class="logo" onclick={() => go("discover")} aria-label="PeerCraft"><b><span class="lp">peer</span><span class="lc">craft</span></b></button>
    <form class="search" role="search" onsubmit={e => { e.preventDefault(); go("discover"); }}>
      <input type="search" bind:value={query} placeholder={$t("search")} aria-label={$t("search")} />
      <button aria-label={$t("search")}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button>
    </form>
    <select class="langsel" aria-label="Language" value={$lang} onchange={e => lang.set((e.target as HTMLSelectElement).value as "en" | "tr")}>
      <option value="en">English</option><option value="tr">Türkçe</option>
    </select>
    <button class="ico" class:on={view === "orders" && !product} title={$t("purchases")} aria-label={$t("purchases")} onclick={() => go("orders")}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7zM9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    </button>
    <button class="ico" class:on={inManager} title={$t("manager")} aria-label={$t("manager")} onclick={() => go("dash")}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20"/></svg>
    </button>
  </div>
</header>

<div class="body" class:mgr={inManager}>
  {#if inManager}
    <nav class="side" aria-label={$t("manager")}>
      <h2>{$t("manager")}</h2>
      {#each side as [v, k, d]}
        <button class:on={view === v} aria-current={view === v ? "page" : undefined} onclick={() => go(v)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path {d}/></svg>{$t(k)}
        </button>
      {/each}
      <button class="back" onclick={() => go("discover")}>← {$t("viewWindow")}</button>
    </nav>
  {/if}
  <main>
    {#if $clientStore.loading}
      <p class="muted">…</p>
    {:else if $clientStore.error}
      <p class="err">Holochain: {$clientStore.error.message}</p>
    {:else if api}
      {#if flash}<p class="flash">{flash}</p>{/if}
      {#if product}
        <ProductPage {api} {net} {product} back={() => (product = null)}
          ordered={() => { product = null; view = "orders"; flash = $t("ordered"); }}
          openShop={k => { shopFilter = k; product = null; view = "discover"; }} />
      {:else if view === "discover"}
        <Discover {api} {query} open={p => (product = p)} shop={shopFilter} setShop={s => (shopFilter = s)} />
      {:else if view === "dash"}
        <Dashboard {api} {go} />
      {:else if view === "shop"}
        <MyShop {api} />
      {:else if view === "orders"}
        <Orders {api} />
      {:else if view === "sales"}
        <Sales {api} {net} />
      {:else}
        <Settings {net} change={n => (net = n)} close={() => go("dash")} />
      {/if}
    {/if}
  </main>
</div>

<style>
  header { position: sticky; top: 0; z-index: 5; background: var(--bg); border-bottom: 1px solid var(--line); }
  .top { display: flex; align-items: center; gap: 12px; padding: 12px max(16px, 2.4vw); }
  .logo { all: unset; cursor: pointer; flex: none; }
  .logo b { font-weight: 600; font-size: 26px; letter-spacing: -.04em; }
  .lp { color: #111; } .lc { color: #ff5b1f; }
  .logo:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; }
  .search { flex: 1; display: flex; border: 1.5px solid #111; border-radius: 999px; overflow: hidden; min-height: 46px; }
  .search input { border: 0; border-radius: 0; padding: 0 18px; background: transparent; }
  .search input:focus { outline: 0; }
  .search button { border: 0; background: #ff5b1f; color: #fff; width: 52px; border-radius: 999px; margin: 3px; cursor: pointer; display: grid; place-items: center; }
  .langsel { width: auto; flex: none; border-radius: 999px; padding: 9px 14px; min-height: 44px; }
  .ico { flex: none; width: 44px; height: 44px; border-radius: 999px; border: 0; background: none; color: #111; cursor: pointer; display: grid; place-items: center; }
  .ico:hover, .ico.on { background: var(--card); }
  .body { padding: 28px max(16px, 2.4vw) 64px; }
  .body.mgr { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 0; padding: 0; min-height: calc(100vh - 71px); }
  .mgr main { padding: 36px clamp(20px, 4vw, 64px) 64px; }
  .side { border-right: 1px solid var(--line); padding: 24px 14px; display: flex; flex-direction: column; gap: 2px; position: sticky; top: 71px; align-self: start; height: calc(100vh - 71px); }
  .side h2 { font-size: 22px; font-weight: 600; margin: 0 10px 16px; letter-spacing: -.02em; }
  .side button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 14px; padding: 11px 14px; border-radius: 10px; font-size: 16px; }
  .side button:hover { background: var(--card); }
  .side button.on { background: var(--card); font-weight: 600; }
  .side button:focus-visible { outline: 3px solid var(--blue); }
  .side .back { margin-top: auto; color: var(--soft); }
  .flash { background: #e6f4ec; color: #1d5c40; padding: 12px 16px; border-radius: 12px; }
  @media (max-width: 860px) {
    .body.mgr { grid-template-columns: 1fr; }
    .side { position: static; height: auto; flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 8px 12px; }
    .side h2 { display: none; }
    .side button { white-space: nowrap; padding: 9px 12px; }
    .side .back { margin-top: 0; }
    .mgr main { padding: 24px 16px 64px; }
  }
  @media (max-width: 640px) { .top { flex-wrap: wrap; } .search { order: 3; flex-basis: 100%; } .langsel { margin-left: auto; } }
</style>
