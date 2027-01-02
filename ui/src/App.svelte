<script lang="ts">
  import brandLogo from "../../web/public/brand/peercraft-logo.svg";
  import { SITE as SITE_URL } from "./lib/site";
  import Promos from "./views/Promos.svelte";
  import Social from "./views/Social.svelte";
  import Visibility from "./views/Visibility.svelte";
  import OptionsPage from "./views/OptionsPage.svelte";
  import { onMount } from "svelte";
  import { toast } from "./lib/toast";
  import { startCarry } from "./lib/carry";
  import { loadMoved, registerShop } from "./lib/movekey";
  import { keepVault } from "./lib/vault";
  import { computers, watchComputers } from "./lib/peers";
  import { startAway } from "./lib/away";
  import { sendDays } from "./lib/late";
  import { watchHidden } from "./lib/safety";
  import { myShop } from "./lib/backup";
  import { answerOnVacation, forgetVacation, vacReply } from "./lib/autoreply";
  import { answered, api as makeApi, b64, sameHash, type Item, type Product } from "./lib/api";
  import Opening from "./views/Opening.svelte";
  import Extra from "./views/Extra.svelte";
  import ShopPage from "./views/ShopPage.svelte";
  import { fill, t } from "./lib/i18n";
  import { loadNet } from "./lib/settings";
  import { CLIENT_CONTEXT_KEY, createClientStore } from "./contexts";
  import { setContext } from "svelte";
  import Stats from "./views/Stats.svelte";
  import Dashboard from "./views/Dashboard.svelte";
  import Discover from "./views/Discover.svelte";
  import MyShop from "./views/MyShop.svelte";
  import Apps from "./views/Apps.svelte";
  import Finances from "./views/Finances.svelte";
  import Orders from "./views/Orders.svelte";
  import ProductPage from "./views/ProductPage.svelte";
  import Footer from "./views/Footer.svelte";
  import Cart from "./views/Cart.svelte";
  import Favorites from "./views/Favorites.svelte";
  import { cart } from "./lib/cart";
  import { theme, isDark } from "./lib/theme";
  import Sales from "./views/Sales.svelte";
  import Settings from "./views/Settings.svelte";
  import Team from "./views/Team.svelte";
  import Helping from "./views/Helping.svelte";
  import { helping, teamCheck } from "./lib/team";
  import { keepTrust } from "./lib/trust";
  import { webInbox } from "./lib/webinbox";
  import { startAiBridge } from "./lib/ai-bridge";

  const clientStore = createClientStore();
  setContext(CLIENT_CONTEXT_KEY, clientStore);
  onMount(() => clientStore.connect());

  // Shop Manager pages follow the Shop Manager menu: groups (Stats, Marketing, Finances, Help, Settings) open into sub-pages.
  type View = "favs" | "cart" | "discover" | "dash" | "shop" | "editshop" | "orders" | "sales" | "settings" | "msgs" | "stats" | "reports" | "marketing" | "finances" | "help"
    | "service" | "visibility" | "mk-sales" | "mk-social" | "mk-show" | "fin-account" | "fin-statements" | "fin-pay"
    | "set-shop" | "set-info" | "set-options" | "set-shipping" | "set-policies" | "set-team" | "set-ai" | "apps" | "helping";
  let view: View = $state("dash");
  let product: Item<Product> | null = $state(null);
  let query = $state("");
  let shopFilter = $state("");
  let net = $state(loadNet());
  let flash = $state("");
  // A new big version is putting the shop back: nothing else can be done meanwhile.
  let moving = $state<{ done: number; all: number } | null>(null);

  let api = $derived($clientStore.client ? makeApi($clientStore.client) : null);
  // New big version with no shop yet: put the shop back from the carried copy.
  let carried = false;
  $effect(() => {
    if (!api || carried) return;
    carried = true;
    startCarry(api, (n, name, same) => { myStore = null; flash = same ? $t("rkBack").replace("{s}", name).replace("{n}", String(n)) : fill($t("carryDone"), n, name); },
      (done, all) => (moving = all ? { done, all } : null));
  });
  // Shops moved to a new computer are hidden; this shop's move secret is registered once.
  loadMoved();
  watchHidden();
  $effect(() => {
    if (!api) return;
    const a = api;
    setTimeout(() => { myShop(a).then(s => { if (s) registerShop(a, s.hash); }).catch(() => {}); }, 20_000);
    // The locked copy for the recovery key (Settings > Back up your shop), renewed while the app is open.
    keepVault(a);
    watchComputers($clientStore.client!);
    // A shop the uninstaller hid comes back; the farewell file is kept ready (lib/away.ts).
    setTimeout(() => { startAway(a).catch(() => {}); }, 30_000);
    // Listings' making times for the late-order rule, when the seller accepted it (lib/late.ts).
    setTimeout(() => sendDays(a).catch(() => {}), 120_000);
  });
  // Requests from the seller's own AI app (Settings > AI assistant), desktop only.
  $effect(() => { if (api) startAiBridge(api); });

  // Old page names still used around the app lead to their new place in the menu.
  const alias: Partial<Record<string, View>> = { import: "shop", editshop: "set-info", marketing: "mk-sales", finances: "fin-account", settings: "set-options" };
  function go(v: View | "import") { view = alias[v] ?? (v as View); product = null; flash = ""; shopFilter = ""; ownShop = false; openGroup = groupOf(view); }
  /** "Shop window" in the menu: the seller's own shop page, as buyers see it. */
  let ownShop = $state(false);
  async function openOwnShop() {
    const shop = api && (await myShop(api).catch(() => null));
    if (!shop) { go("dash"); flash = $t("needShop"); return; }
    go("discover"); shopFilter = b64(shop.hash); ownShop = true; window.scrollTo(0, 0);
  }
  const managerViews: View[] = ["dash", "shop", "editshop", "sales", "settings", "msgs", "stats", "reports", "marketing", "finances", "help",
    "service", "visibility", "mk-sales", "mk-social", "mk-show", "fin-account", "fin-statements", "fin-pay", "set-shop", "set-info", "set-options", "set-shipping", "set-policies", "set-team", "set-ai", "apps", "helping"];
  let inManager = $derived(managerViews.includes(view) && !product);
  const I = {
    dash: "M3 11 12 3.5 21 11v9.5a.5.5 0 0 1-.5.5H15v-6.5H9V21H3.5a.5.5 0 0 1-.5-.5z",
    shop: "M3 13h8v8H3zM6.5 3 11 10H2zM17 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM13 3h8v8h-8z",
    msgs: "M3 4h18v13H8l-5 4zM7 9h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z",
    team: "M8 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zm8.5 1.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM1.5 20c0-4 2.6-7 6.5-7s6.5 3 6.5 7zm14.6 0c0-2.6-.8-4.7-2.2-6.2.8-.4 1.6-.6 2.6-.6 3.4 0 6 2.6 6 6.8z",
    sales: "M7 3h10v2h3v16H4V5h3zM8 10h8v2H8zm0 4h8v2H8z",
    vis: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zm10-4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
    stats: "M3 13h4v8H3zM10 3h4v18h-4zM17 9h4v12h-4z",
    service: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-4 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm8 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-8.5 5a5 5 0 0 0 9 0z",
    reports: "M5 2h2v20H5zM8 3h12l-3 5 3 5H8z",
    marketing: "M3 9h4l9-5v16l-9-5H6l1 5H4l-1-5zM18 9a3 3 0 0 1 0 6z",
    finances: "M12 2 22 7v2H2V7zM4 11h3v7H4zm6.5 0h3v7h-3zM17 11h3v7h-3zM2 20h20v2H2z",
    apps: "M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM16 13h2v3h3v2h-3v3h-2v-3h-3v-2h3z",
    help: "M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm-1 14v2h2v-2zm1-10a4 4 0 0 0-4 4h2a2 2 0 1 1 3 1.7c-1.2.7-2 1.6-2 3.3h2c0-1 .5-1.5 1.4-2A4 4 0 0 0 12 6z",
    settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13l2.1 1.6-2 3.5-2.5-1a7.6 7.6 0 0 1-2.2 1.3L14.5 21h-5l-.4-2.6a7.6 7.6 0 0 1-2.2-1.3l-2.5 1-2-3.5L4.6 13a7.8 7.8 0 0 1 0-2.6L2.5 8.8l2-3.5 2.5 1A7.6 7.6 0 0 1 9.1 5L9.5 2.4h5l.4 2.6a7.6 7.6 0 0 1 2.2 1.3l2.5-1 2 3.5-2.2 1.6a7.8 7.8 0 0 1 0 2.6z",
  };
  type Sub = { v?: View; k: string; href?: string };
  type Entry = { k: string; d: string; v?: View; kids?: Sub[]; more?: boolean };
  // Same order and grouping as the Shop Manager sellers already know.
  const pages: Entry[] = [
    { v: "dash", k: "dashboard", d: I.dash },
    { v: "shop", k: "listings", d: I.shop },
    { v: "sales", k: "ordersNav", d: I.sales },
    { v: "msgs", k: "messages", d: I.msgs },
    { k: "finances", d: I.finances, kids: [{ v: "fin-account", k: "nPayAccount" }, { v: "fin-statements", k: "nStatements" }, { v: "fin-pay", k: "nPaySettings" }] },
    // Dec 29 (simple Shop Manager): the rest waits under "More", nothing is gone.
    { v: "visibility", k: "nVisibility", d: I.vis, more: true },
    { k: "stats", d: I.stats, kids: [{ v: "stats", k: "nTraffic" }], more: true },
    { v: "service", k: "serviceTitle", d: I.service, more: true },
    { v: "reports", k: "reportsNav", d: I.reports, more: true },
    { k: "marketing", d: I.marketing, kids: [{ v: "mk-sales", k: "nSalesDisc" }, { v: "mk-social", k: "nSocial" }, { v: "mk-show", k: "vitTitle" }], more: true },
    { v: "apps", k: "nApps", d: I.apps, more: true },
    { k: "help", d: I.help, kids: [{ v: "help", k: "nHelpCenter" }, { k: "nHandbook", href: SITE_URL + "/faq/#sellers" }, { k: "nSiteFaq", href: SITE_URL + "/faq/" }], more: true },
    { k: "settingsNav", d: I.settings, kids: [{ v: "set-shop", k: "nYourShop" }, { v: "set-info", k: "nInfo" }, { v: "set-options", k: "nOptions" }, { v: "set-shipping", k: "nShipping" }, { v: "set-policies", k: "nPolicies" }, { v: "set-team", k: "nTeam" }] },
  ];
  /** Shops of other people this person helps with get their own line at the top. */
  let side = $derived($helping.length ? [{ v: "helping" as View, k: "nHelping", d: I.team }, ...pages] : pages);
  const groupOf = (v: View) => side.find(e => e.kids?.some(c => c.v === v))?.k ?? "";
  let openGroup = $state("");
  let moreOpen = $state(false);
  let inMore = $derived(side.some(e => e.more && (e.v === view || e.kids?.some(c => c.v === view))));
  // Notifications: new sales and new messages, checked every 30 s while the app is open.
  let newSales = $state(0);
  let newMsgs = $state(0);
  const seen = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };
  const mark = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  function notify(title: string, body: string) {
    try {
      if (typeof Notification === "undefined") return;
      if (Notification.permission === "granted") new Notification(title, { body });
      else if (Notification.permission !== "denied") Notification.requestPermission();
    } catch {}
  }
  async function poll() {
    if (!api) return;
    try {
      const me = api.me();
      const [sales, msgs] = await Promise.all([api.mySales().catch(() => []), api.myMessages().catch(() => [])]);
      const saleKeys = sales.map(x => x.key);
      if (vacReply().on) myShop(api).then(async s => answerOnVacation(api!, s ? (await api!.getStore(s.hash))?.value ?? null : null, msgs, $t("vacReplyPh"))).catch(() => {});
      else forgetVacation();
      keepTrust(api).catch(e => console.warn("trust", e));
      teamCheck(api).catch(e => console.warn("team", e));
      const web = await webInbox(api).catch(() => [] as string[]);
      const inbox = [...msgs.filter(m => !sameHash(m.from, me)).map(m => b64(m.hash)), ...web];
      const oldS: string[] | null = seen("peercraft.seenSales"), oldM: string[] | null = seen("peercraft.seenMsgs");
      if (oldS === null) mark("peercraft.seenSales", saleKeys);
      if (oldM === null) mark("peercraft.seenMsgs", inbox);
      const freshS = oldS ? saleKeys.filter(k => !oldS.includes(k)) : [];
      const freshM = oldM ? inbox.filter(k => !oldM.includes(k)) : [];
      if (freshS.length > newSales) notify("PeerCraft", $t("notifSale"));
      if (freshM.length > newMsgs) notify("PeerCraft", $t("notifMsg"));
      newSales = freshS.length; newMsgs = freshM.length;
      if (view === "sales" && !product && newSales) { mark("peercraft.seenSales", saleKeys); newSales = 0; }
      if (view === "msgs" && !product && newMsgs) { mark("peercraft.seenMsgs", inbox); newMsgs = 0; }
    } catch {}
  }
  $effect(() => {
    if (!api) return;
    poll();
    const id = setInterval(poll, 30000);
    return () => clearInterval(id);
  });
  $effect(() => { view; product; if (api && (view === "sales" || view === "msgs")) poll(); });
  // 1.0: other apps tell this one at once when an order, message or review arrives (a "Notice"
  // signal names only what happened). The usual check then runs, so its rules still apply.
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const client = $clientStore.client as unknown as { on?: (e: "signal", f: (s: unknown) => void) => (() => void) | void } | undefined;
    if (!client?.on) return;
    const off = client.on("signal", (sig: unknown) => {
      const s = sig as { type?: string; value?: { payload?: unknown }; payload?: unknown };
      const payload = (s?.value?.payload ?? s?.payload) as { type?: string } | undefined;
      if (payload?.type !== "Notice") return;
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(poll, 1500);
    });
    return () => { if (typeof off === "function") off(); };
  });
  let sideSearch = $state("");
  let sideOpen = $state(true);
  let myStore = $state<{ name: string; logo: string } | null>(null);
  $effect(() => {
    if (!api || !inManager || myStore) return;
    api.allStores().then(all => {
      const mine = all.filter(x => sameHash(x.author, api!.me())).sort((a, b) => a.time - b.time)[0];
      if (mine) api!.getStore(mine.hash).then(l => { const v = (l ?? mine).value; myStore = { name: v.name, logo: v.logo }; }).catch(() => {});
    }).catch(() => {});
  });
