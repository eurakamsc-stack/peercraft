<script lang="ts">
  import { itemSale, loadItemSales } from "../lib/itemsale";
  loadItemSales();
  import { showPrice } from "../lib/fx";
  // A seller's shop page, laid out the same way for every shop (like Etsy):
  // banner, shop header, tabs, the seller's own sections and featured items.
  import type { Api, Item, Product, Review, Store } from "../lib/api";
  import { b64, isPhysical, saleFor, saleNow, sameHash, stockFor } from "../lib/api";
  import { countryName } from "../lib/countries";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf } from "../lib/more";
  import Heart from "./Heart.svelte";
  import { followedShops, toggle } from "../lib/favs";
  import { loadLook, PLACES, textOn, type Look } from "../lib/look";
  import LookBanner from "./LookBanner.svelte";
  import { trustOf, type Trust } from "../lib/trust";
  import { shopHearts } from "../lib/shopstats";
  import { annAtOf, faqOf, sortReviews, type RevSort } from "../lib/shopfaq";
  import Faqs from "./Faqs.svelte";
  import RevSortMenu from "./RevSortMenu.svelte";
  import AboutExtras from "./AboutExtras.svelte";

  let { api, shopKey, open, back, edit = () => {}, add = () => {}, lookOverride = null, storeOverride = null, onedit = null }: {
    api: Api; shopKey: string; open: (p: Item<Product>) => void; back: () => void; edit?: () => void; add?: () => void;
    /** Settings preview: show this (unsaved) look instead of the saved one. */
    lookOverride?: Look | null;
    /** Settings preview: show these (unsaved) shop details. */
    storeOverride?: Store | null;
    /** Shop home editor: show pencil buttons; called with the part to edit. */
    onedit?: ((part: "banner" | "head" | "announce" | "featured" | "about" | "sections") => void) | null;
  } = $props();
  let ed = $derived(!!onedit);

  let raw = $state<Item<Store> | null>(null);
  // Unsaved changes from the settings editor are shown on top of the saved shop.
  let store = $derived(raw && storeOverride ? { ...raw, value: { ...raw.value, ...storeOverride } } : raw);
  let products: Item<Product>[] = $state([]);
  let reviews: Item<Review>[] = $state([]);
  let loaded = $state(false);
  let tab = $state<"items" | "reviews" | "about" | "policies">("items");
  let section = $state("");
  let q = $state("");
  let asking = $state(false);
  let question = $state("");
  let sent = $state(false);
  let msg = $state("");
  let sort = $state<"new" | "pop" | "rev" | "old" | "low" | "high">("new");
  // "More filters" side panel: what is applied (sf) and what the open panel shows (draft).
  type SF = { free?: boolean; sale?: boolean; pers?: boolean; rev4?: boolean; stock?: boolean; kind?: "" | "physical" | "digital"; min?: string; max?: string };
  let sf = $state<SF>({});
  let draft = $state<SF>({});
  let fOpen = $state(false);
  let page = $state(0);
  const PER = 28;
  let look = $state<Look | null>(null);
  let stats = $state<{ opened_at: number; sales: number; more: boolean } | null>(null);

  let trust = $state<Trust | null>(null);
  let hearts = $state(0);
  let revBy = $state<RevSort>("sug");

  async function load() {
    const found = (await api.allStores()).find(s => s.key === shopKey) ?? null;
    const st = found ? (await api.getStore(found.hash)) ?? found : null;
    raw = st;
    if (st) {
      trustOf(api, found ? { ...st, hash: found.hash } : st).then(x => (trust = x)).catch(() => {});
      products = (await api.productsForStore(st.hash)).sort((a, b) => b.time - a.time);
      reviews = (await Promise.all(products.map(p => api.reviewsForProduct(p.hash).catch(() => [])))).flat().sort((a, b) => b.time - a.time);
      stats = await api.storeStats(found?.hash ?? st.hash);
    }
    loaded = true;
  }
  $effect(() => { shopKey; loaded = false; stats = null; trust = null; hearts = 0; sf = {}; fOpen = false; section = ""; tab = "items"; page = 0; revN = 10; opened = {}; look = null; load(); { const k = shopKey; shopHearts(k).then(n => { if (k === shopKey) hearts = n; }); } loadLook(shopKey).then(l => { if (!lookOverride) look = l; }); });
  $effect(() => { if (lookOverride) look = lookOverride; });
  $effect(() => { section; q; sort; sf; page = 0; });

  let mine = $derived(!!store && sameHash(store.author, api.me()));
  let sections = $derived((store?.value.sections ?? []).map(name => ({ name, n: products.filter(p => p.value.section === name).length })).filter(s => s.n > 0));
  let filtered = $derived(products.filter(p =>
    (!section || p.value.section === section) && passes(p, sf) &&
    (!q.trim() || (p.value.title + " " + $titleOf(p.value) + " " + p.value.description).toLowerCase().includes(q.trim().toLowerCase()))));
  const num = (p: Product) => Number(p.price_fiat || p.price_hot || 0);
  /** Popularity: sum of review stars (so many good reviews rank first), featured items as a tie-break. */
  let score = $derived.by(() => {
    const m = new Map<string, number>();
    for (const r of reviews) { const k = b64(r.value.product_hash); m.set(k, (m.get(k) ?? 0) + r.value.rating); }
    return m;
  });
  /** Average stars and number of reviews of each listing. */
  let rated = $derived.by(() => {
    const m = new Map<string, { sum: number; n: number }>();
    for (const r of reviews) { const k = b64(r.value.product_hash), x = m.get(k) ?? { sum: 0, n: 0 }; x.sum += r.value.rating; x.n++; m.set(k, x); }
    return m;
  });
  const avgOf = (p: Item<Product>) => { const x = rated.get(b64(p.hash)); return x ? x.sum / x.n : 0; };
  const nOf = (p: Item<Product>) => rated.get(b64(p.hash))?.n ?? 0;
  const amount = (v?: string) => { const n = parseFloat((v ?? "").replace(",", ".")); return isFinite(n) ? n : null; };
  function passes(p: Item<Product>, f: SF): boolean {
    const v = p.value;
    if (f.free && !(isPhysical(v) && v.price_fiat && Number(v.shipping_fiat || 0) === 0)) return false;
    if (f.sale && !saleFor(store?.value, v) && !$itemSale(p.key, v)) return false;
    if (f.pers && !v.personalization) return false;
    if (f.rev4 && !(nOf(p) && avgOf(p) >= 4)) return false;
    if (f.stock && stockFor(v) === 0) return false;
    if (f.kind && (f.kind === "physical") !== isPhysical(v)) return false;
    const lo = amount(f.min), hi = amount(f.max);
    if ((lo != null || hi != null) && !v.price_fiat) return false;
    if (lo != null && num(v) < lo) return false;
    if (hi != null && num(v) > hi) return false;
    return true;
  }
  let nOn = $derived([sf.free, sf.sale, sf.pers, sf.rev4, sf.stock, sf.kind, sf.min || sf.max].filter(Boolean).length);
  let draftCount = $derived(products.filter(p => (!section || p.value.section === section) && passes(p, draft)).length);
  let hasDigital = $derived(products.some(p => !isPhysical(p.value)) && products.some(p => isPhysical(p.value)));
  function openFilters() { draft = { ...sf }; fOpen = true; }
  function applyFilters() { sf = { ...draft }; fOpen = false; }
  const pop = (p: Item<Product>) => (score.get(b64(p.hash)) ?? 0) * 10 + (p.value.featured ? 1 : 0);
  let sorted = $derived([...filtered].sort((a, b) =>
    sort === "old" ? a.time - b.time : sort === "low" ? num(a.value) - num(b.value) : sort === "high" ? num(b.value) - num(a.value)
    : sort === "pop" ? pop(b) - pop(a) || b.time - a.time
    : sort === "rev" ? (nOf(b) ? avgOf(b) : -1) - (nOf(a) ? avgOf(a) : -1) || nOf(b) - nOf(a) || b.time - a.time : b.time - a.time));
  let pages = $derived(Math.max(1, Math.ceil(sorted.length / PER)));
  let shown = $derived(sorted.slice(page * PER, page * PER + PER));
  function goPage(n: number) { page = n; document.querySelector(".shopbody")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
  // Featured area: sections the seller chose (shop look), then starred listings.
  type Feat = { kind: "p"; p: Item<Product> } | { kind: "s"; name: string; n: number; cover?: Item<Product> };
  let mixed = $derived(look?.featured.layout === "mixed");
  let featured = $derived.by((): Feat[] => {
    if (section || q.trim() || nOn) return [];
    const secs: Feat[] = (look?.featured.items ?? []).filter(x => x.startsWith("s:")).map(x => x.slice(2))
      .map(name => ({ name, list: products.filter(p => p.value.section === name) })).filter(x => x.list.length)
      .map(x => ({ kind: "s" as const, name: x.name, n: x.list.length, cover: x.list.find(p => p.value.cover_image) ?? x.list[0] }));
    const stars: Feat[] = products.filter(p => p.value.featured).map(p => ({ kind: "p" as const, p }));
    return [...secs, ...stars].slice(0, mixed ? 5 : 4);
  });
  function follow(link: string) {
    if (link.startsWith("s:")) { section = link.slice(2); document.querySelector(".shopbody")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if (link.startsWith("p:")) { const p = products.find(x => x.key === link.slice(2)); if (p) open(p); }
  }
  let places = $derived(PLACES.filter(([k]) => look?.links?.[k]).map(([k, n]) => [n || $t("plSite"), look!.links![k]] as const));
  let themed = $derived(look?.color ? `--sc:${look.color};--sct:${textOn(look.color)}` : "");
  let avg = $derived(reviews.length ? reviews.reduce((s, r) => s + r.value.rating, 0) / reviews.length : 0);
  let since = $derived(store ? new Date(store.time).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "");
  /** "2 months", "1.5 years": how long the shop has been open (the network's own day). */
  let openFor = $derived.by(() => {
    if (!stats) return "";
    const days = Math.max(1, Math.floor((Date.now() - stats.opened_at) / 864e5));
    const [v, unit] = days < 31 ? [days, "day"] : days < 365 ? [Math.floor(days / 30.44), "month"] : [Math.floor(days / 365.25 * 10) / 10, "year"];
    try { return new Intl.NumberFormat(undefined, { style: "unit", unit, unitDisplay: "long", maximumFractionDigits: 1 }).format(v); } catch { return `${v} ${unit}`; }
  });

  function price(p: Product) {
    const cur = store?.value.currency;
    if (p.price_fiat && cur) { return $showPrice(p.price_fiat, cur); }
    return `${p.price_hot} HOT`;
  }

  // One long page: the bar stays on top while scrolling, in the shop's colour, and marks the part being read.
  let root = $state<HTMLElement | null>(null), bar = $state<HTMLElement | null>(null);
  let stuck = $state(false), revN = $state(10), opened = $state<Record<string, boolean>>({});
  const part = (k: string) => root?.querySelector<HTMLElement>(`[data-sec="${k}"]`);
  function jump(k: string) { part(k)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  function spy() {
    if (!bar) return;
    stuck = !ed && bar.getBoundingClientRect().top <= 0 && scrollY > 0;
    let at: typeof tab = "items";
    for (const k of ["reviews", "about", "policies"] as const) { const el = part(k); if (el && el.getBoundingClientRect().top < bar.offsetHeight + 120) at = k; }
    tab = at;
  }
  // The app's own top bar scrolls away on a shop page, so that only the shop's bar stays.
  $effect(() => {
    if (ed) return;
    document.body.classList.add("inshop"); addEventListener("scroll", spy, { passive: true });
    return () => { document.body.classList.remove("inshop"); removeEventListener("scroll", spy); };
  });
  let onSale = $derived(products.filter(p => saleFor(store?.value, p.value) || $itemSale(p.key, p.value)).length);
  const money = (v: string) => $showPrice(v, store?.value.currency || "USD");
  let pays = $derived([...(store?.value.card_link ? ["Visa", "Mastercard"] : []), ...(store?.value.paypal_me ? ["PayPal"] : []), ...(store?.value.wallet_address ? ["HOT"] : [])]);
  let ships = $derived([Number(store?.value.free_ship_over) > 0 ? fill($t("spFreeOver"), money(store!.value.free_ship_over!)) : "", ...(store?.value.ship_upgrades ?? []).map(u => `${u.name}: ${money(u.price)}`),
    Number(store?.value.gift_wrap_price) > 0 ? fill($t("spWrap"), money(store!.value.gift_wrap_price!)) : ""].filter(Boolean));

  async function ask() {
    msg = "";
    try { await api.sendMessage(store!.author, question.trim(), store!.hash); sent = true; question = ""; asking = false; }
    catch (e: any) { msg = e?.message ?? String(e); }
  }
</script>

{#if !loaded}{#if !ed}<button class="link" onclick={back}>← {$t("back")}</button>{/if}<p class="muted">…</p>
{:else if !store}{#if !ed}<button class="link" onclick={back}>← {$t("back")}</button>{/if}<div class="empty">{$t("noMatch")}</div>
{:else}
{@const hasBan = !!((look && look.banner.kind !== "one" && look.banner.images.length) || store.value.banner?.startsWith("data:image/"))}
<div class="sp" class:has={!!themed} class:ban={hasBan} style={themed} bind:this={root}>
  {#if !ed}<button class="backb" onclick={back}>← {$t("back")}</button>{/if}
  {#if hasBan}
    <div class="banner"><LookBanner {look} storeId={shopKey} fallback={store.value.banner?.startsWith("data:image/") ? store.value.banner : ""} onlink={follow} />
      {#if ed}<button class="editb" onclick={() => onedit?.("banner")}>✎ {$t("edit")}</button>{:else if mine}<button class="editb" onclick={edit}>✎ {$t("editShop")}</button>{/if}</div>
  {:else if ed}
    <button class="banner addban" onclick={() => onedit?.("banner")}>+ {$t("banner")}</button>
  {/if}

  <header class="band"><div class="sw shead">
    <div class="slogo">{#if store.value.logo?.startsWith("data:image/")}<img src={store.value.logo} alt="" />{:else}{store.value.name.charAt(0).toUpperCase()}{/if}
      {#if ed}<button class="pen" title={$t("logo")} aria-label={$t("logo")} onclick={() => onedit?.("head")}>✎</button>{/if}</div>
    <div class="who">
      <h1>{store.value.name}{#if ed} <button class="pen inl" aria-label={$t("edit")} onclick={() => onedit?.("head")}>✎ {$t("edit")}</button>{/if}</h1>
      {#if store.value.tagline}<p>{store.value.tagline}</p>{/if}
      {#if store.value.location}<p>{store.value.location}</p>{/if}
      <p class="stats">
        {#if reviews.length}<span><b>★ {avg.toFixed(1)}</b> ({reviews.length})</span>{/if}
        {#if stats}
          <span>{fill($t(stats.sales === 1 ? "nSale1" : "nSales"), `${stats.sales}${stats.more ? "+" : ""}`)}</span>
          <span>{fill($t("onPeerCraftFor"), openFor)}</span>
        {:else}
          <span>{fill($t("nItems"), products.length)}</span>
          <span>{fill($t("onPeerCraftSince"), since)}</span>
        {/if}
        {#if trust?.reply}<span title={$t("trNote")}>💬 {$t(trust.reply === "h" ? "trReplyH" : "trReplyD")}</span>{/if}
        {#if trust?.ship}<span title={$t("trNote")}>📦 {$t("trShip")}</span>{/if}
      </p>
    </div>
    <div class="acts">
      {#if ed}{:else if mine}{#if !hasBan}<button class="pillb" onclick={edit}>✎ {$t("editShop")}</button>{/if}
      {:else}<button class="pillb" onclick={() => (asking = !asking)}><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 4h18v13H11l-5 4v-4H3z" /></svg>{$t("contact")}</button>
        <button class="pillb" aria-pressed={$followedShops.includes(store.key)} onclick={() => toggle(followedShops, store!.key)}><svg width="20" height="20" viewBox="0 0 24 24" fill={$followedShops.includes(store.key) ? "currentColor" : "none"} stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.7-7.5 10.1-7.5 10.1z" /></svg>{$t($followedShops.includes(store.key) ? "following" : "follow")}</button>{/if}
    </div>
  </div></header>

  <nav class="bar" class:stuck bind:this={bar}><div class="sw">
    <div class="tabs">
      {#each [["items", "items"], ["reviews", "reviews"], ["about", "aboutTab"], ["policies", "policiesTab"]] as [k, label]}
        <button aria-current={tab === k} onclick={() => jump(k)}>{$t(label as any)}</button>
      {/each}
    </div>
    <div class="ssearch"><input type="search" bind:value={q} placeholder={fill($t("searchShopN"), products.length)} aria-label={$t("search")} />
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="m21 21-6-6" /></svg></div>
  </div></nav>

  {#if asking || sent || msg || store.value.vacation || saleNow(store.value)}<div class="sw notes">
    {#if asking}
      <div class="askbox">
        <textarea rows="3" bind:value={question} maxlength="2000" placeholder={$t("askPh")}></textarea>
        <button class="btn" onclick={ask} disabled={!question.trim()}>{$t("send")}</button>
      </div>
    {/if}
    {#if sent}<p class="ok">{$t("msgSent")}</p>{/if}
    {#if msg}<p class="err">{msg}</p>{/if}
    {#if store.value.vacation}<div class="announce vac"><b>{$t("vacationBadge")}</b>{#if store.value.vacation_note}<br />{store.value.vacation_note}{/if}</div>{/if}
    {#if saleNow(store.value)}<div class="announce salebar">{fill($t("salePct"), saleNow(store.value))}{#if store.value.sale_until} · {fill($t("saleEnds"), new Date(store.value.sale_until).toLocaleDateString(undefined, { day: "numeric", month: "long" }))}{/if}{#if store.value.sale_countries?.length} · {store.value.sale_countries.map(countryName).join(", ")}{/if}</div>{/if}
  </div>{/if}

  <section class="sw body shopbody" data-sec="items">
    <aside>
      <ul class="secs">
        <li><button class:on={!section && !sf.sale} onclick={() => { section = ""; if (sf.sale) sf = { ...sf, sale: false }; }}><span>{$t("all")}</span><span>{products.length}</span></button></li>
        {#if onSale}<li><button class:on={!section && !!sf.sale} onclick={() => { section = ""; sf = sf.sale ? {} : { sale: true }; }}><span>{$t("spSale")}</span><span>{onSale}</span></button></li>{/if}
        {#each sections as s}
          <li><button class:on={section === s.name} onclick={() => (section = s.name)}><span>{s.name}</span><span>{s.n}</span></button></li>
        {/each}
      </ul>
      {#if ed}<button class="pen inl" onclick={() => onedit?.("sections")}>✎ {$t("sections")}</button>
      {:else if !mine}<button class="sideb" onclick={() => { asking = true; root?.scrollIntoView({ behavior: "smooth" }); }}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 4h18v13H11l-5 4v-4H3z" /></svg>{$t("contactSeller")}</button>{/if}
      {#if stats}<p class="facts">{fill($t(stats.sales === 1 ? "nSale1" : "nSales"), `${stats.sales}${stats.more ? "+" : ""}`)}</p>{/if}
    </aside>
    <div>
      <div class="shbar">
        <h2>{#if featured.length || ed}{$t("featured")}{#if ed} <button class="pen inl" onclick={() => onedit?.("featured")}>✎ {$t("edit")}</button>{/if}{:else}{section || $t("allItems")} <span class="muted n">({filtered.length})</span>{/if}</h2>
        <div class="ssort"><label>{$t("sortBy")}:
          <select bind:value={sort}>
            <option value="new">{$t("sortNew")}</option>
            <option value="pop">{$t("sortPopular")}</option>
            <option value="rev">{$t("sortRev")}</option>
            <option value="old">{$t("sortOld")}</option>
            <option value="low">{$t("sortPriceLow")}</option>
            <option value="high">{$t("sortPriceHigh")}</option>
          </select></label>
          <button class="fbtn" onclick={openFilters}>☰ {$t("sfMore")}{#if nOn} <b>{nOn}</b>{/if}</button></div>
      </div>
        {#if nOn}
          <div class="fchips">
            {#each [["free", "sfFree"], ["sale", "sfSale"], ["pers", "sfPers"], ["rev4", "sfRev4"], ["stock", "sfStock"]] as [k, l]}
              {#if sf[k as "free"]}<button class="fchip" onclick={() => (sf = { ...sf, [k]: false })}>{$t(l as any)} ×</button>{/if}
            {/each}
            {#if sf.kind}<button class="fchip" onclick={() => (sf = { ...sf, kind: "" })}>{$t(sf.kind === "physical" ? "handmadeItems" : "digitalItems")} ×</button>{/if}
            {#if sf.min || sf.max}<button class="fchip" onclick={() => (sf = { ...sf, min: "", max: "" })}>{sf.min || "0"} – {sf.max || "∞"} {store.value.currency ?? ""} ×</button>{/if}
            <button class="link" onclick={() => (sf = {})}>{$t("sfClear")}</button>
          </div>
        {/if}
        {#if featured.length || ed}
          {#if featured.length}<div class="grid feat n{featured.length}" class:mixed>
            {#each featured as f (f.kind === "p" ? f.p.key : "s:" + f.name)}
              {#if f.kind === "p"}
                <div class="cw"><Heart id={f.p.key} /><button class="card" onclick={() => open(f.p)}>
                  <div class="im"><Cover focus={focusOf(f.p.value)} src={f.p.value.cover_image} category={f.p.value.category} title={f.p.value.title} /></div>
                  <span class="title">{$titleOf(f.p.value)}</span><span class="price">{price(f.p.value)}{#if $itemSale(f.p.key, f.p.value)} <span class="isale">−{$itemSale(f.p.key, f.p.value)!.pct}%</span>{/if}</span>
                </button></div>
              {:else}
                <div class="cw"><button class="card" onclick={() => follow("s:" + f.name)}>
                  <div class="im">{#if f.cover}<Cover focus={focusOf(f.cover.value)} src={f.cover.value.cover_image} category={f.cover.value.category} title={f.name} />{/if}</div>
                  <span class="title"><b>{f.name}</b></span><span class="muted small">{fill($t("nItems"), f.n)}</span>
                </button></div>
              {/if}
            {/each}
          </div>{/if}
          <h3 class="allh">{$t("allItems")}</h3>
        {/if}
        {#if !products.length && mine && !ed}<div class="empty"><p>{$t("ownEmpty")}</p><button class="btn" onclick={add}>+ {$t("addListing")}</button></div>
        {:else if !filtered.length}<p class="muted">{$t("noMatch")}</p>{/if}
        <div class="grid items">
          {#each shown as p (p.key)}
            <div class="cw"><Heart id={p.key} /><button class="card" onclick={() => open(p)}>
              <div class="im"><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
              <span class="title">{$titleOf(p.value)}</span><span class="price">{price(p.value)}{#if $itemSale(p.key, p.value)} <span class="isale">−{$itemSale(p.key, p.value)!.pct}%</span>{/if}</span>
              {#if !isPhysical(p.value)}<span class="dtag">{$t("instant")}</span>{/if}
            </button></div>
          {/each}
        </div>
        {#if pages > 1}
          <nav class="pager">
            <button disabled={page === 0} onclick={() => goPage(page - 1)} aria-label="Previous">←</button>
            {#each Array(pages) as _, i}
              <button class:on={i === page} onclick={() => goPage(i)}>{i + 1}</button>
            {/each}
            <button disabled={page >= pages - 1} onclick={() => goPage(page + 1)} aria-label="Next">→</button>
          </nav>
        {/if}
    </div>
  </section>

  {#if store.value.announcement || ed}
    <section class="sw row line"><h2>{$t("announcement")}</h2><div>
      {#if store.value.announcement}{@render long("ann", store.value.announcement, 3)}{#if annAtOf(store.value)}<p class="muted small">{fill($t("ipUpd"), new Date(annAtOf(store.value)).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }))}</p>{/if}{#if ed} <button class="pen inl" onclick={() => onedit?.("announce")}>✎ {$t("edit")}</button>{/if}
      {:else}<button class="addann" onclick={() => onedit?.("announce")}>+ {$t("announcement")}</button>{/if}
    </div></section>
  {/if}

  <section class="sw row line" data-sec="reviews">
    <div><h2>{$t("reviews")}</h2>{#if reviews.length}<p class="avg">{avg.toFixed(1)} ★ <span>({reviews.length})</span></p><p class="small"><b>{$t("spAvg")}</b><br />{$t("spAvgP")}</p>{/if}</div>
    <div>
      {#if !reviews.length}<p class="muted">{$t("noReviews")}</p>{/if}
      {#if reviews.length > 1}<RevSortMenu bind:value={revBy} />{/if}
      {#each sortReviews(reviews, revBy).slice(0, revN) as r (r.key)}
        {@const rp = products.find(p => sameHash(p.hash, r.value.product_hash) || p.key === b64(r.value.product_hash))}
        <div class="rev"><span class="av"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4.5" /><path d="M3.5 21c.6-5 4-7 8.5-7s7.9 2 8.5 7z" /></svg></span>
          <div class="rb"><span class="small">{$t("spBuyer")} · {new Date(r.time).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</span>
            <span class="rst" role="img" aria-label="{r.value.rating} / 5">{"★".repeat(r.value.rating)}{"☆".repeat(5 - r.value.rating)}</span>
            {#if r.value.comment}<p>{r.value.comment}</p>{/if}
            {#if r.value.photos?.length}<div class="rphotos">{#each r.value.photos as ph}<img src={ph} alt="" loading="lazy" />{/each}</div>{/if}
            {#if rp}<button class="rp" onclick={() => open(rp)}><span class="im"><Cover focus={focusOf(rp.value)} src={rp.value.cover_image} category={rp.value.category} title={rp.value.title} /></span><span>{$titleOf(rp.value)}</span></button>{/if}
          </div></div>
      {/each}
      {#if reviews.length > revN}<button class="more" onclick={() => (revN += 10)}>{$t("spMore")}</button>{/if}
    </div>
  </section>

  <section class="band" data-sec="about"><div class="sw row">
    <div><h2>{fill($t("spAbout"), store.value.name)}</h2>
      {#if stats}<div class="nums"><div><span>{$t("spSales")}</span><b>{stats.sales}{stats.more ? "+" : ""}</b></div>{#if hearts}<div><span>{$t("spHearts")}</span><b>{hearts.toLocaleString()}</b></div>{/if}<div><span>{$t("spSince")}</span><b>{new Date(stats.opened_at).getFullYear()}</b></div></div>{/if}
      {#if ed}<button class="pen inl" onclick={() => onedit?.("about")}>✎ {$t("edit")}</button>{/if}</div>
    <div class="in">
      {#if store.value.tagline}<p>{store.value.tagline}</p>{/if}
      {#if store.value.description}{@render long("story", store.value.description, 8)}{/if}
      {#if look?.about}<AboutExtras about={look.about} storeId={shopKey} />{/if}
      {#if places.length}<p class="places">{#each places as [name, href]}<a {href} target="_blank" rel="noopener noreferrer">{name}</a>{/each}</p>{/if}
    </div>
  </div></section>

  <section class="sw row" data-sec="policies"><h2>{$t("policiesTab")}</h2>
    <dl class="pol">
      {#if pays.length}<div><dt>{$t("spPay")}</dt><dd class="pay">{#each pays as m}<span>{m}</span>{/each}</dd></div>{/if}
      {#if ships.length}<div><dt>{$t("spShip")}</dt><dd>{#each ships as x}{x}<br />{/each}</dd></div>{/if}
      <div><dt>{$t("spRules")}</dt><dd>{store.value.policies || $t("noPolicies")}</dd></div>
    </dl>
  </section>
  {#if faqOf(store.value).length}<section class="sw row line"><h2>{$t("ipFaq")}</h2><div class="faqs"><Faqs list={faqOf(store.value)} /></div></section>{/if}
</div>
{#snippet long(key: string, text: string, lines: number)}
  {@const cut = text.length > lines * 110 || text.split("\n").length > lines}
  <p class="long" class:clip={cut && !opened[key]} style="--clip:{lines * 1.6}em">{text}</p>
  {#if cut}<button class="more" aria-expanded={!!opened[key]} onclick={() => (opened[key] = !opened[key])}>{$t(opened[key] ? "spLess" : "spMore")}</button>{/if}
{/snippet}
{#if fOpen}
  <button class="fback" tabindex="-1" aria-label={$t("sfCancel")} onclick={() => (fOpen = false)}></button>
  <div class="fpanel" role="dialog" aria-modal="true" aria-label={$t("sfTitle")}>
    <div class="fhead"><h2>{$t("sfTitle")}</h2><button class="link fx" aria-label={$t("sfCancel")} onclick={() => (fOpen = false)}>×</button></div>
    <div class="fbody">
      <fieldset><legend>{$t("sfOffers")}</legend>
        <label class="ck"><input type="checkbox" bind:checked={draft.free} /> {$t("sfFree")}</label>
        <label class="ck"><input type="checkbox" bind:checked={draft.sale} /> {$t("sfSale")}</label>
        <label class="ck"><input type="checkbox" bind:checked={draft.pers} /> {$t("sfPers")}</label>
      </fieldset>
      {#if reviews.length}<fieldset><legend>{$t("sfReviews")}</legend><label class="ck"><input type="checkbox" bind:checked={draft.rev4} /> ★ {$t("sfRev4")}</label></fieldset>{/if}
      {#if products.some(p => stockFor(p.value) === 0)}<fieldset><legend>{$t("sfAvail")}</legend><label class="ck"><input type="checkbox" bind:checked={draft.stock} /> {$t("sfStock")}</label></fieldset>{/if}
      {#if hasDigital}
        <fieldset><legend>{$t("itemType")}</legend>
          {#each [["", "sfAnyType"], ["physical", "handmadeItems"], ["digital", "digitalItems"]] as [k, l]}
            <label class="ck"><input type="radio" name="sfkind" value={k} checked={(draft.kind ?? "") === k} onchange={() => (draft.kind = k as SF["kind"])} /> {$t(l as any)}</label>
          {/each}
        </fieldset>
      {/if}
      <fieldset><legend>{$t("priceRange")} ({store?.value.currency ?? ""})</legend>
        <div class="minmax"><input inputmode="decimal" placeholder={$t("min")} aria-label={$t("min")} bind:value={draft.min} /><span>–</span><input inputmode="decimal" placeholder={$t("max")} aria-label={$t("max")} bind:value={draft.max} /></div>
      </fieldset>
    </div>
    <div class="ffoot"><button class="link" onclick={() => (draft = {})}>{$t("sfClear")}</button><button class="ghost" onclick={() => (fOpen = false)}>{$t("sfCancel")}</button><button class="btn" onclick={applyFilters}>{fill($t("sfApply"), draftCount)}</button></div>
  </div>
{/if}
{/if}

<style>
  /* Sizes follow the page's own width (container), so the small preview in Settings looks right too. */
  .sp { --band: var(--card); --bandt: var(--ink); --soft2: var(--hover); container-type: inline-size; position: relative; background: color-mix(in srgb, var(--card) 35%, var(--bg));
    margin: var(--up, -28px) var(--bleed, calc(-1 * max(16px, 2.4vw))) var(--down, -64px); }
  .sp.has { --band: var(--sc); --bandt: var(--sct); }
  :global(html), :global(body) { overflow-x: clip; }
  :global(body.inshop header:not(.band)) { position: relative; border-bottom: 0; }
  :global(body.inshop footer) { margin-top: 0; }
  .sw { max-width: 1424px; margin: 0 auto; padding-inline: clamp(14px, 2.5cqw, 36px); box-sizing: border-box; }
  .backb { position: absolute; z-index: 4; top: 12px; left: 14px; border: 0; border-radius: 999px; background: #fffd; color: #222; padding: 8px 14px; font: inherit; font-size: 14px; font-weight: 700; cursor: pointer; box-shadow: 0 1px 6px #0003; }
  .sp:not(.ban) .backb { position: static; margin: 12px 14px; }
  .banner { position: relative; overflow: hidden; background: var(--card); }
  .banner :global(.lb:not(.small)) { height: auto; aspect-ratio: 4 / 1; max-height: 476px; width: 100%; }
  .addban { all: unset; box-sizing: border-box; display: grid; place-items: center; width: 100%; height: 160px; cursor: pointer; font-weight: 700; color: var(--soft); border-bottom: 2px dashed var(--line); }
  .addban:hover, .addann:hover { color: var(--ink); }
  .addann { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer; color: var(--soft); border: 2px dashed var(--line); border-radius: 12px; padding: 12px 16px; }
  .pen { position: absolute; right: 4px; bottom: 4px; border: 0; border-radius: 999px; background: #fff; color: #222; box-shadow: 0 2px 8px #0003; width: 30px; height: 30px; cursor: pointer; font-size: 14px; }
  .pen.inl { position: static; width: auto; height: auto; padding: 5px 12px; font-size: 13px; font-weight: 700; vertical-align: middle; margin-left: 8px; }
  .editb { position: absolute; z-index: 3; right: 16px; bottom: 16px; border: 0; border-radius: 999px; background: #222; color: #fff; padding: 10px 18px; font-weight: 700; cursor: pointer; }
  .band { background: var(--band); color: var(--bandt); }
  header.band { position: static; border: 0; }
  .shead { display: flex; align-items: center; gap: 16px; padding-block: 12px; }
  .slogo { position: relative; width: 76px; height: 76px; flex: none; border-radius: 8px; overflow: hidden; background: #f4efe9; color: #111; display: grid; place-items: center; font-size: 32px; font-weight: 700; }
  .slogo img { width: 100%; height: 100%; object-fit: cover; }
  .who { flex: 1; min-width: 0; } .who h1 { margin: 0; font-size: 24px; line-height: 1.25; } .who p { margin: 0; font-size: 14px; line-height: 1.35; }
  .who .stats { display: flex; flex-wrap: wrap; margin-top: 2px; font-size: 17px; }
  .stats span { padding: 0 14px; border-left: 1px solid color-mix(in srgb, currentColor 45%, transparent); line-height: 1.3; } .stats span:first-child { padding-left: 0; border-left: 0; }
  .acts { display: flex; gap: 12px; flex: none; }
  .pillb { display: inline-flex; align-items: center; gap: 8px; min-height: 48px; padding: 0 20px; border: 1px solid currentColor; border-radius: 999px; background: transparent; color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  .pillb:hover { background: color-mix(in srgb, currentColor 12%, transparent); }
  .bar { position: sticky; top: var(--bartop, 0); z-index: 4; background: var(--bg); }
  .bar.stuck { background: var(--band); color: var(--bandt); box-shadow: 0 4px 18px #0002; }
  .bar .sw { display: flex; align-items: center; justify-content: space-between; gap: 24px; min-height: 90px; }
  .tabs { display: flex; gap: clamp(20px, 3.4cqw, 48px); overflow-x: auto; scrollbar-width: none; }
  .tabs button { flex: none; border: 0; background: none; color: inherit; font: inherit; font-size: 16px; padding: 12px 0 10px; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }
  .tabs button[aria-current="true"] { border-color: currentColor; }
  .tabs button:focus-visible, .secs button:focus-visible { outline: 3px solid var(--blue); outline-offset: -3px; }
  .ssearch { position: relative; flex: 0 1 420px; } .ssearch input { width: 100%; min-height: 48px; border: 0; border-radius: 999px; background: var(--hover); color: var(--ink); padding: 0 52px 0 18px; }
  .ssearch svg { position: absolute; right: 18px; top: 13px; pointer-events: none; color: var(--ink); }
  [data-sec] { scroll-margin-top: 89px; }
  .notes { padding-top: 16px; display: grid; gap: 10px; }
  .askbox { display: grid; gap: 8px; max-width: 520px; }
  .announce { background: var(--card); border-radius: 12px; padding: 12px 16px; white-space: pre-wrap; }
  .vac { background: var(--warnbg); } .salebar { background: var(--okbg); color: var(--oktx); font-weight: 600; }
  .body { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 24px; padding-block: 18px 48px; }
  .secs { list-style: none; margin: 0 0 36px; padding: 0; border-right: 2px solid var(--line); }
  .secs button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; gap: 10px; width: calc(100% + 2px); padding: 11px 12px 11px 0; border-right: 2px solid transparent; }
  .secs button:hover { text-decoration: underline; } .secs button.on { font-weight: 600; border-right-color: var(--ink); }
  .sideb { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; min-height: 42px; border: 1px solid var(--line); border-radius: 4px; background: var(--bg); color: var(--ink); font: inherit; font-weight: 700; font-size: 14px; cursor: pointer; }
  .facts { font-size: 14px; color: var(--soft); margin: 28px 0 0; }
  h2 { margin: 0; }
  .shbar { display: flex; align-items: center; justify-content: space-between; gap: 10px 24px; flex-wrap: wrap; min-height: 44px; margin-bottom: 14px; } .shbar h2 { font-size: 24px; }
  .shbar .n { font-size: 14px; font-weight: 400; } .allh { font-size: 20px; margin: 30px 0 14px; }
  .ssort { display: flex; gap: 6px 18px; align-items: center; } .ssort label { display: inline-flex; align-items: center; font-weight: 700; font-size: 15px; white-space: nowrap; }
  .ssort select { width: auto; border: 0; background-color: transparent; font: inherit; }
  .fbtn { border: 0; border-radius: 999px; background: transparent; color: inherit; padding: 10px 12px; font: inherit; font-size: 15px; font-weight: 700; cursor: pointer; } .fbtn:hover { background: var(--hover); }
  .grid { display: grid; gap: 22px 18px; } .grid.items { grid-template-columns: repeat(4, minmax(0, 1fr)); margin-bottom: 30px; }
  .grid.feat { grid-template-columns: repeat(4, minmax(0, 1fr)); } .grid.feat.mixed { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  .grid.feat.mixed > * { grid-column: span 2; } .grid.feat.mixed > :nth-child(-n+2), .grid.feat.mixed.n4 > *, .grid.feat.mixed.n3 > * { grid-column: span 3; } .grid.feat.mixed.n3 > :first-child { grid-column: span 6; }
  .cw { position: relative; display: grid; align-content: start; }
  .card { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; } .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 10px; }
  .im { display: block; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--card); margin-bottom: 6px; } .im :global(img), .im :global(svg) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .card:hover .im { box-shadow: 0 6px 18px #0002; }
  .title { font-size: 14px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  .price { font-weight: 700; } .dtag { color: var(--blue); font-size: 13px; font-weight: 600; } .isale { color: var(--oktx); }
  .empty { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; color: var(--soft); }
  .pager { display: flex; gap: 6px; flex-wrap: wrap; } .pager button { min-width: 60px; height: 46px; border-radius: 999px; border: 2px solid transparent; background: var(--hover); color: inherit; font: inherit; font-weight: 700; cursor: pointer; }
  .pager button.on { background: transparent; border-color: var(--ink); } .pager button:disabled { opacity: .4; cursor: default; }
  .row { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 14px 24px; padding-block: 42px; position: relative; } .row h2 { font-size: 20px; line-height: 1.25; }
  .row.line::before { content: ""; position: absolute; top: 0; left: clamp(14px, 2.5cqw, 36px); right: clamp(14px, 2.5cqw, 36px); border-top: 1px solid var(--line); }
  .long { white-space: pre-line; line-height: 1.6; max-width: 95ch; margin: 0; overflow-wrap: anywhere; } .clip { max-height: var(--clip); overflow: hidden; -webkit-mask-image: linear-gradient(#000 35%, transparent); mask-image: linear-gradient(#000 35%, transparent); }
  .faqs { max-width: 760px; }
  .more { display: block; margin: 12px auto 0; border: 0; background: none; color: inherit; font: inherit; font-weight: 700; padding: 10px 18px; border-radius: 999px; cursor: pointer; } .more:hover { background: color-mix(in srgb, currentColor 9%, transparent); }
  .small { font-size: 14px; line-height: 1.45; } .avg { font-size: 20px; font-weight: 700; margin: 16px 0 4px; } .avg span { font-size: 14px; font-weight: 400; } .row p.small { margin: 0; color: var(--soft); }
  .rev { display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 0 16px; } .rev + .rev { margin-top: 30px; } .av { width: 48px; height: 48px; border-radius: 50%; background: var(--hover); color: var(--soft); display: grid; place-items: center; }
  .rb { padding-bottom: 26px; border-bottom: 1px solid var(--line); } .rst { display: block; font-size: 19px; letter-spacing: 2px; margin: 6px 0 2px; } .rb p { margin: 0; line-height: 1.55; }
  .rphotos { display: flex; gap: 8px; flex-wrap: wrap; margin: 8px 0; } .rphotos img { width: 96px; height: 96px; object-fit: cover; border-radius: 8px; }
  .rp { all: unset; cursor: pointer; display: flex; align-items: center; gap: 12px; margin-top: 18px; max-width: 660px; font-size: 14px; } .rp:hover { text-decoration: underline; } .rp .im { width: 128px; aspect-ratio: 5 / 4; flex: none; margin: 0; }
  .band .row { padding-block: 36px 54px; } .band .row h2 { font-size: 16px; } .nums { display: flex; gap: 36px; flex-wrap: wrap; margin: 30px 0 14px; } .nums span { display: block; font-size: 14px; } .nums b { font-size: 22px; }
  .in { max-width: 760px; } .in > p:first-child { margin-top: 0; } .in :global(.muted), .in :global(figcaption), .in :global(.small) { color: inherit; } .in :global(.vid) { border-color: currentColor; margin-top: 20px; }
  .places { display: flex; gap: 14px; flex-wrap: wrap; } .places a { color: inherit; font-weight: 600; }
  .pol { max-width: 760px; margin: 0; } .pol > div { display: grid; grid-template-columns: 170px minmax(0, 1fr); gap: 8px 20px; padding: 22px 0; border-top: 1px solid var(--line); } .pol > div:first-child { border-top: 0; padding-top: 0; }
  .pol dt { font-weight: 700; } .pol dd { margin: 0; line-height: 1.55; white-space: pre-line; overflow-wrap: anywhere; } .pol .pay { display: flex; gap: 6px; flex-wrap: wrap; } .pay span { display: grid; place-items: center; min-width: 54px; height: 32px; padding: 0 10px; border: 1px solid var(--line); border-radius: 4px; background: var(--bg); font-size: 13px; font-weight: 700; }
  .ok { color: var(--ok); font-weight: 600; margin: 0; }
  @container (max-width: 1000px) { .grid.items { grid-template-columns: repeat(3, minmax(0, 1fr)); } .body { grid-template-columns: 200px minmax(0, 1fr); } .row { grid-template-columns: 1fr; } .nums { margin-top: 14px; } }
  @container (max-width: 760px) {
    .shead { position: relative; flex-wrap: wrap; gap: 0; } .slogo { width: 60px; height: 60px; border: 2px solid #fff; } .ban .slogo { margin-top: -34px; z-index: 2; } .who { flex-basis: 100%; order: 3; margin-top: 8px; } .who h1 { font-size: 21px; } .who .stats { font-size: 14px; margin-top: 8px; } .stats span { padding: 0 10px; }
    .acts { margin-left: auto; gap: 8px; } .pillb { min-height: 44px; padding: 0 15px; font-size: 14px; }
    .bar .sw { flex-direction: column; align-items: stretch; gap: 8px; min-height: 0; padding-block: 4px 12px; } .tabs { justify-content: space-between; gap: 18px; } .ssearch { flex: none; } [data-sec] { scroll-margin-top: 124px; }
    .body { grid-template-columns: minmax(0, 1fr); gap: 14px; padding-block: 14px 30px; } .secs { display: flex; gap: 8px; overflow-x: auto; border-right: 0; margin: 0 -14px; padding: 0 14px; scrollbar-width: none; } .secs li { flex: none; } .secs button { width: auto; border: 1px solid var(--line); border-radius: 999px; padding: 9px 16px; font-size: 14px; background: var(--bg); } .secs button.on { border: 2px solid var(--ink); }
    .sideb, .facts { display: none; } .shbar { margin-bottom: 8px; } .shbar h2 { font-size: 20px; }
    .grid, .grid.items, .grid.feat, .grid.feat.mixed { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 8px; } .grid.feat.mixed > *, .grid.feat.mixed.n4 > *, .grid.feat.mixed.n3 > *, .grid.feat.mixed > :nth-child(2) { grid-column: auto; } .grid.feat.mixed > :first-child, .grid.feat.mixed.n4 > :nth-child(4), .grid.feat.mixed.n2 > :nth-child(2) { grid-column: span 2; }
    .row { padding-block: 28px; } .pol > div { grid-template-columns: 1fr; } .rp .im { width: 88px; } .backb { padding: 6px 11px; top: 8px; left: 8px; }
  }
  .fbtn { border-radius: 999px; font-weight: 600; }
  .fbtn b { background: var(--ink, #222); color: var(--bg, #fff); border-radius: 999px; padding: 0 8px; font-size: 13px; margin-left: 4px; }
  .fchips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 4px 0 10px; }
  .fchip { border: 0; background: var(--line, #eee); color: inherit; border-radius: 999px; padding: 6px 12px; cursor: pointer; font: inherit; }
  .fback { position: fixed; inset: 0; background: #0006; z-index: 900; border: 0; padding: 0; border-radius: 0; cursor: default; }
  .fpanel { position: fixed; top: 0; right: 0; bottom: 0; width: min(400px, 100vw); z-index: 901; background: var(--bg); box-shadow: -8px 0 30px #0003; display: flex; flex-direction: column; }
  .fhead { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--line); }
  .fhead h2 { margin: 0; font-size: 20px; }
  .fx { font-size: 28px; line-height: 1; text-decoration: none; }
  .fbody { flex: 1; overflow: auto; padding: 8px 20px; }
  .fbody fieldset { border: 0; border-bottom: 1px solid var(--line); margin: 0; padding: 12px 0; display: grid; gap: 6px; }
  .fbody legend { font-weight: 700; padding: 0; margin-bottom: 6px; }
  .ck { display: flex; align-items: center; gap: 10px; cursor: pointer; }
  .ck input { width: 18px; height: 18px; min-height: 0; }
  .minmax { display: flex; gap: 8px; align-items: center; }
  .minmax input { width: 100%; }
  .ffoot { display: flex; gap: 10px; align-items: center; justify-content: flex-end; padding: 14px 20px; border-top: 1px solid var(--line); }
  .ffoot .link { margin-right: auto; }
  .ffoot button { white-space: nowrap; }
  .isale { color: #c2410c; }
</style>
