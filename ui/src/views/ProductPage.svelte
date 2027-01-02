<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  import { isSitePayLink } from "../lib/stripeconnect";
  import { isIyziLink } from "../lib/iyzico";
  import PersAsk from "./PersAsk.svelte";
  import { answeredBoxes, type BuyerFile } from "../lib/orderdetails";
  import { keepFiles } from "../lib/filebox";
  import { withGift } from "../lib/gift";
  import GiftAsk from "./GiftAsk.svelte";
  import { itemSale, loadItemSales } from "../lib/itemsale";
  import { showPrice, approxPrice, viewCur } from "../lib/fx";
  import RestockAsk from "./RestockAsk.svelte";
  import type { Api, Item, Method, Product, Review, Store } from "../lib/api";
  import { b64, boxesOf, fiatTotal, isPhysical, methodKey, methodsFor, offerOf, orderPrice, priceChoice, priceFor, priceRange, saleFor, sameHash, shippingFor, stockFor } from "../lib/api";
  import { priceFields, quoteFor } from "../lib/quote";
  import PriceBox from "./PriceBox.svelte";
  import { countryName, myCountry, rememberCountry, shipCountries } from "../lib/countries";
  import { basketId } from "../lib/cart";
  import { favItems } from "../lib/favs";
  import { checkPayment, connectWallet, injected, isAddress, isTxHash, orderTotal, payWithWallet } from "../lib/eth";
  import { fill, t, lang } from "../lib/i18n";
  import { attrRows as rowsOf, loadAttrs, optPhotos, type Attrs } from "../lib/attrs";
  import type { NetSettings } from "../lib/settings";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf as titleIn, translationOf } from "../lib/more";
  import Heart from "./Heart.svelte";
  import { addToCart } from "../lib/cart";
  import { FREE_PRICE, isFree } from "../lib/free";

  let { api, net, product, back, ordered, openShop = () => {}, open = () => {}, search = () => {}, edit = () => {}, stats = () => {}, viewCart = () => {} }: {
    api: Api; net: NetSettings; product: Item<Product>; back: () => void; ordered: (free?: boolean) => void; openShop?: (key: string) => void;
    open?: (p: Item<Product>) => void; search?: (q: string) => void; edit?: () => void; stats?: () => void; viewCart?: () => void;
  } = $props();

  let store = $state<Item<Store> | null>(null);
  let attrsOf = $state<Attrs>({});
  $effect(() => { const id = b64(product.hash); attrsOf = {}; loadAttrs(id, b64(product.value.store_hash)).then(a => { if (product && b64(product.hash) === id) attrsOf = a; }); });
  let attrRows = $derived(rowsOf(attrsOf, $lang));
  let reviews: Item<Review>[] = $state([]);
  let buying = $state(false);
  let wallet = $state("");
  let tx = $state("");
  let busy = $state(false);
  let msg = $state("");
  let copied = $state("");

  // Photos 6 to 20 and the videos arrive a moment after the listing itself.
  let laterPhotos: string[] = $state([]);
  // Browser version: lists carry small photos, so the real ones are fetched once the listing is open.
  let big = $state<{ id: string; v: Product } | null>(null);
  $effect(() => { const id = product.key, v = product.value; api.fullPhotos(v).then(x => { if (x !== v && product?.key === id) big = { id, v: x }; }).catch(() => {}); });
  let pv = $derived(big?.id === product.key ? big.v : product.value);
  let photos = $derived([pv.cover_image, ...(pv.images ?? []), ...laterPhotos].filter(x => x?.startsWith("data:image/")));
  let shown = $state(0);
  let options = $derived(product.value.options ?? []);
  let choices: string[] = $state([]);
  // The seller linked a photo to this choice: show it when the buyer picks it.
  let picked = $derived.by(() => { const x = optPhotos(attrsOf); const v = x ? choices[x.o] : undefined; return x && v !== undefined ? x.m[v] : undefined; });
  $effect(() => { if (picked !== undefined && photos[picked]) { shown = picked; showVideo = -1; } });
  let choicesOk = $derived(options.every((o, i) => o.values.includes(choices[i] ?? "")));
  let asking = $state(false);
  let question = $state("");
  let sent = $state(false);
  async function ask() {
    msg = "";
    try { await api.sendMessage(product.author, question.trim(), product.hash); sent = true; question = ""; asking = false; }
    catch (e: any) { msg = e?.message ?? String(e); }
  }
  let mine = $derived(sameHash(product.author, api.me()));
  let hiddenNow = $state(false);
  let physical = $derived(isPhysical(product.value));
  let qty = $state(1);
  let address = $state("");
  let gift = $state(false), giftText = $state("");
  let stockLeft = $derived(stockFor(product.value, choices));
  let country = $state(myCountry());
  let sale = $derived(saleFor(store?.value, product.value, country));
  let answers: string[] = $state([]);
  let files: BuyerFile[] = $state([]);
  let boxes = $derived(boxesOf(product.value));
  let answered = $derived(answeredBoxes(boxes.length, { answers, files }));
  let persOk = $derived(boxes.every((f, i) => !f.required || answered[i]));
  let persPaid = $derived(boxes.some((f, i) => answered[i] && Number(f.price)));
  let unitFiat = $derived(orderPrice(product.value, choices, answered));
  let priced = $derived(priceChoice(product.value, choices));
  let notSold = $derived(!!product.value.price_fiat && !priceFor(product.value, choices));
  let range = $derived(priceRange(product.value));
  loadItemSales();
  let single = $derived($itemSale(product.key, product.value, priced));
  let vacation = $derived(!!store?.value.vacation);
  let countries = $derived(shipCountries(product.value.ships_to));
  $effect(() => { if (country && !countries.some(c => c.code === country)) country = ""; });
  let videos: string[] = $state([]);
  let showVideo = $state(-1);
  let replies: Record<string, string> = $state({});
  let replyText: Record<string, string> = $state({});
  let replyOpen = $state("");
  async function sendReply(r: Item<Review>) {
    const text = (replyText[r.key] ?? "").trim();
    if (!text) return;
    try { await api.replyToReview(r.hash, text); replies[r.key] = text; replyOpen = ""; } catch (e: any) { msg = e?.message ?? String(e); }
  }
  const saleMoney = (v: string) => fiatTotal(v, 1, "", 0, sale);
  let soldOut = $derived((physical && stockLeft !== null && stockLeft <= 0) || (choicesOk && notSold));
  let maxQty = $derived(Math.min(99, stockLeft ?? 99));
  let shippingHot = $derived(physical ? product.value.shipping_hot || "0" : "");
  let total = $derived(orderTotal(product.value.price_hot, physical ? qty : 1, shippingHot));
  // Paid personalization can only be added to a card, PayPal or pickup price.
  // The shop takes cards through Stripe or iyzico on the website only.
  let siteCard = $derived(!!store && (isSitePayLink(store.value.card_link) || isIyziLink(store.value.card_link)) && !!product.value.price_fiat && !store.value.vacation);
  let methods = $derived(methodsFor(store?.value, product.value).filter(m => m !== "hot" || !persPaid));
  let method = $state<Method | "">("");
  $effect(() => { if (!method || !methods.includes(method as Method)) method = methods[0] ?? ""; });
  let pickup = $derived(method === "cash");
  let shippingFiat = $derived(physical && !pickup ? shippingFor(product.value, country, qty) : "");
  let code = $state(""), upgrade = $state(""), wrap = $state(false);
  // Card, PayPal and pickup: the sums with every offer of the shop (see lib/quote.ts).
  let lines = $derived([{ p: product, qty: physical ? qty : 1, choices, answered }]);
  let quote = $derived(store && method !== "hot" && product.value.price_fiat ? quoteFor(store.value, lines, { country, pickup, code, upgrade, wrap }) : null);
  let belowMin = $derived(!!quote?.belowMin);
  let sets = $derived((store?.value.sets ?? []).filter(s => s.products.some(x => sameHash(x, product.hash))));
  const titleOf = (h: Uint8Array) => shopItems.find(x => sameHash(x.hash, h));
  let favOffer = $derived(!mine && $favItems.includes(product.key) ? offerOf(store?.value, "favorite") : null);
  let fiat = $derived(quote?.total ?? "");
  let cur = $derived(store?.value.currency ?? "");
  let payNote = $state("");
  let shipOk = $derived(!physical || ((pickup || (address.trim().length > 5 && (method === "hot" || !!country))) && qty >= 1 && qty <= maxQty));
  let canOrder = $derived(shipOk && choicesOk && persOk && !vacation && !belowMin && (method === "hot" ? isAddress(wallet) && isTxHash(tx) : method !== ""));
  let paypalUrl = $derived(store?.value.paypal_me ? `https://paypal.me/${store.value.paypal_me}/${fiat}${cur}` : "");
  let avg = $derived(reviews.length ? reviews.reduce((s, r) => s + r.value.rating, 0) / reviews.length : 0);

  // Etsy-style extras: more from this shop, similar items, all shop reviews.
  let shopItems: Item<Product>[] = $state([]);
  let similar: Item<Product>[] = $state([]);
  let shopReviews: Item<Review>[] = $state([]);
  let curOf: Record<string, string> = $state({});
  let descOpen = $state(false);
  let shared = $state(false);
  $effect(() => {
    const p = product;
    shown = 0; choices = []; answers = []; files = []; laterPhotos = []; videos = []; showVideo = -1; replies = {}; buying = false; asking = false; sent = false; msg = ""; descOpen = false; qty = 1;
    store = null; reviews = []; shopItems = []; similar = []; shopReviews = [];
    if (typeof window !== "undefined") window.scrollTo?.({ top: 0 });
    api.getStore(p.value.store_hash).then(s => (store = s));
    // Hidden by a moderator or by the website: not shown and not for sale, also when the page was
    // opened from a favourite, the basket or an older order.
    hiddenNow = false;
    api.originalProduct(p.hash).catch(() => p.hash).then(first => api.notForSale(first, p.value.store_hash)).then(x => { if (product === p) hiddenNow = x; }).catch(() => {});
    api.reviewsForProduct(p.hash).then(r => (reviews = r));
    const load = (list: Uint8Array[] | undefined, put: (x: string[]) => void) =>
      Promise.all((list ?? []).map(h => api.media(h).catch(() => null))).then(x => { if (product === p) put(x.map(v => v ?? "")); });
    load(p.value.more_photos, x => (laterPhotos = x));
    load(p.value.videos, x => (videos = x.filter(v => typeof v === "string" && v.startsWith("data:"))));
    api.productsForStore(p.value.store_hash).then(async list => {
      shopItems = list.filter(x => !sameHash(x.hash, p.hash)).sort((a, b) => Number(!!b.value.featured) - Number(!!a.value.featured) || b.time - a.time);
      shopReviews = (await Promise.all(list.map(x => api.reviewsForProduct(x.hash).catch(() => [])))).flat().sort((a, b) => b.time - a.time);
      for (const rv of shopReviews.slice(0, 6)) api.reviewReply(rv.hash).then(t => { if (t) replies[rv.key] = t; }).catch(() => {});
    }).catch(() => {});
    Promise.all([api.allProducts(), api.allStores().catch(() => [])]).then(([all, stores]) => {
      curOf = Object.fromEntries(stores.map(st => [b64(st.hash), st.value.currency ?? ""]));
      similar = all.filter(x => !sameHash(x.hash, p.hash) && !sameHash(x.value.store_hash, p.value.store_hash) && x.value.category === p.value.category).slice(0, 12);
    }).catch(() => {});
  });
  // Estimated arrival: making time (work days) + typical post time (3–10 days).
  function addWork(d: Date, n: number) { const x = new Date(d); while (n > 0) { x.setDate(x.getDate() + 1); if (x.getDay() % 6) n--; } return x; }
  let eta = $derived.by(() => {
    const ready = addWork(new Date(), product.value.processing_days ?? 3);
    const a = new Date(ready); a.setDate(a.getDate() + 3);
    const b = new Date(ready); b.setDate(b.getDate() + 10);
    const f = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return `${f(a)} – ${f(b)}`;
  });
  let shopAvg = $derived(shopReviews.length ? shopReviews.reduce((s, r) => s + r.value.rating, 0) / shopReviews.length : 0);
  let webLink = $derived(`${SITE_URL}/shop/#/p/${encodeURIComponent(b64(product.hash))}`);
  let listed = $derived(new Date(product.time).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }));
  // The seller's own translation, when they wrote one in the app's language.
  let original = $state(false);
  let ownTr = $derived(translationOf(product.value, $lang));
  let title = $derived(ownTr && !original ? ownTr.t : product.value.title);
  let description = $derived(ownTr?.d && !original ? ownTr.d : product.value.description);
  let longDesc = $derived(description.length > 420);
  let related = $derived([...new Set([product.value.section, ...shopItems.map(x => x.value.section), ...similar.map(x => x.value.section)]
    .filter((x): x is string => !!x && x.length > 1))].slice(0, 10));
  function money(p: Product, c = store?.value.currency ?? "") {
    if (p.price_fiat && c) { return $showPrice(p.price_fiat, c); }
    return p.price_hot ? `${p.price_hot} HOT` : "";
  }
  let added = $state(false);
  let canCart = $derived(methods.some(m => m !== "hot"));
  async function toCart() {
    addToCart({ key: product.key, store: b64(product.value.store_hash), qty: physical ? qty : 1, choices: options.map((_, i) => choices[i]), answers: boxes.map((_, i) => (answers[i] ?? "").trim()), files: await keepFiles($state.snapshot(files) as BuyerFile[]) });
    added = true;
  }
  function step(d: number) { shown = (shown + d + photos.length) % photos.length; showVideo = -1; }
  async function share() { await copy(webLink, "w"); shared = true; setTimeout(() => (shared = false), 1800); }
  const stars = (n: number) => "★".repeat(Math.round(n)) + "☆".repeat(5 - Math.round(n));

  async function copy(text: string, which: string) {
    try { await navigator.clipboard.writeText(text); copied = which; setTimeout(() => (copied = ""), 1500); } catch {}
  }

  async function payInBrowser() {
    msg = ""; busy = true;
    try {
      wallet = await connectWallet();
      tx = await payWithWallet(net, wallet, store!.value.wallet_address, total);
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  // A free download (lib/free.ts): no payment step; the seller's app sends the file when it is open.
  let gratis = $derived(isFree(product.value) && !!store && (!!store.value.card_link || !!store.value.paypal_me));
  async function getFree() {
    msg = "";
    if (!choicesOk || !persOk || vacation) { msg = $t("errors"); return; }
    busy = true;
    try {
      const latest = await api.latestProduct(product.hash);
      const revision = latest!.signed_action.hashed.hash;
      const sent = { answers: boxes.map((_, i) => answers[i] ?? ""), files: $state.snapshot(files) as BuyerFile[] };
      await api.placeOrder({
        product_hash: revision, seller: product.author, price_hot: "", buyer_wallet: "", tx_hash: "",
        method: store!.value.card_link ? "card" : "paypal", price_fiat: FREE_PRICE, currency: cur, answered, pay_note: "Free",
        ship_country: "", choices: options.map((_, i) => choices[i]), basket: basketId(), basket_items: 1, basket_total: FREE_PRICE,
      }, null, sent);
      ordered(true);
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function placeOrder() {
    msg = "";
    if (!canOrder) { msg = $t("errors"); return; }
    busy = true;
    try {
      // Use the latest revision so the price matches what the buyer sees.
      const latest = await api.latestProduct(product.hash);
      const revision = latest!.signed_action.hashed.hash;
      const sent = { answers: boxes.map((_, i) => answers[i] ?? ""), files: $state.snapshot(files) as BuyerFile[] };
      if (quote) {
        if (quote.code && (await api.codeProblem(product.hash, quote.code)) === "used") { msg = $t("cdUsed"); busy = false; return; }
        const o = {
          product_hash: revision, seller: product.author, price_hot: "", buyer_wallet: "", tx_hash: "",
          method, price_fiat: unitFiat, currency: cur, answered, pay_note: payNote.trim().slice(0, 300),
          ship_country: physical && !pickup ? country : "",
          choices: options.map((_, i) => choices[i]),
          basket: basketId(), ...priceFields(quote, 0, lines),
        };
        if (physical && !pickup) rememberCountry(country);
        await api.placeOrder(physical ? { ...o, quantity: qty } : o, physical && !pickup ? withGift(address, gift, giftText) : null, sent);
        ordered(); busy = false; return;
      }
      const check = await checkPayment(net, tx.trim(), wallet.trim(), store!.value.wallet_address, total)
        .catch(() => ({ ok: false, pending: true, reason: "" }) as const);
      if (!check.ok && !check.pending) { msg = check.reason; busy = false; return; }
      const order = {
        product_hash: revision, seller: product.author, price_hot: product.value.price_hot,
        buyer_wallet: wallet.trim(), tx_hash: tx.trim(), choices: options.map((_, i) => choices[i]),
        answered,
      };
      await api.placeOrder(physical ? { ...order, quantity: qty, shipping_hot: product.value.shipping_hot ?? "" } : order, physical ? withGift(address, gift, giftText) : null, sent);
      ordered();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
</script>

{#if mine}
  <div class="tools">
    <b>{$t("listingTools")}</b>
    <div class="trow">
      <button class="tl" onclick={edit}>{$t("edit")}</button>
      <button class="tl" onclick={stats}>{$t("stats")}</button>
      <button class="tl" onclick={share}>{shared ? $t("linkCopied") : $t("shareLink")}</button>
      <a class="tl" href={`https://x.com/intent/post?text=${encodeURIComponent(product.value.title)}&url=${encodeURIComponent(webLink)}`} target="_blank" rel="noreferrer">X</a>
      <a class="tl" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(webLink)}`} target="_blank" rel="noreferrer">Facebook</a>
      <a class="tl" href={`https://pinterest.com/pin/create/button/?url=${encodeURIComponent(webLink)}&description=${encodeURIComponent(product.value.title)}`} target="_blank" rel="noreferrer">Pinterest</a>
    </div>
  </div>
{/if}

{#if hiddenNow && !mine}
<div class="empty">{$t("sfNoOrder")}</div>
<p><button class="ghost" onclick={back}>{$t("homePage")}</button></p>
{:else}
<nav class="crumbs" aria-label="Breadcrumb">
  <button onclick={back}>{$t("homePage")}</button><span aria-hidden="true">›</span>
  <button onclick={() => search($t(product.value.category as any))}>{$t(product.value.category as any)}</button>
  {#if product.value.section}<span aria-hidden="true">›</span>
    <button onclick={() => store && openShop(store.key)}>{product.value.section}</button>{/if}
</nav>

<div class="wrap">
  <div class="gal" class:one={photos.length < 2}>
    {#if photos.length > 1 || videos.length}
      <div class="thumbs">
        {#each photos as ph, i}
          <button class:on={shown === i && showVideo < 0} onclick={() => { shown = i; showVideo = -1; }} aria-label={`${i + 1} / ${photos.length}`}><img src={ph} alt="" /></button>
        {/each}
        {#each videos as _, i}<button class="vt" class:on={showVideo === i} onclick={() => (showVideo = i)} aria-label={$t("videoTitle")}>▶</button>{/each}
      </div>
    {/if}
    <div class="stage">
      {#if photos.length > 1}<button class="arrow l" onclick={() => step(-1)} aria-label={$t("prevPhoto")}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>{/if}
      <div class="im"><Heart id={product.key} />{#if videos[showVideo]}<!-- svelte-ignore a11y_media_has_caption --><video class="pvid" src={videos[showVideo]} controls autoplay muted loop playsinline></video>{:else}<Cover focus={shown ? "" : focusOf(product.value)} src={photos[shown] ?? product.value.cover_image} category={product.value.category} title={product.value.title} />{/if}</div>
      {#if photos.length > 1}<button class="arrow r" onclick={() => step(1)} aria-label={$t("nextPhoto")}><svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>{/if}
    </div>
  </div>

  <div class="buy">
    <h1 class:long={title.length > 70}>{title}</h1>
    {#if ownTr}<p class="small muted trl">{$t("trByShop")} · <button class="link" onclick={() => (original = !original)}>{original ? $t("trBack") : $t("trOrig")}</button></p>{/if}
    {#if vacation}<div class="vac"><b>{$t("vacationBadge")}</b>{#if store?.value.vacation_note}<p>{store.value.vacation_note}</p>{/if}</div>{/if}
    {#if sale && product.value.price_fiat}<p class="saleline"><span class="salepct">{fill($t("salePct"), sale)}</span>{#if store?.value.sale_until}<span class="muted small"> · {fill($t("saleEnds"), new Date(store.value.sale_until).toLocaleDateString(undefined, { day: "numeric", month: "long" }))}</span>{/if}</p>{/if}
    <p class="big">{#if isFree(product.value)}{$t("freePrice")}{:else if product.value.price_fiat}{#if range && priced < 0}{$t("from")} {/if}{#if sale}<span class="now">{money({ ...product.value, price_hot: "", price_fiat: saleMoney(range && priced < 0 ? range[0] : unitFiat) })}</span> <s class="was">{money({ ...product.value, price_hot: "", price_fiat: range && priced < 0 ? range[0] : unitFiat })}</s>{:else}{money({ ...product.value, price_hot: "", price_fiat: range && priced < 0 ? range[0] : unitFiat })}{#if single} <s class="was">{money({ ...product.value, price_hot: "", price_fiat: single.was })}</s> <span class="salepct">−{single.pct}%</span>{/if}{/if}{/if}{#if product.value.price_fiat && product.value.price_hot}<span class="or"> · </span>{/if}{#if product.value.price_hot}{product.value.price_hot} HOT{/if}</p>
    {#if product.value.price_fiat && cur && $approxPrice(1, cur)}<p class="small muted fxnote">{$t("fxNote").replace("{c}", $viewCur).replace("{s}", cur)}</p>{/if}
    {#if store}
      <p class="seller"><button class="slink" onclick={() => openShop(store!.key)}>{store.value.name}</button>
        {#if shopReviews.length}<span class="stars" aria-label={`${shopAvg.toFixed(1)} / 5`}>{stars(shopAvg)}</span>{/if}</p>
    {/if}
    <ul class="facts">
      {#if physical}
        {#if store?.value.location}<li><span class="ic" aria-hidden="true">●</span>{fill($t("shipsFrom"), store.value.location)}</li>{/if}
        <li><span class="ic ok" aria-hidden="true">✓</span>{#if product.value.price_fiat}{shippingFiat === "0" ? $t("freeShipping") : `${$t("shippingCost")}: ${shippingFiat} ${cur}`}{:else}{shippingHot === "0" ? $t("freeShipping") : fill($t("plusShipping"), shippingHot)}{/if}</li>
        {#if !soldOut}<li><span class="ic" aria-hidden="true">◷</span>{fill($t("etaLine"), eta)}</li>{/if}
        {#if stockLeft !== null && stockLeft <= 5}<li><span class="ic" aria-hidden="true">●</span><b class:err={soldOut}>{soldOut ? $t("soldOut") : fill($t("left"), stockLeft)}</b></li>{/if}
      {:else}<li><span class="ic ok" aria-hidden="true">✓</span>{$t("instant")}</li>{/if}
      {#if store?.value.policies}<li><span class="ic ok" aria-hidden="true">✓</span>{$t("seePolicies")}</li>{/if}
    </ul>

    {#if mine}
      <p class="note">{$t("yourProduct")}</p>
    {:else if vacation}
      <button class="ghost wide" onclick={() => (asking = !asking)}>{$t("askSeller")}</button>
      {#if asking}
        <div class="askbox">
          <textarea rows="3" bind:value={question} maxlength="2000" placeholder={$t("askPh")}></textarea>
          <button class="btn" onclick={ask} disabled={!question.trim()}>{$t("send")}</button>
        </div>
      {/if}
      {#if sent}<p class="ok">{$t("msgSent")}</p>{/if}
    {:else if gratis}
      {#each options as o, i}
        <label class="field">{o.name}<select bind:value={choices[i]}><option value={undefined}>{$t("choose")}</option>{#each o.values as v}<option value={v}>{v}</option>{/each}</select></label>
      {/each}
      <PersAsk product={product.value} {cur} bind:answers bind:files />
      <button class="btn cta" onclick={getFree} disabled={busy || !choicesOk || !persOk}>{$t("freeGet")}</button>
      {#if msg}<p class="err">{msg}</p>{/if}
    {:else if !buying}
      {#each options as o, i}
        <label class="field">{o.name}<select bind:value={choices[i]}><option value={undefined}>{$t("choose")}</option>{#each o.values as v}<option value={v}>{v}</option>{/each}</select></label>
      {/each}
      <PersAsk product={product.value} {cur} bind:answers bind:files />
      {#if physical && !soldOut}
        <label class="field">{$t("quantity")}<select bind:value={qty}>{#each Array.from({ length: maxQty }, (_, i) => i + 1) as n}<option value={n}>{n}</option>{/each}</select></label>
      {/if}
      {#if methods.length}<p class="muted small">{$t("payAccepted")}: {methods.map(m => $t(methodKey(m) as any)).join(", ")}</p>{:else if store && !siteCard}<p class="vac">{$t("noPayYet")}</p>{/if}
      {#if siteCard}<a class="btn cta" href={`${SITE_URL}/shop/p/${product.key}`} target="_blank" rel="noreferrer">{$t("paySite")} ↗</a>{/if}
      {#if canCart && !soldOut}
        <button class="btn cta" onclick={toCart} disabled={!store || !choicesOk || !persOk}>{$t("addToCart")}</button>
        {#if added}<p class="ok">✓ {$t("addedToCart")} <button class="more" onclick={viewCart}>{$t("viewCart")}</button></p>{/if}
        <button class="ghost wide" onclick={() => (buying = true)} disabled={!store || !methods.length || !choicesOk || !persOk}>{$t("buyNow")}</button>
      {:else}
        {#if methods.length || !siteCard}<button class="btn cta" onclick={() => (buying = true)} disabled={!store || soldOut || !methods.length || !choicesOk || !persOk}>{soldOut ? $t("soldOut") : $t("buy")}</button>{/if}
      {/if}
      {#if choicesOk && notSold}<p class="muted small">{$t("comboNotSold")}</p>{:else if soldOut}<RestockAsk productId={product.key} {mine} />{/if}
      {#if favOffer}<p class="offer">♥ {fill($t("offerFav"), favOffer.percent)} <code>{favOffer.code}</code></p>{/if}
      {#if store?.value.bundles?.length}<p class="small muted">{store.value.bundles.map(b => b.min_items ? fill($t("bundleItems"), b.min_items, b.percent) : fill($t("bundleAmount"), `${b.min_amount} ${cur}`, b.percent)).join(" · ")}</p>{/if}
      {#if store?.value.free_ship_over && physical && Number(shippingFiat)}<p class="small muted">🚚 {fill($t("fsLine"), money({ ...product.value, price_hot: "", price_fiat: store.value.free_ship_over }))}{store.value.free_ship_countries?.length ? ` (${store.value.free_ship_countries.map(countryName).join(", ")})` : ""}</p>{/if}
      {#each sets as s}
        <div class="setbox"><b>🧺 {fill($t("setLine"), s.name || $t("setT"), s.percent)}</b>
          {#each s.products.filter(x => !sameHash(x, product.hash)).map(titleOf) as other}{#if other}<button class="link" onclick={() => open(other)}>+ {other.value.title}</button>{/if}{/each}</div>
      {/each}
      {#if options.length && !choicesOk && methods.length}<p class="muted small">{$t("pickOptions")}</p>{/if}
      {#if !persOk && choicesOk}<p class="muted small">{$t("persNeeded")}</p>{/if}
      <button class="ghost wide" onclick={() => (asking = !asking)}>{$t("askSeller")}</button>
      {#if store?.value.custom_orders}<button class="ghost wide" onclick={() => { asking = true; question = fill($t("customAsk"), product.value.title); }}>{$t("customReq")}</button>{/if}
      {#if asking}
        <div class="askbox">
          <textarea rows="3" bind:value={question} maxlength="2000" placeholder={$t("askPh")}></textarea>
          <button class="btn" onclick={ask} disabled={!question.trim()}>{$t("send")}</button>
        </div>
      {/if}
      {#if sent}<p class="ok">{$t("msgSent")}</p>{/if}
      {#if msg}<p class="err">{msg}</p>{/if}
    {:else if store}
      <div class="pay">
        <div class="ph"><h2>{$t("payTitle")}</h2><button class="link" onclick={() => (buying = false)}>{$t("back")}</button></div>
        {#if options.length}<p class="muted small">{options.map((o, i) => `${o.name}: ${choices[i]}`).join(" · ")}</p>{/if}
        {#if answered.some(Boolean)}<p class="muted small">{$t("persTitle")}: {[...answers.filter(x => x?.trim()), ...files.map(f => f.name)].join(" · ")}</p>{/if}
        {#if physical}
          <p class="muted small">{$t("quantity")}: {qty}</p>
        {/if}
        {#if methods.length > 1}
          <div class="methods" role="radiogroup" aria-label={$t("payWith")}>
            {#each methods as m}
              <button role="radio" aria-checked={method === m} class:on={method === m} onclick={() => (method = m)}>
                {$t(methodKey(m) as any)}</button>
            {/each}
          </div>
        {/if}
        {#if physical && !pickup}
          {#if method !== "hot"}
            <label>{$t("shipCountryQ")}<select bind:value={country}><option value="">{$t("choose")}</option>{#each countries as c}<option value={c.code}>{c.name}</option>{/each}</select></label>
          {/if}
          <label>{$t("address")}<textarea rows="4" bind:value={address} maxlength="1500"></textarea></label>
          <p class="muted small">🔒 {$t("addressNote")}</p>
          <GiftAsk bind:gift bind:message={giftText} />
        {/if}
        {#if method === "hot"}
          <p>{$t("payStep1")}</p>
          <p class="small warn">⚠ {$t("protHot")}</p>
          <div class="row"><code>{total} HOT</code>{#if physical}<span class="muted small">{$t("total")}: {qty} × {product.value.price_hot} + {shippingHot}</span>{/if}</div>
          <div class="row"><code class="addr">{store.value.wallet_address}</code>
            <button class="ghost" onclick={() => copy(store!.value.wallet_address, "a")}>{copied === "a" ? $t("copied") : $t("copy")}</button></div>
          <p class="muted small">{net.label}</p>
          {#if injected()}
            <button class="btn" onclick={payInBrowser} disabled={busy}>{$t("payWallet")}</button>
          {:else}
            <p class="muted small">{$t("walletMissing")}</p>
          {/if}
          <p>{$t("payStep2")}</p>
          <label>{$t("yourWallet")}<input bind:value={wallet} placeholder="0x…" spellcheck="false" /></label>
          <label>{$t("txId")}<input bind:value={tx} placeholder="0x…" spellcheck="false" /></label>
        {:else}
          {#if quote}<PriceBox store={store.value} q={quote} {country} {physical} shipped={physical && !pickup} bind:code bind:upgrade bind:wrap />{/if}
          <div class="row"><span>{$t("amountDue")}:</span><code>{fiat} {cur}</code></div>
          {#if pickup}
            <p>{fill($t("pickupStep"), store.value.pickup ?? "")}</p>
            <p class="small warn">🤝 {$t("protCash")}</p>
            <label>{$t("pickupNote")}<input bind:value={payNote} maxlength="300" /></label>
          {:else}
            <p>{method === "card" ? $t("cardStep") : $t("paypalStep")}</p>
            <p class="small warn">🛡 {method === "card" ? $t("protCard") : $t("protPaypal")}</p>
            <a class="btn" href={method === "card" ? store.value.card_link : paypalUrl} target="_blank" rel="noreferrer">{method === "card" ? $t("openCard") : $t("openPaypal")} ↗</a>
            <label>{$t("payNote")}<input bind:value={payNote} maxlength="300" /></label>
            <p class="muted small">{$t("fiatWait")}</p>
          {/if}
        {/if}
        <button class="btn" onclick={placeOrder} disabled={busy || !canOrder}>{busy ? $t("saving") : method === "hot" || pickup ? $t("placeOrder") : $t("iPaid")}</button>
        {#if msg}<p class="err">{msg}</p>{/if}
      </div>
    {/if}

    <details>
      <summary>{$t("itemDetails")}</summary>
      <ul class="facts">
        <li><span class="ic" aria-hidden="true">✋</span>{physical ? fill($t("madeBy"), store?.value.name ?? "…") : fill($t("digitalBy"), store?.value.name ?? "…")}</li>
        {#if physical && product.value.processing_days}<li><span class="ic" aria-hidden="true">◷</span>{fill($t("readyIn"), product.value.processing_days)}</li>{/if}
      </ul>
      {#if attrRows.length}<dl class="attrs">{#each attrRows as [k, v]}<dt>{k}</dt><dd>{v}</dd>{/each}</dl>{/if}
      <p class="desc" class:clip={longDesc && !descOpen}>{description}</p>
      {#if longDesc}<button class="more" onclick={() => (descOpen = !descOpen)}>{descOpen ? $t("showLess") : $t("learnMore")}</button>{/if}
      {#if product.value.tags?.filter(x => !x.startsWith("sub:")).length}<div class="tags">{#each product.value.tags.filter(x => !x.startsWith("sub:")) as tg}<button onclick={() => search(tg)}>{tg}</button>{/each}</div>{/if}
    </details>
    {#if physical || store?.value.policies}
      <details>
        <summary>{$t("shipReturns")}</summary>
        {#if physical}
          <ul class="facts">
            {#if product.value.processing_days}<li>{fill($t("readyIn"), product.value.processing_days)}</li>{/if}
            {#if store?.value.location}<li>{fill($t("shipsFrom"), store.value.location)}</li>{/if}
            <li>{product.value.ships_to?.length ? fill($t("shipsOnly"), product.value.ships_to.join(", ")) : $t("worldwide")}</li>
          </ul>
        {/if}
        {#if store?.value.policies}<p class="desc pol">{store.value.policies}</p>{/if}
      </details>
    {/if}

    {#if store}
      <div class="meet">
        <h2>{$t("meetSeller")}</h2>
        <div class="mrow">
          <button class="mlogo" onclick={() => openShop(store!.key)} aria-label={store.value.name}>{#if store.value.logo?.startsWith("data:image/")}<img src={store.value.logo} alt="" />{:else}{store.value.name.charAt(0).toUpperCase()}{/if}</button>
          <div>
            <button class="slink" onclick={() => openShop(store!.key)}>{store.value.name}</button>
            {#if store.value.tagline}<p class="muted small">{store.value.tagline}</p>{/if}
            {#if store.value.location}<p class="muted small">{store.value.location}</p>{/if}
          </div>
        </div>
        <p class="small">{#if shopReviews.length}<b>★ {shopAvg.toFixed(1)}</b> ({shopReviews.length}) · {/if}{fill($t("nItems"), shopItems.length + 1)}</p>
        {#if !mine}<button class="ghost wide" onclick={() => { asking = true; buying = false; window.scrollTo?.({ top: 0, behavior: "smooth" }); }}>{$t("askSeller")}</button>{/if}
      </div>
    {/if}
  </div>
</div>

<section class="revs">
  <h2>{$t("reviews")} {#if shopReviews.length}<span class="stars">{stars(shopAvg)}</span> <span class="muted">({shopReviews.length})</span>{/if}</h2>
  {#if !shopReviews.length}
    <div class="first"><b>{$t("firstReview")}</b><p class="muted">{$t("firstReviewP")}</p></div>
  {/if}
  {#each shopReviews.slice(0, 6) as r (r.key)}
    <div class="rev"><b class="stars">{stars(r.value.rating)}</b><p>{r.value.comment}</p>{#if r.value.photos?.length}<div class="rphotos">{#each r.value.photos.filter(x => typeof x === "string" && x.startsWith("data:image/")) as ph}<img src={ph} alt="" loading="lazy" />{/each}</div>{/if}
      <span class="muted small">{new Date(r.time).toLocaleDateString()}{#if sameHash(r.value.product_hash, product.hash)} · {$t("thisItem")}{/if}</span>
      {#if replies[r.key]}<div class="reply"><b>{fill($t("replyFrom"), store?.value.name ?? "")}</b><p>{replies[r.key]}</p></div>{/if}
      {#if mine && !r.value.carried}
        {#if replyOpen === r.key}
          <div class="askbox"><textarea rows="2" maxlength="800" bind:value={replyText[r.key]}></textarea>
            <button class="btn" onclick={() => sendReply(r)} disabled={!(replyText[r.key] ?? "").trim()}>{$t("send")}</button></div>
        {:else}<button class="more" onclick={() => { replyOpen = r.key; replyText[r.key] = replies[r.key] ?? ""; }}>{replies[r.key] ? $t("editReply") : $t("reply")}</button>{/if}
      {/if}</div>
  {/each}
</section>

{#if shopItems.length}
  <section>
    <div class="sh"><h2>{fill($t("moreFrom"), store?.value.name ?? "")}</h2>{#if store}<button class="ghost" onclick={() => openShop(store!.key)}>{$t("seeMore")}</button>{/if}</div>
    <div class="grid">
      {#each shopItems.slice(0, 6) as p (p.key)}
        <div class="cw"><Heart id={p.key} /><button class="card" onclick={() => open(p)}><div class="ci"><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
          <span class="ct">{$titleIn(p.value)}</span><b>{money(p.value)}</b></button></div>
      {/each}
    </div>
  </section>
{/if}

{#if similar.length}
  <section>
    <div class="sh"><h2>{$t("mayAlsoLike")}</h2><button class="ghost" onclick={() => search($t(product.value.category as any))}>{$t("seeMore")}</button></div>
    <div class="grid">
      {#each similar as p (p.key)}
        <div class="cw"><Heart id={p.key} /><button class="card" onclick={() => open(p)}><div class="ci"><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></div>
          <span class="ct">{$titleIn(p.value)}</span><b>{money(p.value, curOf[b64(p.value.store_hash)] ?? "")}</b></button></div>
      {/each}
    </div>
  </section>
{/if}

{#if related.length}
  <section>
    <h2>{$t("relatedSearches")}</h2>
    <div class="chips">{#each related as r}<button onclick={() => search(r)}>{r}</button>{/each}</div>
  </section>
{/if}

<p class="muted small listed">{fill($t("listedOn"), listed)}</p>
{/if}

<style>
  .vac { background: var(--warnbg); border-radius: 12px; padding: 12px 14px; margin: 0 0 10px; }
  .vac p { margin: 4px 0 0; }
  .saleline { margin: 0; }
  .setbox { border: 1px dashed var(--line); border-radius: 12px; padding: 10px 14px; display: grid; gap: 4px; justify-items: start; }
  .salepct { background: var(--okbg); color: var(--oktx); font-weight: 700; border-radius: 999px; padding: 2px 10px; font-size: 14px; }
  .now { color: var(--oktx); }
  .was { color: var(--soft); font-weight: 400; font-size: .7em; }
  .tags { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0; }
  .tags button { border: 1px solid var(--line); background: var(--bg); border-radius: 999px; padding: 4px 12px; cursor: pointer; font-size: 13px; }
  .reply { border-left: 3px solid var(--line); padding: 4px 0 4px 12px; margin: 8px 0; }
  .reply p { margin: 2px 0 0; }
  .rphotos { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0; } .rphotos img { width: 96px; height: 96px; object-fit: cover; border-radius: 12px; }
  .tools { background: var(--card); margin: -28px calc(-1 * max(16px, 2.4vw)) 18px; padding: 14px max(16px, 2.4vw); display: grid; gap: 6px; }
  .trow { display: flex; flex-wrap: wrap; gap: 6px 20px; }
  .tl { all: unset; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; color: var(--ink); }
  .tl:focus-visible { outline: 3px solid var(--blue); }
  .crumbs { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; align-items: center; margin: 6px 0 24px; font-size: 15px; }
  .crumbs button { all: unset; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
  .crumbs button:focus-visible { outline: 3px solid var(--blue); }
  .wrap { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(340px, 1fr); gap: clamp(24px, 4vw, 64px); max-width: 1400px; margin: 0 auto 48px; align-items: start; }
  @media (max-width: 900px) { .wrap { grid-template-columns: 1fr; } }
  .gal { display: grid; gap: 14px; align-content: start; position: sticky; top: 90px; }
  @media (max-width: 900px) { .gal { position: static; } }
  .thumbs { order: 2; display: flex; flex-wrap: wrap; gap: 10px; padding-left: 64px; }
  .gal.one .thumbs, .stage:not(:has(.arrow)) ~ .thumbs { padding-left: 0; }
  @media (max-width: 600px) { .thumbs { padding-left: 0; } }
  .thumbs button { all: unset; cursor: pointer; border-radius: 8px; overflow: hidden; outline: 2px solid transparent; outline-offset: 2px; opacity: .8; }
  .thumbs button.on { outline-color: var(--ink); opacity: 1; }
  .thumbs button:focus-visible { outline-color: var(--blue); }
  .thumbs img { width: 76px; height: 76px; object-fit: cover; display: block; }
  .thumbs .vt { width: 76px; height: 76px; display: grid; place-items: center; background: #111; color: #fff; font-size: 24px; }
  .pvid { width: 100%; height: 100%; object-fit: contain; background: #000; }
  .offer { background: #fff1e8; border-radius: 10px; padding: 10px 12px; font-size: 14px; color: #222; }
  .stage { position: relative; display: grid; grid-template-columns: 56px minmax(0, 1fr) 56px; align-items: center; gap: 8px; }
  .gal.one .stage, .stage:not(:has(.arrow)) { grid-template-columns: 1fr; }
  .arrow { width: 48px; height: 48px; border-radius: 50%; border: 0; background: #fff; box-shadow: 0 2px 10px rgba(0,0,0,.15); cursor: pointer; display: grid; place-items: center; color: #111; }
  .arrow:hover { box-shadow: 0 3px 14px rgba(0,0,0,.25); }
  .im { position: relative; border-radius: 14px; overflow: hidden; background: var(--card); aspect-ratio: 1 / 1; display: grid; }
  .im :global(img), .im :global(svg) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .buy { display: grid; gap: 12px; }
  .buy h1 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-weight: 700; font-size: clamp(21px, 1.7vw, 26px); letter-spacing: -.01em; line-height: 1.25; margin: 0; text-wrap: pretty; }
  .buy h1.long { font-size: clamp(19px, 1.35vw, 22px); }
  .big { font-size: 28px; font-weight: 700; margin: 0; }
  .or { color: var(--soft); font-weight: 500; }
  .seller { margin: 0; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .slink { all: unset; cursor: pointer; font-weight: 700; }
  .slink:hover { text-decoration: underline; }
  .slink:focus-visible { outline: 3px solid var(--blue); }
  .stars { color: var(--ink); letter-spacing: 1px; font-size: 15px; }
  .facts { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
  .facts li { display: flex; gap: 10px; align-items: baseline; }
  .ic { width: 16px; flex: none; text-align: center; color: var(--blue); font-size: 12px; }
  .ic.ok { color: var(--blue); font-size: 15px; font-weight: 700; }
  .field { display: grid; gap: 6px; font-weight: 600; }
  .field select { min-height: 54px; font-weight: 400; border: 1.5px solid var(--line); }
  .cta { width: 100%; min-height: 58px; font-size: 17px; }
  .wide { width: 100%; min-height: 50px; }
  .askbox { display: grid; gap: 8px; }
  .ok { color: var(--ok); font-weight: 600; }
  .note { background: var(--card); padding: 12px; border-radius: 10px; margin: 0; }
  details { border-top: 1px solid var(--line); padding: 14px 0 4px; }
  .attrs { display: grid; grid-template-columns: minmax(120px, max-content) 1fr; gap: 8px 18px; margin: 12px 0; }
  .attrs dt { color: var(--soft); }
  .attrs dd { margin: 0; font-weight: 600; }
  summary { cursor: pointer; font-weight: 700; font-size: 18px; list-style: none; display: flex; justify-content: space-between; }
  summary::after { content: "⌄"; font-size: 20px; line-height: 1; }
  details[open] summary::after { content: "⌃"; }
  details > :not(summary) { margin-top: 12px; }
  .desc { white-space: pre-wrap; line-height: 1.55; }
  .desc.clip { max-height: 9.3em; overflow: hidden; -webkit-mask-image: linear-gradient(#000 60%, transparent); mask-image: linear-gradient(#000 60%, transparent); }
  .pol { font-size: 15px; }
  .more { all: unset; cursor: pointer; font-weight: 700; text-decoration: underline; }
  .meet { border-top: 1px solid var(--line); padding-top: 16px; display: grid; gap: 10px; }
  .meet h2 { font-size: 20px; margin: 0; }
  .mrow { display: flex; gap: 14px; align-items: center; }
  .mrow p { margin: 2px 0 0; }
  .mlogo { all: unset; cursor: pointer; width: 64px; height: 64px; border-radius: 10px; overflow: hidden; background: var(--card); display: grid; place-items: center; font-weight: 700; font-size: 24px; flex: none; }
  .mlogo img { width: 100%; height: 100%; object-fit: cover; }
  .pay { border: 1px solid var(--line); border-radius: 16px; padding: 18px; display: grid; gap: 10px; }
  .pay h2 { margin: 0; font-size: 20px; }
  .ph { display: flex; justify-content: space-between; align-items: center; }
  .warn { background: var(--card); border-radius: 10px; padding: 8px 10px; }
  textarea { width: 100%; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  code { background: var(--card); padding: 8px 10px; border-radius: 8px; font-size: 15px; }
  .addr { overflow-wrap: anywhere; }
  .methods { display: flex; gap: 8px; flex-wrap: wrap; }
  .methods button { border: 1.5px solid var(--line); background: var(--bg); border-radius: 999px; padding: 10px 18px; font-weight: 600; cursor: pointer; min-height: 44px; }
  .methods button.on { border-color: var(--ink); background: var(--ink); color: var(--bg); }
  a.btn { text-decoration: none; justify-self: start; }
  section { max-width: 1400px; margin: 0 auto 40px; }
  section h2 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-weight: 400; font-size: 28px; letter-spacing: -.01em; }
  .sh { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .revs { max-width: 900px; margin-left: max(0px, calc((100% - 1400px) / 2)); }
  .first { background: var(--card); border-radius: 14px; padding: 16px 18px; }
  .first p { margin: 4px 0 0; }
  .rev { border-bottom: 1px solid var(--line); padding: 14px 0; }
  .rev p { margin: 6px 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 22px 16px; }
  .card { all: unset; cursor: pointer; display: grid; gap: 6px; align-content: start; }
  .card:focus-visible { outline: 3px solid var(--blue); outline-offset: 4px; border-radius: 12px; }
  .ci { border-radius: 12px; overflow: hidden; aspect-ratio: 1 / 1; background: var(--card); display: grid; }
  .ci :global(img), .ci :global(svg) { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .25s; }
  .card:hover .ci :global(img) { transform: scale(1.03); }
  .ct { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .card b { font-size: 17px; }
  .chips { display: flex; flex-wrap: wrap; gap: 10px; }
  .chips button { border: 0; background: var(--card); border-radius: 999px; padding: 14px 22px; font-weight: 600; font-size: 15px; cursor: pointer; }
  .chips button:hover { background: var(--hover); }
  .listed { max-width: 1400px; margin: 0 auto; }
  @media (prefers-reduced-motion: reduce) { .ci :global(img) { transition: none; } }
  .cw { position: relative; display: grid; }
</style>