</script>

<header>
  <div class="top">
    <button class="logo" onclick={() => go("discover")} aria-label="Peer Craft"><img src={brandLogo} alt="" width="114" height="36" /></button>
    <!-- Shop Manager pages search the seller's own listings from the left menu, so the marketplace search stays on buying pages only (Özge, Dec 31). -->
    {#if inManager}<span class="search gap" aria-hidden="true"></span>{:else}
    <form class="search" role="search" onsubmit={e => { e.preventDefault(); go("discover"); }}>
      <input type="search" bind:value={query} placeholder={$t("search")} aria-label={$t("search")} />
      <button aria-label={$t("search")}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg></button>
    </form>{/if}
    <button class="ico" title={$t("darkMode")} aria-label={$t("darkMode")} aria-pressed={isDark($theme)} onclick={() => theme.set(isDark($theme) ? "light" : "dark")}>
      {#if isDark($theme)}<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>
      {:else}<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>{/if}
    </button>
    <button class="ico cartico" class:on={view === "msgs" && !product} title={$t("messages")} aria-label={$t("messages")} onclick={() => go("msgs")}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>
      {#if newMsgs}<span class="badge">{newMsgs}</span>{/if}
    </button>
    <button class="ico" class:on={view === "favs" && !product} title={$t("favorites")} aria-label={$t("favorites")} onclick={() => go("favs")}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.7-7.5 10.1-7.5 10.1z" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    </button>
    <button class="ico cartico" class:on={view === "cart" && !product} title={$t("cart")} aria-label={`${$t("cart")} (${$cart.length})`} onclick={() => go("cart")}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 4h2.5l2.2 11h10.6L20.5 8H7"/><circle cx="9.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/></svg>
      {#if $cart.length}<span class="badge">{$cart.length}</span>{/if}
    </button>
    <button class="ico" class:on={view === "orders" && !product} title={$t("purchases")} aria-label={$t("purchases")} onclick={() => go("orders")}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7zM9 8V6.5a3 3 0 0 1 6 0V8" fill="none" stroke="currentColor" stroke-width="2"/></svg>
    </button>
    <button class="ico cartico" class:on={inManager} title={$t("manager")} aria-label={$t("manager")} onclick={() => go(newSales ? "sales" : "dash")}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12.5V20h13v-7.5M10 20v-4.5h4V20"/></svg>
      {#if newSales}<span class="badge">{newSales}</span>{/if}
    </button>
  </div>
</header>

<div class="body" class:mgr={inManager}>
  {#if inManager}
    <nav class="side" class:closed={!sideOpen} aria-label={$t("manager")}>
      <div class="sh"><h2>{$t("manager")}</h2>
        <button class="burger" aria-label="Menu" aria-expanded={sideOpen} onclick={() => (sideOpen = !sideOpen)}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2"/></svg></button></div>
      {#if sideOpen}
      <form class="ssearch" role="search" onsubmit={e => { e.preventDefault(); go("shop"); }}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 3a7.5 7.5 0 0 1 6 12l5 5-1.5 1.5-5-5a7.5 7.5 0 1 1-4.5-13.5zm0 2.5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z" fill="currentColor"/></svg>
        <input type="search" placeholder={$t("search")} aria-label={$t("searchListings")} bind:value={sideSearch} oninput={() => { if (view !== "shop") go("shop"); }} />
      </form>
      {/if}
      {#snippet entry(e: Entry)}
        {#if e.kids}
          <button class="grp" class:on={groupOf(view) === e.k && openGroup !== e.k} aria-expanded={openGroup === e.k} title={$t(e.k as any)} onclick={() => { if (!sideOpen) { sideOpen = true; openGroup = e.k; } else openGroup = openGroup === e.k ? "" : e.k; }}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d={e.d} fill="currentColor" fill-rule="evenodd"/></svg><span class="lbl">{$t(e.k as any)}</span><span class="chev" aria-hidden="true">{openGroup === e.k ? "▴" : "▾"}</span>
          </button>
          {#if openGroup === e.k && sideOpen}
            {#each e.kids as c}
              {#if c.href}<a class="kid" href={c.href} target="_blank" rel="noreferrer">{$t(c.k as any)} ↗</a>
              {:else}<button class="kid" class:on={view === c.v} aria-current={view === c.v ? "page" : undefined} onclick={() => go(c.v!)}>{$t(c.k as any)}</button>{/if}
            {/each}
          {/if}
        {:else}
          <button class:on={view === e.v} aria-current={view === e.v ? "page" : undefined} title={$t(e.k as any)} onclick={() => go(e.v!)}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d={e.d} fill="currentColor" fill-rule="evenodd"/></svg><span class="lbl">{$t(e.k as any)}</span>
            {#if e.v === "sales" && newSales}<em class="nb">{newSales}</em>{:else if e.v === "msgs" && newMsgs}<em class="nb">{newMsgs}</em>{/if}
          </button>
        {/if}
      {/snippet}
      {#each side.filter(e => !e.more) as e}{@render entry(e)}{/each}
      <button class="morebtn" aria-expanded={moreOpen || inMore} title={$t("nMore")} onclick={() => { sideOpen = true; moreOpen = !moreOpen; }}>
        <span class="lbl">{$t("nMore")}</span><span class="chev" aria-hidden="true">{moreOpen || inMore ? "▴" : "▾"}</span></button>
      {#if moreOpen || inMore}{#each side.filter(e => e.more) as e}{@render entry(e)}{/each}{/if}
      {#if sideOpen}
      <h3>{$t("channels")}</h3>
      <button onclick={() => go("editshop")}><span class="ch">P</span><span class="two">PeerCraft<small>{myStore?.name ?? "…"}</small></span><span class="pen" aria-hidden="true">✎</span></button>
      <button onclick={() => go("mk-show")}><span class="ch lt">↗</span><span class="two">{$t("webWindow")}<small>{SITE_URL.replace(/^https?:\/\//, "")}/shop</small></span></button>
      <button onclick={openOwnShop}><span class="ch lt">⌂</span><span class="two">{$t("viewWindow")}<small>{$t("viewWindowP")}</small></span></button>
      <div class="me">
        <span class="av">{#if myStore?.logo?.startsWith("data:image/")}<img src={myStore.logo} alt="" />{:else}{(myStore?.name ?? "?").charAt(0).toUpperCase()}{/if}</span>
        <span class="two">{myStore?.name ?? ""}<small>PeerCraft {__APP_VERSION__ === "web" ? "web" : "v" + __APP_VERSION__}</small>{#if $computers.n > 1}<small title={$t("pcHelp")}>{fill($t($computers.more ? "pcMore" : "pcAbout"), $computers.n)}</small>{/if}</span>
      </div>
      {/if}
    </nav>
  {/if}
  <main>
    {#if $clientStore.loading}
      <p class="muted">…</p>
    {:else if $clientStore.error}
      <p class="err">Holochain: {$clientStore.error.message}</p>
    {:else if api}
      {#if flash}<p class="flash">{flash}</p>{/if}
      {#if moving}<div class="moving" role="status"><div>
        <h2>{$t("carryNow")}</h2><p>{fill($t("carryNowP"), moving.done, moving.all)}</p>
        <progress value={moving.done} max={moving.all}></progress></div></div>{/if}
      {#if product}
        <ProductPage {api} {net} {product} back={() => (product = null)}
          ordered={free => { product = null; view = "orders"; flash = $t(free ? "freeOrdered" : "ordered"); }}
          openShop={k => { ownShop = ownShop && k === shopFilter; shopFilter = k; product = null; view = "discover"; }}
          open={p => (product = p)}
          search={q => { query = q; shopFilter = ""; product = null; view = "discover"; }}
          edit={() => go("editshop")} stats={() => go("stats")} viewCart={() => go("cart")} />
      {:else if view === "discover"}
        {#if shopFilter}
          <ShopPage {api} shopKey={shopFilter} open={p => (product = p)} back={() => { if (ownShop) go("dash"); else shopFilter = ""; }} edit={() => go("editshop")} add={() => go("shop")} />
        {:else}
          <Discover {api} {query} open={p => (product = p)} />
        {/if}
      {:else if view === "dash"}
        <Dashboard {api} {go} />
      {:else if view === "editshop" || view === "set-shop" || view === "set-info" || view === "set-policies" || view === "fin-pay" || view === "mk-sales"}
        {#if view === "mk-sales"}<Promos {api} nav={v => go(v)} />{/if}
        {#key view}<MyShop {api} mode="edit" part={({ "set-shop": "basics", "set-info": "info", "set-policies": "policies", "fin-pay": "pay", "mk-sales": "sales" } as const)[view as "set-shop"] ?? "all"} saved={() => (myStore = null)} />{/key}
      {:else if view === "set-options"}
        <OptionsPage {api} {net} change={n => (net = n)} close={() => go("dash")} saved={() => (myStore = null)} />
      {:else if view === "set-team"}
        <Team {api} go={v => go(v)} />
      {:else if view === "helping"}
        <Helping {api} />
      {:else if view === "set-shipping" || view === "set-ai"}
        <Settings {api} {net} change={n => (net = n)} close={() => go("dash")} part={view === "set-ai" ? "ai" : "shipping"} />
      {:else if view === "finances" || view === "fin-account" || view === "fin-statements"}
        {#key view}<Finances {api} part={view === "fin-statements" ? "statements" : "account"} go={v => go(v)} />{/key}
      {:else if view === "shop"}
        <MyShop {api} filter={sideSearch} editShop={() => go("dash")} nav={v => go(v)} saved={() => (myStore = null)} />
      {:else if view === "stats" || view === "service"}
        {#key view}<Stats {api} part={view === "service" ? "service" : "traffic"} />{/key}
      {:else if view === "msgs" || view === "reports" || view === "help"}
        <Extra {api} page={view} go={v => go(v)} />
      {:else if view === "apps"}
        <Apps go={v => go(v)} />
      {:else if view === "mk-social"}
        <Social {api} />
      {:else if view === "visibility"}
        <Visibility {api} go={v => go(v)} />
      {:else if view === "marketing" || view === "mk-show"}
        {#key view}<Extra {api} page="marketing" part={view === "mk-show" ? "showcase" : ""} go={v => go(v)} />{/key}
      {:else if view === "favs"}
        <Favorites {api} open={p => (product = p)} openShop={k => { ownShop = false; shopFilter = k; view = "discover"; }} />
      {:else if view === "cart"}
        <Cart {api} open={p => (product = p)} done={() => { view = "orders"; flash = $t("ordered"); }} />
      {:else if view === "orders"}
        <Orders {api} open={p => (product = p)} />
      {:else if view === "sales"}
        <Sales {api} {net} />
      {:else}
        <Settings {api} {net} change={n => (net = n)} close={() => go("dash")} />
      {/if}
    {/if}
  </main>
</div>
{#if !$answered || $clientStore.error}<Opening failed={$clientStore.error ? "Holochain: " + $clientStore.error.message : ""} />{/if}
<div class="savedtoast" role="status" aria-live="polite">{#if $toast}<span>✓ {$t("savedOk")}</span>{/if}</div>
{#if !inManager}<Footer go={(v: View) => { shopFilter = ""; go(v); }} />{/if}

<style>
  header { position: sticky; top: 0; z-index: 5; background: var(--bg); border-bottom: 1px solid var(--line); }
  .top { display: flex; align-items: center; gap: 12px; padding: 12px max(16px, 2.4vw); }
  .logo { all: unset; cursor: pointer; flex: none; }
  .logo img { display: block; height: 36px; width: auto; filter: none; }
  .logo:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; }
  .search { flex: 1; max-width: 680px; margin: 0 auto; display: flex; border: 1.5px solid var(--ink); border-radius: 999px; overflow: hidden; min-height: 46px; }
  .search.gap { border: 0; min-height: 0; }
  .search input { border: 0; border-radius: 0; padding: 0 18px; background: transparent; }
  .search input:focus { outline: 0; }
  .search button { border: 0; background: #ff5b1f; color: #fff; width: 52px; border-radius: 999px; margin: 3px; cursor: pointer; display: grid; place-items: center; }
  .ico { flex: none; width: 44px; height: 44px; border-radius: 999px; border: 0; background: none; color: var(--ink); cursor: pointer; display: grid; place-items: center; }
  .ico:hover, .ico.on { background: var(--card); }
  .cartico { position: relative; }
  .badge { position: absolute; top: 2px; right: 0; min-width: 18px; height: 18px; border-radius: 9px; background: #ff5b1f; color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; padding: 0 4px; }
  .body { padding: 28px max(16px, 2.4vw) 64px; }
  .body.mgr { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0; padding: 0; min-height: calc(var(--fullh, 100vh) - 71px); }
  .mgr main { padding: 36px clamp(20px, 4vw, 64px) 64px; }
  /* Dark menu in both themes (Dec 31, modern Shop Manager): colours are set again for everything inside it. */
  .side { --side: #111113; --bg: #111113; --ink: #e9e8e4; --soft: #8d8c88; --line: #26272b; --hover: #1f2024; --blue: #8fa8ff; color: var(--ink); }
  .side .nb { font-style: normal; margin-left: auto; font-size: 12px; font-weight: 700; background: #ff5b1f; color: #fff; border-radius: 99px; padding: 1px 8px; }
  .side.closed .nb { display: none; }
  .side .ssearch { border: 1px solid var(--line); background: #1a1b1e; margin: 0 2px 10px; }
  .side .ssearch input { color: var(--ink); }
  .side .ssearch input::placeholder { color: var(--soft); }
  .side button.on { box-shadow: inset 3px 0 0 #ff5b1f; color: #fff; }
  .side .av { background: #2c5fd0 !important; color: #fff; }
  .side { background: var(--side); border-right: 1px solid var(--line); padding: 22px 12px; display: flex; flex-direction: column; gap: 2px; position: sticky; top: 71px; align-self: start; height: calc(var(--fullh, 100vh) - 71px); overflow-y: auto; }
  .side .sh { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; margin: 0 4px 10px 12px; }
  .side h2 { font-size: 24px; font-weight: 600; margin: 0; letter-spacing: -.02em; line-height: 1.2; }
  .side .burger { all: unset; cursor: pointer; padding: 6px; border-radius: 8px; display: grid; place-items: center; }
  .side .burger:hover { background: var(--hover); }
  .side { width: 290px; box-sizing: border-box; }
  .side.closed { width: 64px; }
  .side.closed h2 { display: none; }
  .ssearch { display: flex; align-items: center; gap: 14px; padding: 6px 14px; border-radius: 10px; }
  .ssearch input { border: 0; background: transparent; padding: 6px 0; font-size: 16px; min-height: 0; }
  .ssearch input:focus { outline: 0; }
  .ssearch:focus-within { background: var(--hover); }
  .side button:not(.burger) { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 16px; padding: 10px 14px; border-radius: 10px; font-size: 16px; color: var(--ink); }
  .side button:not(.burger):hover { background: var(--hover); }
  .side .morebtn { color: var(--soft) !important; margin-top: 6px; border-top: 1px solid var(--line); border-radius: 0 !important; padding-top: 14px !important; }
  .side .chev { margin-left: auto; font-size: 13px; color: var(--soft); }
  .side .kid.kid { all: unset; box-sizing: border-box; cursor: pointer; display: block; padding: 8px 14px 8px 52px; border-radius: 10px; font-size: 15px; color: var(--ink); }
  .side .kid:hover { background: var(--hover); }
  .side .kid.on { background: var(--hover); font-weight: 600; }
  .side.closed .kid, .side.closed .chev, .side.closed .lbl { display: none; }
  .side.closed { padding: 22px 8px; }
  .side.closed .sh { margin: 0 0 10px; justify-content: center; }
  .side.closed button:not(.burger) { justify-content: center; padding: 11px 0; }
  .side button.on { background: var(--hover); font-weight: 700; }
  .side button:focus-visible, .side .burger:focus-visible { outline: 3px solid var(--blue); }
  .side h3 { font-size: 15px; font-weight: 700; margin: 22px 14px 6px; color: var(--soft); }
  .side .ch { width: 22px; height: 22px; flex: none; border-radius: 4px; background: var(--ink); color: var(--bg); display: grid; place-items: center; font-size: 13px; font-weight: 700; }
  .side .ch.lt { background: var(--line); color: var(--ink); }
  .side .two { display: flex; flex-direction: column; line-height: 1.3; flex: 1; }
  .side .two small { color: var(--soft); font-size: 14px; }
  .side .pen { font-size: 18px; }
  .side .me { margin-top: auto; padding: 18px 10px 4px; display: flex; align-items: center; gap: 12px; border-top: 1px solid var(--line); }
  .side .av { width: 44px; height: 44px; border-radius: 50%; overflow: hidden; background: #ddd9d0; display: grid; place-items: center; font-weight: 700; flex: none; }
  .side .av img { width: 100%; height: 100%; object-fit: cover; }
  .flash { background: var(--okbg); color: var(--oktx); padding: 12px 16px; border-radius: 12px; }
  @media (max-width: 860px) {
    .body.mgr { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
    .side { position: static; height: auto; flex-direction: row; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--line); padding: 8px 12px; }
    .side .sh, .side h3, .side .me, .ssearch { display: none; }
    .side { width: auto; }
    .side button:not(.burger) { white-space: nowrap; padding: 9px 12px; }
    .mgr main { padding: 24px 16px 64px; }
  }
  @media (max-width: 640px) { .top { flex-wrap: wrap; gap: 6px 0; } .top .logo { margin-right: auto; } .top .ico { width: 44px; min-width: 0; padding-inline: 0; } .search { order: 3; flex-basis: 100%; max-width: none; } .search.gap { display: none; } }
  .savedtoast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 1000; pointer-events: none; }
  .savedtoast span { display: inline-block; background: #1e6b34; color: #fff; font-weight: 700; padding: 12px 22px; border-radius: 999px; box-shadow: 0 6px 24px rgba(0,0,0,.25); animation: tin .2s ease-out; }
  @keyframes tin { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
  .moving { position: fixed; inset: 0; z-index: 90; background: var(--bg, #fff); display: grid; place-items: center; text-align: center; padding: 24px; }
  .moving > div { max-width: 460px; } .moving progress { width: 100%; height: 14px; accent-color: #ff5a1f; margin-top: 10px; }
</style>
