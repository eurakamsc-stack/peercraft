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
  $effect(() => { shopKey; loaded = false; stats = null; trust = null; sf = {}; fOpen = false; section = ""; tab = "items"; page = 0; look = null; load(); loadLook(shopKey).then(l => { if (!lookOverride) look = l; }); });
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
    if (link.startsWith("s:")) { tab = "items"; section = link.slice(2); document.querySelector(".shopbody")?.scrollIntoView({ behavior: "smooth", block: "start" }); }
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

  async function ask() {
    msg = "";
    try { await api.sendMessage(store!.author, question.trim(), store!.hash); sent = true; question = ""; asking = false; }
    catch (e: any) { msg = e?.message ?? String(e); }
  }
</script>

{#if !ed}<button class="link" onclick={back}>← {$t("back")}</button>{/if}
{#if !loaded}<p class="muted">…</p>
{:else if !store}<div class="empty">{$t("noMatch")}</div>
{:else}
<div class="themed" class:has={!!themed} style={themed}>
  {#if (look && look.banner.kind !== "one" && look.banner.images.length) || store.value.banner?.startsWith("data:image/")}
    <div class="banner"><LookBanner {look} storeId={shopKey} fallback={store.value.banner?.startsWith("data:image/") ? store.value.banner : ""} onlink={follow} />
      {#if ed}<button class="editb" onclick={() => onedit?.("banner")}>✎ {$t("edit")}</button>{:else if mine}<button class="editb" onclick={edit}>✎ {$t("editShop")}</button>{/if}</div>
  {:else if ed}
    <button class="banner addban" onclick={() => onedit?.("banner")}>+ {$t("banner")}</button>
  {/if}

  <header class="shead">
    <div class="slogo">{#if store.value.logo?.startsWith("data:image/")}<img src={store.value.logo} alt="" />{:else}{store.value.name.charAt(0).toUpperCase()}{/if}
      {#if ed}<button class="pen" title={$t("logo")} aria-label={$t("logo")} onclick={() => onedit?.("head")}>✎</button>{/if}</div>
    <div class="who">
      <h1>{store.value.name}{#if ed} <button class="pen inl" aria-label={$t("edit")} onclick={() => onedit?.("head")}>✎ {$t("edit")}</button>{/if}</h1>
      {#if store.value.tagline}<p class="tag">{store.value.tagline}</p>{/if}
      {#if store.value.location}<p class="muted">{store.value.location}</p>{/if}
      {#if places.length}<p class="small places">{#each places as [name, href]}<a {href} target="_blank" rel="noopener noreferrer">{name}</a>{/each}</p>{/if}
      <p class="stats">
        {#if reviews.length}<span><b>★ {avg.toFixed(1)}</b> ({reviews.length})</span>{:else}<span class="muted">{$t("noReviewsYet")}</span>{/if}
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
      {#if ed}{:else if mine}{#if !store.value.banner}<button class="ghost" onclick={edit}>✎ {$t("editShop")}</button>{/if}
      {:else}<button class="ghost" aria-pressed={$followedShops.includes(store.key)} onclick={() => toggle(followedShops, store!.key)}>{$followedShops.includes(store.key) ? "♥ " + $t("following") : "♡ " + $t("follow")}</button>
        <button class="ghost" onclick={() => (asking = !asking)}>💬 {$t("contact")}</button>{/if}
    </div>
  </header>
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
  {#if store.value.announcement}<div class="announce">{store.value.announcement}{#if ed} <button class="pen inl" onclick={() => onedit?.("announce")}>✎ {$t("edit")}</button>{/if}</div>
  {:else if ed}<button class="announce addann" onclick={() => onedit?.("announce")}>+ {$t("announcement")}</button>{/if}

  <div class="tabs" role="tablist">
    {#each [["items", "items"], ["reviews", "reviews"], ["about", "aboutTab"], ["policies", "policiesTab"]] as [k, label]}
      <button role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => (tab = k as typeof tab)}>{$t(label as any)}</button>
    {/each}
    {#if tab === "items"}
      <input class="ssearch" type="search" bind:value={q} placeholder={fill($t("searchShopN"), products.length)} aria-label={$t("search")} />
    {/if}
  </div>

  {#if tab === "items"}
    <div class="body shopbody">
      <aside>
        <ul class="secs">
          <li><button class:on={!section} onclick={() => (section = "")}><span>{$t("all")}</span><span>{products.length}</span></button></li>
          {#each sections as s}
            <li><button class:on={section === s.name} onclick={() => (section = s.name)}><span>{s.name}</span><span>{s.n}</span></button></li>
          {/each}
        </ul>
        {#if ed}<button class="pen inl" onclick={() => onedit?.("sections")}>✎ {$t("sections")}</button>
        {:else if !mine}<button class="ghost wide" onclick={() => (asking = true)}>💬 {$t("contactSeller")}</button>{/if}
      </aside>
      <div>
        {#if featured.length || ed}
          <h2>{$t("featured")}{#if ed} <button class="pen inl" onclick={() => onedit?.("featured")}>✎ {$t("edit")}</button>{/if}</h2>
          <div class="grid feat" class:mixed>
            {#each featured as f (f.kind === "p" ? f.p.key : "s:" + f.name)}
              {#if f.kind === "p"}
                <div class="cw"><Heart id={f.p.key} /><button class="card" onclick={() => open(f.p)}>
                  <div class="im"><Cover focus={focusOf(f.p.value)} src={f.p.value.cover_image} category={f.p.value.category} title={f.p.value.title} /></div>
                  <span class="title">{$titleOf(f.p.value)}</span><span class="price">{price(f.p.value)}</span>
                </button></div>
              {:else}
                <div class="cw"><button class="card" onclick={() => follow("s:" + f.name)}>
                  <div class="im">{#if f.cover}<Cover focus={focusOf(f.cover.value)} src={f.cover.value.cover_image} category={f.cover.value.category} title={f.name} />{/if}</div>
                  <span class="title"><b>{f.name}</b></span><span class="muted small">{fill($t("nItems"), f.n)}</span>
                </button></div>
              {/if}
            {/each}
          </div>
        {/if}
        <div class="shbar">
          <h2>{section || $t("allItems")} <span class="muted n">({filtered.length})</span></h2>
          <label class="ssort">{$t("sortBy")}
            <select bind:value={sort}>
              <option value="new">{$t("sortNew")}</option>
              <option value="pop">{$t("sortPopular")}</option>
              <option value="rev">{$t("sortRev")}</option>
              <option value="old">{$t("sortOld")}</option>
              <option value="low">{$t("sortPriceLow")}</option>
              <option value="high">{$t("sortPriceHigh")}</option>
            </select>
          </label>
          <button class="ghost fbtn" onclick={openFilters}>☰ {$t("sfMore")}{#if nOn} <b>{nOn}</b>{/if}</button>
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
            <button disabled={page === 0} onclick={() => goPage(page - 1)} aria-label="Previous">‹</button>
            {#each Array(pages) as _, i}
              <button class:on={i === page} onclick={() => goPage(i)}>{i + 1}</button>
            {/each}
            <button disabled={page >= pages - 1} onclick={() => goPage(page + 1)} aria-label="Next">›</button>
          </nav>
        {/if}
      </div>
    </div>
  {:else if tab === "reviews"}
    {#if !reviews.length}<p class="muted">{$t("noReviews")}</p>{/if}
    {#each reviews as r (r.key)}
      <div class="rev"><b>{"★".repeat(r.value.rating)}{"☆".repeat(5 - r.value.rating)}</b><p>{r.value.comment}</p>{#if r.value.photos?.length}<div class="rphotos">{#each r.value.photos as ph}<img src={ph} alt="" loading="lazy" />{/each}</div>{/if}
        <span class="muted small">{new Date(r.time).toLocaleDateString()}</span></div>
    {/each}
  {:else if tab === "about"}
    {#if ed}<button class="pen inl" onclick={() => onedit?.("about")}>✎ {$t("edit")}</button>{/if}
    <p class="pre">{store.value.description || "—"}</p>
    {#if look?.about}<AboutExtras about={look.about} storeId={shopKey} />{/if}
  {:else}
    <p class="pre">{store.value.policies || $t("noPolicies")}</p>
  {/if}
</div>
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
  .places { display: flex; gap: 12px; flex-wrap: wrap; }
  .places a { color: inherit; font-weight: 600; }
  .vac { background: var(--warnbg); }
  /* Shop colour (shop look): the name area, tabs, sections and buttons. */
  /* The colour band runs edge to edge, right under the banner (no gaps). */
  .themed.has .shead { background: var(--sc); color: var(--sct); border-radius: 0; margin-left: var(--bleed, calc(50% - 50vw)); margin-right: var(--bleed, calc(50% - 50vw));
    padding: 22px calc(-1 * var(--bleed, calc(50% - 50vw))); }
  .themed.has .banner + .shead { margin-top: 0; }
  .themed.has .shead :global(.muted) { color: inherit; opacity: .85; }
  .themed.has .shead .ghost { color: var(--sct); border-color: currentColor; background: transparent; }
  .themed.has .tabs button.on { border-bottom-color: var(--sc); border-bottom-width: 3px; }
  .themed.has .secs { border-right-color: var(--sc); }
  .themed.has .secs button.on { background: var(--sc); color: var(--sct); }
  .themed.has .pager button.on { background: var(--sc); color: var(--sct); }
  .themed.has .announce:not(.vac):not(.salebar) { border-left: 5px solid var(--sc); }
  .themed.has .rev b { color: var(--sc); }
  .grid.feat { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .grid.feat.mixed { grid-template-columns: 2fr 1fr 1fr; }
  .grid.feat.mixed > :first-child { grid-row: span 2; }
  @media (max-width: 760px) { .grid.feat, .grid.feat.mixed { grid-template-columns: repeat(2, minmax(0, 1fr)); } .grid.feat.mixed > :first-child { grid-column: span 2; grid-row: auto; } }
  .salebar { background: var(--okbg); color: var(--oktx); font-weight: 600; }
  .rphotos { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0; } .rphotos img { width: 96px; height: 96px; object-fit: cover; border-radius: 12px; }
  .empty { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; color: var(--soft); }
  /* Edge to edge, whatever padding the page has. */
  .banner { position: relative; margin: 10px var(--bleed, calc(50% - 50vw)) 0; border-radius: 0; overflow: hidden; background: var(--card); }
  :global(html), :global(body) { overflow-x: clip; }
  .addban { all: unset; box-sizing: border-box; display: grid; place-items: center; width: auto; height: 160px; cursor: pointer; font-weight: 700; color: var(--soft); border-bottom: 2px dashed var(--line); }
  .addban:hover, .addann:hover { color: var(--ink); }
  .addann { all: unset; box-sizing: border-box; display: block; width: 100%; cursor: pointer; color: var(--soft); border: 2px dashed var(--line); border-radius: 12px; padding: 12px 16px; margin: 8px 0 4px; }
  .slogo { position: relative; }
  .pen { position: absolute; right: 4px; bottom: 4px; border: 0; border-radius: 999px; background: #fff; color: #222; box-shadow: 0 2px 8px #0003; width: 30px; height: 30px; cursor: pointer; font-size: 14px; }
  .pen.inl { position: static; width: auto; height: auto; padding: 5px 12px; font-size: 13px; font-weight: 700; vertical-align: middle; margin-left: 8px; }
  .editb { position: absolute; z-index: 3; right: 16px; bottom: 16px; border: 0; border-radius: 999px; background: #222; color: #fff; padding: 10px 18px; font-weight: 700; cursor: pointer; }
  .shead { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin: 20px 0 10px; }
  .slogo { width: 96px; height: 96px; flex: none; border-radius: 10px; overflow: hidden; background: var(--card); display: grid; place-items: center; font-size: 40px; font-weight: 700; }
  .slogo img { width: 100%; height: 100%; object-fit: cover; }
  .who { flex: 1; min-width: 220px; }
  .who h1 { margin: 0; font-size: 30px; }
  .who p { margin: 2px 0; }
  .tag { font-size: 17px; }
  .stats { display: flex; gap: 18px; flex-wrap: wrap; font-size: 16px; }
  .acts { display: flex; gap: 10px; }
  .askbox { display: grid; gap: 8px; max-width: 520px; margin: 6px 0 12px; }
  .announce { background: var(--card); border-radius: 12px; padding: 12px 16px; margin: 8px 0 4px; white-space: pre-wrap; }
  .tabs { display: flex; gap: 26px; align-items: center; flex-wrap: wrap; border-bottom: 1px solid var(--line); margin: 18px 0 22px; }
  .tabs button { all: unset; cursor: pointer; padding: 12px 0; font-size: 17px; border-bottom: 2px solid transparent; }
  .tabs button.on { border-bottom-color: var(--ink); font-weight: 600; }
  .tabs button:focus-visible { outline: 3px solid var(--blue); }
  .ssearch { margin-left: auto; max-width: 340px; border-radius: 999px; background: var(--hover); border: 0; padding: 10px 18px; }
  .body { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 32px; }
  @media (max-width: 760px) { .body { grid-template-columns: 1fr; } .ssearch { margin-left: 0; max-width: none; width: 100%; } }
  .secs { list-style: none; margin: 0 0 18px; padding: 0 12px 0 0; border-right: 2px solid var(--line); display: grid; gap: 2px; }
  .secs button { all: unset; box-sizing: border-box; cursor: pointer; display: flex; justify-content: space-between; gap: 10px; width: 100%; padding: 10px 8px; border-radius: 8px; }
  .secs button:hover { background: var(--hover); }
  .secs button.on { font-weight: 700; }
  .secs button:focus-visible { outline: 3px solid var(--blue); }
  .wide { width: 100%; }
  h2 { margin: 0 0 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 22px 16px; margin-bottom: 30px; }
  .card { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; }
  .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 14px; }
  .im { border-radius: 12px; overflow: hidden; background: var(--card); margin-bottom: 6px; }
  .card:hover .im { box-shadow: 0 6px 18px #0002; }
  .title { line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 1; line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden; }
  .price { font-weight: 700; }
  .dtag { color: var(--blue); font-size: 13px; font-weight: 600; }
  .rev { border-bottom: 1px solid var(--line); padding: 12px 0; }
  .rev p { margin: 4px 0; }
  .pre { white-space: pre-wrap; max-width: 760px; }
  .ok { color: var(--ok); font-weight: 600; }
  .cw { position: relative; display: grid; }
  .grid.items { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  @media (max-width: 1100px) { .grid.items { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 640px) { .grid.items { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .shbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
  .shbar h2 { margin: 0; }
  .shbar .n { font-size: 14px; font-weight: 400; }
  .ssort { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; }
  .ssort select { width: auto; }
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
  .pager { display: flex; justify-content: center; gap: 6px; flex-wrap: wrap; margin: 8px 0 30px; }
  .pager button { min-width: 40px; height: 40px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: inherit; padding: 0 10px; cursor: pointer; }
  .pager button.on { background: var(--ink, #222); color: var(--bg, #fff); border-color: transparent; font-weight: 700; }
  .pager button:disabled { opacity: .4; cursor: default; }
  .isale { color: #c2410c; }
</style>
