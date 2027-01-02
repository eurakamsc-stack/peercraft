<script lang="ts" module>
  export type ShopPart = "all" | "basics" | "info" | "pay" | "sales" | "options" | "policies";
</script>

<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  import AttrFields from "./AttrFields.svelte";
  import MadeHow from "./MadeHow.svelte";
  import ChoiceTable from "./ChoiceTable.svelte";
  import { comboKey, emptyChoices, following, howMany, readChoices, type Choices } from "../lib/choices";
  import PersEdit from "./PersEdit.svelte";
  import OptLists from "./OptLists.svelte";
  import { emptyOwn, readOwn, writeOwn } from "../lib/ownnotes";
  import { parsePers, PERS_MAX } from "../lib/pers";
  import { itemSale, keepSales, makeSale, ownSales, restoreOwnSales, untouched, withoutSale, withSale, type ItemSale } from "../lib/itemsale";
  import { cleanAttrs, fromAi, loadAttrs, optPhotos, packOptPhotos, saveAttrs, type Attrs } from "../lib/attrs";
  import PolicyTabs from "./PolicyTabs.svelte";
  import { CURRENCIES, DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES, b64, combinations, isPhysical, item, MAX_COMBINATIONS, MAX_FILES, saleNow, sameHash, type Api, type Discount, type FileInfo, type Item, type Product, type Store } from "../lib/api";
  import { connectWallet, injected, isAddress } from "../lib/eth";
  import { MAX_PHOTOS, photoCount, placePhotos, placeVideos } from "../lib/media";
  import { fmtSize, imageToDataUrl, MAX_FILE, readFile } from "../lib/files";
  import { dayEnd, dayStart, dayText } from "../lib/dates";
  import { countryName, readCountries } from "../lib/countries";
  import { fill, lang, t } from "../lib/i18n";
  import { childStrict, publicText, textTopics } from "../lib/safety";
  import { guessSub, subName, subOfTags, subsOf } from "../lib/subcats";
  import Cover from "./Cover.svelte";
  import { faqOf, withShopFacts, type Faq } from "../lib/shopfaq";
  import ShopFaqEdit from "./ShopFaqEdit.svelte";
  import { focusOf, madeOf, MAX_MORE, moreSize, readMore, withMore } from "../lib/more";
  import { FREE_PRICE, isFree } from "../lib/free";
  import GiftCards from "./GiftCards.svelte";
  import CoverFocus from "./CoverFocus.svelte";
  import Translations from "./Translations.svelte";
  import ListingWizard from "./ListingWizard.svelte";
  import Gaps from "./Gaps.svelte";
  import { findChoice } from "../lib/gaps";
  import AiFill, { type AiResult, type Answers } from "./AiFill.svelte";
  import ImportProducts from "./ImportProducts.svelte";
  import Backup from "./Backup.svelte";
  import ShopPreview from "./ShopPreview.svelte";
  import ShopLook from "./ShopLook.svelte";
  import { saveVacReply, vacReply } from "../lib/autoreply";
  import LivePreview from "./LivePreview.svelte";
  import { emptyLook, loadLook, saveLook, type Look } from "../lib/look";
  import StripeConnect from "./StripeConnect.svelte";
  import TaxSettings from "./TaxSettings.svelte";
  import { isSitePayLink, sitePayLink } from "../lib/stripeconnect";
  import { nameKey, takenBy } from "../lib/shopname";
  import { IYZI_LINK, isIyziLink, withIyzi, readLinks, withLinks, neededTotals, isIyziPayUrl } from "../lib/iyzico";
  import { taxProblem, type TaxInfo } from "../lib/tax";
  import ShopPage from "./ShopPage.svelte";

  let { api, filter = "", mode = "listings", part = "all", editShop = () => {}, saved = () => {}, nav = () => {} }: { api: Api; filter?: string; mode?: "listings" | "edit"; part?: ShopPart; editShop?: () => void; saved?: () => void; nav?: (v: "set-shipping" | "set-info") => void } = $props();
  // Edit shop is split into the Shop Manager pages: Settings > Your shop / Info & appearance / Options / Policies,
  // Finances > Payment settings, Marketing > Sales and discounts. A new shop sees everything at once.
  const show = (x: ShopPart) => !store || part === "all" || part === x;
  let ef = $state("");
  const partTitle: Record<ShopPart, string> = { all: "editShop", basics: "nYourShop", info: "nInfo", pay: "nPaySettings", sales: "pYourCodes", options: "", policies: "nPolicies" };

  let store = $state<Item<Store> | null>(null);
  let livePrev = $state(false), shopPrev = $state(false);
  let shopLook = $state<Look>(emptyLook());
  /** Shop home editor (Info & appearance): which part's drawer is open. */
  let drawer = $state<"" | "banner" | "head" | "announce" | "featured" | "about" | "sections">("");
  let lookReady = $state(false);
  // Automatic answer to messages while on vacation (kept on this computer).
  let vac = $state(vacReply());
  $effect(() => saveVacReply($state.snapshot(vac)));
  // Klarna: switched on by the seller in their own Stripe account; we only show buyers that it is there.
  let klarna = $state(false);
  let klarnaWas = false;
  let taxInfo = $state<TaxInfo>({ tax: false, c: "", p: "", ids: {} });
  let taxWas = "";
  async function saveShopLook() {
    const l = $state.snapshot(shopLook) as Look;
    if (l.banner.kind === "collage" && l.banner.images.length < 2) throw new Error($t("lkNeed2"));
    shopLook = await saveLook(store!.key, l);
  }
  let loaded = $state(false);
  let products: Item<Product>[] = $state([]);
  // Listings page state.
  let q = $state("");
  $effect(() => { q = filter; });
  let layout = $state<"grid" | "list">((() => { try { return localStorage.getItem("peercraft.listLayout") === "list" ? "list" : "grid"; } catch { return "grid"; } })());
  $effect(() => { try { localStorage.setItem("peercraft.listLayout", layout); } catch {} });
  let sort = $state<"new" | "old" | "az" | "za" | "plow" | "phigh" | "stock" | "stockhi">("new");
  // More filters: a tag, with or without video, listings with few photos.
  let tagFilter = $state("");
  let videoFilter = $state<"" | "yes" | "no">("");
  let fewPhotos = $state(false);
  const FEW = 4;
  const photosOf = (v: Product) => (v.cover_image ? 1 : 0) + (v.images?.length ?? 0) + (v.more_photos?.length ?? 0);
  const ownTags = (v: Product) => (v.tags ?? []).filter(x => !x.startsWith("sub:"));
  let allTags = $derived([...new Set(products.flatMap(x => ownTags(x.value)))].sort((a, b) => a.localeCompare(b)));
  const codesOf = (key: string) => { const o = readOwn(key); return [o.sku, ...Object.values(o.by)].join(" "); };
  let status = $state<"all" | "active" | "soldout" | "drafts">("all");
  let onlyFeatured = $state(false);
  let secFilter = $state("");
  let profFilter = $state("");
  let picked = $state<string[]>([]);
  let formOpen = $state(false);
  // A new listing starts as the step-by-step questions (ListingWizard.svelte); "full form" shows everything.
  let wiz = $state(false);
  let previewing = $state(false);
  const isSoldOut = (x: Item<Product>) => isPhysical(x.value) && x.value.stock === 0;
  const priceNum = (x: Item<Product>) => Number(x.value.price_fiat || x.value.price_hot || 0);
  let visible = $derived.by(() => {
    const needle = q.trim().toLowerCase();
    const list = products.filter(x =>
      (!needle || [x.value.title, x.value.description, ownTags(x.value).join(" "), codesOf(x.key)].join(" ").toLowerCase().includes(needle)) &&
      status !== "drafts" && (status === "all" || (status === "soldout") === isSoldOut(x)) &&
      (!tagFilter || ownTags(x.value).includes(tagFilter)) && (!videoFilter || (videoFilter === "yes") === !!x.value.videos?.length) &&
      (!fewPhotos || photosOf(x.value) < FEW) && (!onlyFeatured || x.value.featured) && (!secFilter || x.value.section === secFilter) &&
      (!profFilter || (profFilter === "__none" ? !profileOf[x.key] : profileOf[x.key] === profFilter)));
    const by: Record<typeof sort, (a: Item<Product>, b: Item<Product>) => number> = {
      new: (a, b) => b.time - a.time, old: (a, b) => a.time - b.time, az: (a, b) => a.value.title.localeCompare(b.value.title), za: (a, b) => b.value.title.localeCompare(a.value.title),
      plow: (a, b) => priceNum(a) - priceNum(b), phigh: (a, b) => priceNum(b) - priceNum(a),
      stock: (a, b) => (a.value.stock ?? 1e9) - (b.value.stock ?? 1e9), stockhi: (a, b) => (b.value.stock ?? -1) - (a.value.stock ?? -1),
    };
    return [...list].sort(by[sort]);
  });
  function stockText(x: Item<Product>) {
    if (!isPhysical(x.value)) return $t("kindDigital");
    if (x.value.stock == null) return $t("madeToOrder");
    return x.value.stock === 0 ? $t("soldOut") : fill($t("inStock"), x.value.stock);
  }
  function priceText(x: Item<Product>) {
    const cur = store?.value.currency;
    if (isFree(x.value)) return $t("freePrice");
    if (x.value.price_fiat && cur) { try { return Number(x.value.price_fiat).toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${x.value.price_fiat} ${cur}`; } }
    return x.value.price_hot ? `${x.value.price_hot} HOT` : "";
  }
  const PER_PAGE = 40;
  let page = $state(0);
  let pages = $derived(Math.ceil(visible.length / PER_PAGE));
  $effect(() => { if (page > 0 && page >= pages) page = 0; });
  let pageItems = $derived(visible.slice(page * PER_PAGE, (page + 1) * PER_PAGE));
  async function toggleStar(pr: Item<Product>) {
    msg = "";
    try { await saveProductValue(pr, { ...pr.value, featured: !pr.value.featured }); await load(); } catch (e: any) { msg = e?.message ?? String(e); }
  }
  function copyListing(pr: Item<Product>) {
    editProduct(pr);
    editingProduct = null;
    p.title = (p.title + " " + $t("copySuffix")).slice(0, 140);
  }
  const togglePick = (k: string) => { picked = picked.includes(k) ? picked.filter(x => x !== k) : [...picked, k]; };
  /** The files of each digital listing. */
  let files: Record<string, FileInfo[]> = $state({});
  let editing = $state(false);
  const emptyStore = { name: "", description: "", wallet_address: "", logo: "", currency: "USD", card_link: "", paypal_me: "",
    banner: "", tagline: "", location: "", announcement: "", policies: "", sections: [] as string[],
    pickup: "", discounts: [] as Discount[], sale_percent: 0, sale_until: 0, sale_from: 0, sale_countries: [] as string[], vacation: false, vacation_note: "" };
  /** Sale as typed: percent and end date (yyyy-mm-dd, "" = open-ended). */
  let sale = $state({ on: false, percent: "15", from: "", until: "", countries: "" });
  let s = $state({ ...emptyStore });
  // iyzico ready links: one per amount, typed next to the amounts the listings need (see iyzico.ts).
  let linkText = $state<Record<string, string>>({});
  const IYZI_CUR = ["TRY", "USD", "EUR", "GBP", "CHF", "NOK", "RUB"];
  function setLink(c: number, v: string) {
    linkText[c] = v;
    const l = readLinks((s as Store).more);
    if (!v.trim()) delete l[c]; else if (isIyziPayUrl(v)) l[c] = v.trim(); else return;
    (s as Store).more = withLinks((s as Store).more, l);
  }
  const needed = $derived(isIyziLink(s.card_link)
    ? neededTotals({ ...(s as Store), sets: [], sale_percent: sale.on ? Number(sale.percent) || 0 : 0, sale_from: sale.on ? dayStart(sale.from) : 0, sale_until: sale.on ? dayEnd(sale.until) : 0, sale_countries: sale.on ? readCountries(sale.countries) : [] },
        products.map(x => x.value), $t("iyziOther"), $t("iyziAll"))
    : []);
  const savedLinks = $derived(readLinks((s as Store).more));
  let showImport = $state(false);
  // "Complete my listings": choices that are only in the text (lib/gaps.ts).
  let showGaps = $state(false);
  let textOnly = $derived(products.filter(x => !x.value.options?.length && findChoice(x.value.description)).length);
  // A shop that isn't created yet is kept on this computer while it is typed, so nothing is lost.
  const SHOP_DRAFT = "peercraft.shopDraft";
  let draftNote = $state("");
  function restoreShopDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(SHOP_DRAFT) || "null");
      if (!d?.s) return;
      s = { ...emptyStore, ...d.s }; sectionsText = d.sectionsText ?? ""; discs = d.discs ?? []; sale = d.sale ?? sale;
      draftNote = $t("shopDraftBack");
    } catch {}
  }
  function keepShopDraft() {
    if (store || !loaded) return;
    const d = { s: $state.snapshot(s), sectionsText, discs: $state.snapshot(discs), sale: $state.snapshot(sale) };
    if (!d.s.name && !d.s.description && !d.s.paypal_me && !d.s.card_link && !d.s.logo && !d.s.banner) return;
    try { localStorage.setItem(SHOP_DRAFT, JSON.stringify(d)); draftNote = $t("shopDraftKept"); }
    catch { try { localStorage.setItem(SHOP_DRAFT, JSON.stringify({ ...d, s: { ...d.s, banner: "", logo: "" } })); draftNote = $t("shopDraftKept"); } catch {} }
  }
  $effect(() => { JSON.stringify([s, sectionsText, discs, sale]); const id = setTimeout(keepShopDraft, 600); return () => clearTimeout(id); });
  let sectionsText = $state("");
  // What the shop page would look like with the changes typed so far (preview).
  let liveStore = $derived({ ...$state.snapshot(s), sections: [...new Set(sectionsText.split("\n").map(x => x.trim()).filter(Boolean))].slice(0, 20) } as Store);
  /** Discount codes as typed. */
  type CodeForm = { code: string; gives: "percent" | "amount" | "ship"; percent: string; amount: string; from: string; to: string; min: string; uses: string };
  let faq = $state<Faq[]>([]);
  let discs = $state<CodeForm[]>([]);
  const newCode = (): CodeForm => ({ code: "", gives: "percent", percent: "10", amount: "5", from: "", to: "", min: "", uses: "" });
  /** What is wrong with a code as typed ("" = fine; a line without a code is left out). */
  function codeError(d: CodeForm) {
    const code = d.code.trim();
    if (!code) return "";
    if (!/^[A-Za-z0-9]{3,20}$/.test(code) || discs.some(x => x !== d && x.code.trim().toUpperCase() === code.toUpperCase())) return "cdBadCode";
    if (d.gives === "percent" && !(Number(d.percent) >= 1 && Number(d.percent) <= 90)) return "cdBadPercent";
    if ((d.gives === "amount" && !(fiatOk(d.amount.trim()) && Number(d.amount) > 0)) || (d.min.trim() && !fiatOk(d.min.trim()))) return "cdBadAmount";
    if (d.uses.trim() && !(/^\d{1,6}$/.test(d.uses.trim()) && Number(d.uses) > 0)) return "cdBadUses";
    return d.from && d.to && d.from > d.to ? "cdBadDates" : "";
  }
  const cleanDiscounts = (): Discount[] => $state.snapshot(discs).filter(d => d.code.trim()).slice(0, 10).map(d => ({
    code: d.code.trim().toUpperCase(), percent: d.gives === "percent" ? Math.round(Number(d.percent)) : 0,
    amount: d.gives === "amount" ? d.amount.trim() : "", free_shipping: d.gives === "ship",
    starts: dayStart(d.from), ends: dayEnd(d.to), min_total: d.min.trim(), max_uses: Number(d.uses.trim() || 0),
  }));
  const emptyProduct = () => ({ title: "", description: "", price_hot: "", price_fiat: "", category: "templates", more: "", cover_image: "",
    images: [] as string[], section: "", featured: false });
  let p = $state(emptyProduct());
  /** Options as typed: name + comma-separated choices. */
  const emptyOpts = () => Array.from({ length: 3 }, () => ({ name: "", values: "" }));
  let opts = $state(emptyOpts());
  /** Tags, personalization and per-choice prices/stock, as typed. */
  const emptyMore = () => ({ tags: "", pers: "", persReq: false, persPrice: "", persExtra: [] as { prompt: string; required: boolean; price: string }[], prices: emptyChoices(), stocks: emptyChoices() });
  let more = $state(emptyMore());
  let sub = $state("");
  let attrs = $state<Attrs>({});
  // The seller's own notes (stock code, packed weight and size): lib/ownnotes.ts.
  let own = $state(emptyOwn());
  // Goes up each time the form is filled or emptied, so a late answer can't land in another listing.
  let formTurn = 0;
  // Questions asked on the shop's other listings, to use again with one click.
  let askedBefore = $derived([...new Set(products.flatMap(x => [x.value.personalization ?? "", ...(x.value.extra_personalization ?? []).map(f => f.prompt)]).map(x => x.trim()).filter(Boolean))]
    .filter(q => q !== more.pers.trim() && !more.persExtra.some(f => f.prompt.trim() === q)));
  function askAgain(q: string) {
    if (!q) return;
    if (!more.pers.trim()) more.pers = q;
    else if (more.persExtra.length < 4) more.persExtra = [...more.persExtra, { prompt: q, required: false, price: "" }];
  }
  // Photo per choice: null = off; o = which option, m = value -> photo (data URL).
  let optPics = $state<{ o: number; m: Record<string, string> } | null>(null);
  let picValues = $derived(optPics ? valuesOf(optPics.o) : []);
  let listingPhotos = $derived([p.cover_image, ...p.images].filter(x => x?.startsWith("data:image/")));
  function valuesOf(i: number) { return [...new Set((opts[i]?.values ?? "").split(",").map(v => v.trim().slice(0, 40)).filter(Boolean))].slice(0, 70); }
  function takeAttrs(a: Attrs) {
    attrs = a;
    const x = optPhotos(a);
    optPics = x ? { o: x.o, m: Object.fromEntries(Object.entries(x.m).filter(([, n]) => listingPhotos[n]).map(([v, n]) => [v, listingPhotos[n]])) } : null;
  }
  const attrsToSave = (category: string): Attrs => ({
    ...cleanAttrs($state.snapshot(attrs) as Attrs, category, sub),
    ...(optPics ? packOptPhotos(optionPlace(optPics.o), $state.snapshot(optPics.m), picValues, listingPhotos) : {}),
  });
  // Empty options are dropped when saving, so the ones after them move up.
  const usable = (i: number) => !!opts[i].name.trim() && valuesOf(i).length > 0;
  const optionPlace = (i: number) => opts.slice(0, i).filter((_, j) => usable(j)).length;
  /** The options as typed, all three places kept (an unfinished one has no name or no choices). */
  let formOptions = $derived(opts.map((o, i) => ({ name: o.name.trim(), values: valuesOf(i) })));
  /** The filled table in the order the network keeps it. */
  function packChoices(c: Choices, value: (typed: string, off: boolean) => string): { on: number[]; list: string[] } {
    const on = following(c, formOptions);
    return on.length ? { on: on.map(optionPlace), list: combinations(formOptions, on).map(r => value((c.v[comboKey(r)] ?? "").trim(), !!c.off[comboKey(r)])) } : { on: [], list: [] };
  }
  let tooMany = $derived([more.prices, more.stocks].some(c => howMany(formOptions, following(c, formOptions)) > MAX_COMBINATIONS));
  // A subcategory belongs to one category: picking another category clears it.
  $effect(() => { if (sub && sub !== "other" && !subsOf(p.category).some(x => x.k === sub)) sub = ""; });
  let firstChoices = $derived(valuesOf(0));
  // "Write it for me from the photos": fill every field the AI could take from the seller's notes;
  // empty answers leave what the seller already typed.
  /** Shipping of the newest shipped listing: a new one usually goes out the same way. */
  let lastShipping = $derived.by(() => {
    const v = products.find(x => isPhysical(x.value) && (x.value.shipping_fiat ?? "") !== "")?.value;
    return v ? { shipping: v.shipping_fiat!, days: String(v.processing_days ?? 3), countries: [...(v.ships_to ?? [])] } : null;
  });
  /** What the seller said or answered goes into the form as it is. */
  function applyAnswers(a: Answers) {
    const persWas = !!more.pers;
    if (a.price !== undefined) p.price_fiat = a.price;
    if (a.shipping !== undefined) ship.shipping_fiat = a.shipping;
    if (a.stock !== undefined) ship.stock = a.stock;
    if (a.days !== undefined) ship.processing_days = a.days;
    if (a.countries) ship.ships_to = a.countries.join(", ");
    if (a.pers !== undefined) { more.pers = a.pers; more.persPrice = a.persPrice ?? ""; if (a.pers && !persWas) more.persReq = true; }
    if (a.options) opts = [0, 1, 2].map(i => a.options![i] ? { name: a.options![i].name, values: a.options![i].values.join(", ") } : { name: "", values: "" });
  }
  function applyAi(r: AiResult) {
    if (r.category && ((r.kind === "digital" ? DIGITAL_CATEGORIES : PHYSICAL_CATEGORIES) as readonly string[]).includes(r.category)) p.category = r.category;
    if (r.title) p.title = r.title;
    if (r.description) p.description = r.description;
    if (r.tags.length) more.tags = r.tags.join(", ");
    if (!subsOf(p.category).some(x => x.k === sub)) sub = guessSub(p.category, p.title, r.tags);
    // Details the seller filled in themselves stay.
    if (r.details?.length) attrs = { ...fromAi(r.details, p.category, sub), ...cleanAttrs($state.snapshot(attrs) as Attrs, p.category, sub), ...(attrs.optph ? { optph: attrs.optph } : {}) };
  }
  const cleanTags = (t: string) => [...new Set(t.split(",").map(x => x.trim().toLowerCase().slice(0, 20)).filter(Boolean))].slice(0, 13);
  /** The product being edited (original hash), or null when adding. */
  let editingProduct = $state<Item<Product> | null>(null);
  let kind = $state<"digital" | "physical">("physical");
  // A free digital listing (lib/free.ts): the smallest card price is kept and "free" goes in `more`.
  let free = $state(false);
  let canFree = $derived(!!store && (!!store.value.card_link || !!store.value.paypal_me));
  let ship = $state({ shipping_hot: "0", shipping_fiat: "0", stock: "", ships_to: "", processing_days: "3", shipping_extra_fiat: "0", rates: [] as { country: string; price: string; extra: string }[] });
  // Up to two listing videos (data URLs). They and photos 6 to 20 are kept apart from the
  // listing, so they arrive a moment after the form opens; saving waits for them.
  let videos = $state<string[]>([]);
  let loadingMedia = $state(false);
  const EXTRA_PHOTOS = MAX_PHOTOS - 1;
  async function onVideo(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    if (!/^video\/(mp4|webm)$/.test(f.type) || f.size > 2_200_000) { msg = $t("videoTooBig"); return; }
    const data = await new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = bad; r.readAsDataURL(f); });
    if (videos.length < 2 && !videos.includes(data)) videos = [...videos, data];
  }
  let cats = $derived(kind === "physical" ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES);
  $effect(() => { if (!(cats as readonly string[]).includes(p.category)) p.category = cats[0]; });
  /** A big file goes up in parts: say how far it is. */
  let upNote = $state("");
  const partNote = (i: number, all: number) => (upNote = fill($t("partsUp"), i + 1, all));
  /** Files picked in the form, not saved yet. */
  let pFiles: File[] = $state([]);
  const roomForFiles = $derived(MAX_FILES - pFiles.length - (editingProduct ? files[editingProduct.key]?.length ?? 0 : 0));
  function pickFiles(e: Event) {
    const el = e.target as HTMLInputElement, list = [...(el.files ?? [])];
    msg = list.some(f => f.size > MAX_FILE) ? $t("fileTooBig") : list.length > roomForFiles ? fill($t("fileMax"), MAX_FILES) : "";
    pFiles.push(...list.filter(f => f.size <= MAX_FILE).slice(0, Math.max(0, roomForFiles)));
    el.value = "";
  }
  async function dropFile(pr: Item<Product>, f: FileInfo) {
    if (!f.hash || !confirm(fill($t("fileDrop"), f.file_name))) return;
    try { await api.removeFile(f.hash); files[pr.key] = await api.fileList(pr.hash); } catch (e: any) { msg = e?.message ?? String(e); }
  }
  let busy = $state(false);
  // A new shop confirms the banned items list once (lib/safety.ts).
  let rulesOk = $state(false);
  /** The same banned-words check as the website, before anything is published. */
  function okToPublish(v: unknown): boolean {
    const text = publicText(v as Record<string, unknown>);
    const topics = textTopics(text);
    if (childStrict(text)) { msg = $t("sfChild"); return false; }
    if (topics.length) return confirm(fill($t("sfAsk"), $t("sfTopics")));
    return true;
  }
  let msg = $state("");
  let okMsg = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me()));
    store = mine.sort((a, b) => a.time - b.time)[0] ?? null;
    if (store) {
      const latest = await api.getStore(store.hash);
      if (latest) store = latest;
      products = (await api.productsForStore(store.hash)).sort((a, b) => b.time - a.time);
      if (part === "pay") { const key = store.key; loadLook(key, true).then(l => { klarna = !!l?.klarna; klarnaWas = klarna; taxInfo = { tax: !!l?.tax, c: l?.taxc ?? "", p: l?.taxp ?? "", ids: { ...(l?.taxids ?? {}) } }; taxWas = JSON.stringify(taxInfo); }); }
      if (part === "info" && !lookReady) { const key = store.key; loadLook(key, true).then(l => { shopLook = l ?? emptyLook(); lookReady = true; }); }
      if (part === "all") { const key = store.key; restoreOwnSales(key).then(endOldSales); }
      // File info only matters for digital items; fetch in the background so the page shows at once.
      for (const pr of products) if (pr.value.kind !== "physical") api.fileList(pr.hash).then(f => (files[pr.key] = f)).catch(() => {});
    }
    loaded = true;
  }
  // "Add my first item" in the first-run setup (Setup.svelte) opens the form at once.
  const askedNew = sessionStorage.getItem("peercraft.newListing") === "1";
  if (askedNew) sessionStorage.removeItem("peercraft.newListing");
  load().then(() => { if (mode === "edit" && store) startEdit(); else if (!store) restoreShopDraft(); else if (askedNew) newListing(); });

  function startEdit() {
    s = { ...emptyStore, ...store!.value } as typeof s;
    if (!s.currency) s.currency = "USD";
    sectionsText = (s.sections ?? []).join("\n");
    faq = faqOf(s as Store);
    discs = (s.discounts ?? []).map(d => ({ code: d.code, gives: d.free_shipping ? "ship" : d.amount ? "amount" : "percent", percent: String(d.percent || 10), amount: d.amount || "5",
      from: dayText(d.starts), to: dayText(d.ends), min: d.min_total ?? "", uses: d.max_uses ? String(d.max_uses) : "" }));
    sale = { on: !!s.sale_percent, percent: String(s.sale_percent || 15), from: dayText(s.sale_from), until: dayText(s.sale_until), countries: (s.sale_countries ?? []).join(", ") };
    editing = true;
  }

  function cleanOptions() {
    return $state.snapshot(formOptions).filter(o => o.name && o.values.length);
  }

  // Drafts and shipping profiles live on this computer only (no network change needed).
  type Draft = { id: string; kind: "digital" | "physical"; p: ReturnType<typeof emptyProduct>; ship: typeof ship; opts: typeof opts; more?: ReturnType<typeof emptyMore>; sub?: string; attrs?: Attrs; own?: ReturnType<typeof emptyOwn>; saved: number };
  type ShipProfile = { name: string; shipping_fiat: string; shipping_hot: string; ships_to: string; processing_days: string };
  const readLS = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  // A helper sent a new listing: it arrives among the drafts (lib/team.ts).
  $effect(() => { const f = () => (drafts = readLS("peercraft.drafts", [])); window.addEventListener("pc-drafts", f); return () => window.removeEventListener("pc-drafts", f); });
  const writeLS = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e: any) { msg = $t("draftTooBig"); } };
  let drafts = $state<Draft[]>(readLS("peercraft.drafts", []));
  let draftId = $state<string | null>(null);
  // Shipping profiles live in "peercraft.shipProfiles" (Settings > Shipping profiles). Early versions of
  // the listing form kept their own list under "peercraft.profiles": both are read and merged.
  function readProfiles(): ShipProfile[] {
    const all = [...readLS<ShipProfile[]>("peercraft.shipProfiles", []), ...readLS<ShipProfile[]>("peercraft.profiles", [])];
    return all.filter((x, i) => x && x.name && all.findIndex(y => y.name === x.name) === i);
  }
  let profiles = $state<ShipProfile[]>(readProfiles());
  let profileOf = $state<Record<string, string>>(readLS("peercraft.shipProfileOf", {}));
  let profileName = $state("");
  let profilePick = $state("");
  let draftMsg = $state("");
  function saveDraft() {
    const id = draftId ?? `d${Date.now()}`;
    const d: Draft = { id, kind, p: $state.snapshot(p), ship: $state.snapshot(ship), opts: $state.snapshot(opts), more: $state.snapshot(more),
      sub, attrs: { ...($state.snapshot(attrs) as Attrs), ...(optPics ? packOptPhotos(optPics.o, $state.snapshot(optPics.m), picValues, listingPhotos) : { optph: "" }) }, own: $state.snapshot(own), saved: Date.now() };
    drafts = [d, ...drafts.filter(x => x.id !== id)];
    writeLS("peercraft.drafts", drafts);
    draftId = id;
    draftMsg = $t("draftSaved");
    setTimeout(() => (draftMsg = ""), 2500);
  }
  /** Drafts saved before 0.8 had one price list and one stock list, both by the first option. */
  function draftMore(m: any): ReturnType<typeof emptyMore> {
    const { varyPrice, varyStock, ...rest } = m ?? {};
    const old = (yes: unknown, v: any) => (v?.on ? v : { ...emptyChoices(), on: yes ? [0] : [], v: v ?? {} });
    return { ...emptyMore(), ...rest, prices: old(varyPrice, rest.prices), stocks: old(varyStock, rest.stocks), persExtra: (rest.persExtra ?? []).map((f: any) => ({ price: "", ...f })) };
  }
  function openDraft(d: Draft) {
    cancelEdit(); pFiles = [];
    kind = d.kind; p = { ...emptyProduct(), ...d.p }; ship = Object.assign({ shipping_extra_fiat: "0", rates: [] }, d.ship); opts = emptyOpts().map((o, i) => ({ ...o, ...d.opts[i] })); more = draftMore(d.more);
    sub = d.sub ?? ""; takeAttrs({ ...(d.attrs ?? {}) }); own = { ...emptyOwn(), ...(d.own ?? {}) };
    draftId = d.id; formOpen = true; window.scrollTo({ top: 0 });
  }
  function dropDraft(id: string) {
    drafts = drafts.filter(x => x.id !== id);
    writeLS("peercraft.drafts", drafts);
    if (draftId === id) draftId = null;
  }
  function applyProfile(name: string) {
    const pr = profiles.find(x => x.name === name);
    if (pr) ship = { ...ship, shipping_fiat: pr.shipping_fiat, shipping_hot: pr.shipping_hot, ships_to: pr.ships_to, processing_days: pr.processing_days };
  }
  function saveProfile() {
    const name = profileName.trim().slice(0, 40);
    if (!name) return;
    const pr: ShipProfile = { name, shipping_fiat: ship.shipping_fiat, shipping_hot: ship.shipping_hot, ships_to: ship.ships_to, processing_days: ship.processing_days };
    profiles = [...readProfiles().filter(x => x.name !== name), pr];
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.profiles", []);
    profilePick = name; profileName = "";
  }
  function deleteProfile(name: string) {
    profiles = readProfiles().filter(x => x.name !== name);
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.profiles", []);
    profilePick = "";
  }

  function newListing() {
    draftId = null; cancelEdit(); pFiles = []; formOpen = true; wiz = true; window.scrollTo({ top: 0 });
    // First-run setup (Setup.svelte): a digital-only seller starts on a file, a shipping seller with their profile.
    if (!products.length) {
      if (readLS<{ ship?: string }>("peercraft.setup", {}).ship === "digital") kind = "digital";
      else if (profiles[0] && !lastShipping) { profilePick = profiles[0].name; applyProfile(profiles[0].name); }
    }
  }

  function closeForm() { cancelEdit(); pFiles = []; formOpen = false; previewing = false; draftId = null; }
  /** Another cover photo: its visible part starts in the middle again. */
  const noFocus = () => (p.more = withMore(p.more, { focus: undefined }));
  /** One place to the left; the first extra photo becomes the cover. */
  function movePhoto(i: number) {
    const all = [p.cover_image, ...p.images], at = i + 1;
    [all[at - 1], all[at]] = [all[at], all[at - 1]];
    if (!i) noFocus();
    p.cover_image = all[0]; p.images = all.slice(1);
  }
  const persFee = (prompt: string, price: string) => (prompt.trim() && p.price_fiat.trim() && Number(price) > 0 ? price.trim() : "");
  async function onAnyPhotos(e: Event) {
    await addFiles([...((e.target as HTMLInputElement).files ?? [])]);
    (e.target as HTMLInputElement).value = "";
  }
  /** Photos from the seller's own page (data URLs) join the listing like chosen files. */
  const addPageMedia = async (d: string[]) => addFiles(await Promise.all(d.map(async (x, i) => { const b = await (await fetch(x)).blob(); return new File([b], `page-${i}`, { type: b.type }); })));
  async function addFiles(list: File[]) {
    for (const f of list) {
      const d = await imageToDataUrl(f).catch(err => { msg = err.message; return ""; });
      if (!d) continue;
      if (!p.cover_image) p.cover_image = d;
      else if (p.images.length < EXTRA_PHOTOS) p.images = [...p.images, d];
    }
  }
  async function saveProductValue(pr: Item<Product>, value: Product) {
    const latest = await api.latestProduct(pr.hash);
    await api.updateProduct(pr.hash, latest?.signed_action.hashed.hash ?? pr.hash, value);
  }
  // Shop sections from the Listings page (gear menu and bulk bar), like the section picker in the listing form.
  let newSecFor = $state("");
  let newSecName = $state("");
  const closeMenu = (e: Event) => { const d = (e.currentTarget as HTMLElement).closest("details"); if (d) d.open = false; };
  async function addSection(name: string): Promise<string> {
    const clean = name.trim().slice(0, 40);
    if (!clean || !store) return "";
    const cur = store.value.sections ?? [];
    if (cur.includes(clean)) return clean;
    if (cur.length >= 20) throw new Error($t("secFull"));
    const latest = await api.latestStoreRecord(store.hash);
    await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, { ...store.value, sections: [...cur, clean] });
    return clean;
  }
  async function moveToSection(list: Item<Product>[], sec: string) {
    msg = ""; busy = true;
    try { for (const pr of list.filter(x => (x.value.section ?? "") !== sec)) await saveProductValue(pr, { ...pr.value, section: sec }); await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  async function newSectionFor(list: Item<Product>[]) {
    msg = ""; busy = true;
    try { const sec = await addSection(newSecName); busy = false; newSecFor = ""; newSecName = ""; if (sec) await moveToSection(list, sec); else await load(); }
    catch (e: any) { msg = e?.message ?? String(e); busy = false; }
  }
  let bulkSec = $state("");
  async function bulkMove() {
    const list = products.filter(x => picked.includes(x.key));
    if (bulkSec === "__new") { newSecFor = "__bulk"; return; }
    if (bulkSec === "") return;
    await moveToSection(list, bulkSec === "__none" ? "" : bulkSec); picked = []; bulkSec = "";
  }
  // Bulk edit: add tags, change prices by a percentage, apply a shipping profile.
  let bulkAct = $state<"" | "tags" | "price" | "sale" | "saleoff" | "ship" | "pers" | "made">("");
  let bulkSalePct = $state("15");
  let bulkSaleUntil = $state("");
  /** Sales whose end date has passed: put the old prices back (unless the seller changed the price since). */
  let endingSales = false;
  async function endOldSales() {
    if (!store || endingSales) return;
    endingSales = true;
    const over: Record<string, null> = {};
    let back = 0;
    for (const pr of products) {
      const x = $ownSales[pr.key];
      if (!x) continue;
      if (!untouched(pr.value, x)) { if (Date.now() - (x.at ?? 0) > 6e5) over[pr.key] = null; continue; }
      if (!x.until || x.until > Date.now()) continue;
      try { await saveProductValue(pr, withoutSale(pr.value, x)); over[pr.key] = null; back++; } catch {}
    }
    await keepSales(store.key, over);
    endingSales = false;
    if (back) await load();
  }
  let bulkPersMode = $state<"on" | "off">("on");
  let bulkPersText = $state("");
  let bulkPersReq = $state(false);
  let bulkTags = $state("");
  let bulkMade = $state("");
  let bulkPct = $state("");
  // "Change price" writes one new price; "by %" stays as a second way (raise or lower all at once).
  let bulkPriceMode = $state<"new" | "pct">("new");
  let bulkNewPrice = $state("");
  let bulkProf = $state("");
  let bulkDone = $state("");
  const scale = (v: string | undefined, pct: number) => {
    if (!v || !Number(v)) return v;
    return Math.max(0.01, Math.round(Number(v) * (100 + pct)) / 100).toFixed(2);
  };
  async function runBulk() {
    const list = products.filter(x => picked.includes(x.key));
    if (!list.length || !bulkAct) return;
    msg = ""; bulkDone = ""; busy = true; let ok = 0;
    const tags = bulkTags.split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
    const pct = Number(bulkPct.replace(",", "."));
    const newPrice = Number(bulkNewPrice.replace(",", "."));
    const prof = profiles.find(x => x.name === bulkProf);
    const salePct = Math.min(90, Math.max(1, Math.round(Number(bulkSalePct) || 0)));
    const saleEnd = bulkSaleUntil ? new Date(bulkSaleUntil + "T23:59:59").getTime() : 0;
    const sales: Record<string, ItemSale | null> = {};
    for (const pr of list) {
      try {
        const v = pr.value;
        let value: Product | null = null;
        if (bulkAct === "tags" && tags.length) value = { ...v, tags: [...new Set([...(v.tags ?? []), ...tags])].slice(0, 13) };
        else if (bulkAct === "price" && bulkPriceMode === "new" && newPrice > 0) {
          // Choices with their own prices move by the same ratio, so their differences stay.
          const old = Number(v.price_fiat) || 0, to = newPrice.toFixed(2);
          const opt = (x: string) => !x || !Number(x) ? x : old > 0 ? Math.max(0.01, Math.round(Number(x) * newPrice / old * 100) / 100).toFixed(2) : to;
          value = { ...v, price_fiat: to, option_prices: v.option_prices?.map(opt) };
        }
        else if (bulkAct === "price" && bulkPriceMode === "pct" && pct && pct > -100) value = { ...v, price_fiat: scale(v.price_fiat, pct), option_prices: v.option_prices?.map(x => scale(x, pct) ?? x),
          personalization_price: scale(v.personalization_price, pct), extra_personalization: v.extra_personalization?.map(f => ({ ...f, price: scale(f.price, pct) })) };
        else if (bulkAct === "sale") {
          const x = store ? makeSale(v, store.key, salePct, saleEnd, $ownSales[pr.key]) : null;
          if (!x) continue;
          await saveProductValue(pr, withSale(v, x)); sales[pr.key] = x; ok++; continue;
        } else if (bulkAct === "saleoff") {
          const x = $ownSales[pr.key];
          if (!x) continue;
          if (untouched(v, x)) await saveProductValue(pr, withoutSale(v, x));
          sales[pr.key] = null; ok++; continue;
        }
        else if (bulkAct === "ship" && prof && isPhysical(v)) value = {
          ...v, ships_to: prof.ships_to.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2),
          processing_days: Math.min(90, Math.max(0, Number(prof.processing_days) || 0)),
          shipping_fiat: v.price_fiat ? (prof.shipping_fiat.trim() || "0") : v.shipping_fiat,
        };
        // What was picked here replaces both answers; the rest of `more` (translations, cover) stays.
        else if (bulkAct === "made") value = { ...v, more: withMore(v.more, { made: madeOf({ more: bulkMade }) || undefined, ai: readMore(bulkMade).ai }) };
        else if (bulkAct === "pers") value = bulkPersMode === "off"
          ? { ...v, personalization: "", personalization_required: false, personalization_price: "", extra_personalization: [] }
          : { ...v, personalization: (bulkPersText.trim() || $t("impPersPh")).slice(0, PERS_MAX), personalization_required: bulkPersReq };
        if (!value) continue;
        await saveProductValue(pr, value);
        if (bulkAct === "ship" && prof) profileOf[pr.key] = prof.name;
        ok++;
      } catch (e: any) { msg ||= e?.message ?? String(e); }
    }
    if (bulkAct === "ship") { try { localStorage.setItem("peercraft.shipProfileOf", JSON.stringify(profileOf)); } catch {} }
    if (store && !(await keepSales(store.key, sales))) msg ||= $t("isOffline");
    bulkDone = fill($t("bulkDone"), ok);
    bulkAct = ""; bulkMade = ""; bulkTags = ""; bulkPct = ""; bulkNewPrice = ""; bulkPriceMode = "new"; bulkProf = ""; picked = [];
    busy = false;
    await load();
  }
  const webLink = (pr: Item<Product>) => `${SITE_URL}/shop/#/p/${encodeURIComponent(pr.key)}`;
  async function setFeatured(on: boolean) {
    msg = ""; busy = true;
    try { for (const pr of products.filter(x => picked.includes(x.key) && !!x.value.featured !== on)) await saveProductValue(pr, { ...pr.value, featured: on }); picked = []; await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }
  // Earlier Etsy imports could add the same listing more than once: offer to keep one copy of each.
  const titleKey = (x: string) => x.normalize("NFC").trim().toLowerCase();
  const richness = (v: Product) => (v.cover_image ? 100 : 0) + 10 * photoCount(v) + (v.tags?.length ?? 0) + (v.featured ? 1000 : 0);
  let extraCopies = $derived.by(() => {
    const groups = new Map<string, Item<Product>[]>();
    for (const pr of products) groups.set(titleKey(pr.value.title), [...(groups.get(titleKey(pr.value.title)) ?? []), pr]);
    const out: Item<Product>[] = [];
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      // Keep the copy with the most photos and tags (newest on a tie); the rest are extra.
      const keep = [...g].sort((a, b) => richness(b.value) - richness(a.value) || b.time - a.time)[0];
      out.push(...g.filter(x => x !== keep));
    }
    return out;
  });
  let dedupeDone = $state(0);
  async function removeDuplicates() {
    const extra = extraCopies;
    if (!extra.length || !confirm(fill($t("dupConfirm"), extra.length))) return;
    msg = ""; busy = true; dedupeDone = 0;
    let failed = 0;
    for (const pr of extra) {
      try { await api.deleteProduct(pr.hash); } catch (e: any) { failed++; msg ||= e?.message ?? String(e); }
      dedupeDone++;
    }
    picked = [];
    await load();
    busy = false;
  }
  async function removePicked() {
    if (!confirm(fill($t("confirmDeleteN"), picked.length))) return;
    msg = ""; busy = true;
    try { for (const pr of products.filter(x => picked.includes(x.key))) await api.deleteProduct(pr.hash); picked = []; await load(); }
    catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  /** Photos 6 to 20, the videos, then the details (the photo per choice needs all photos). */
  async function loadRest(pr: Item<Product>, turn: number) {
    videos = []; loadingMedia = !!(pr.value.more_photos?.length || pr.value.videos?.length);
    const details = loadAttrs(b64(pr.hash), b64(store!.hash));
    try {
      const get = async (list?: Uint8Array[]) => Promise.all((list ?? []).map(async h => { const m = await api.media(h); if (!m) throw new Error($t("mediaLate")); return m; }));
      const [photos, vids] = await Promise.all([get(pr.value.more_photos), get(pr.value.videos)]);
      if (formTurn !== turn) return;
      p.images = [...p.images, ...photos]; videos = vids; loadingMedia = false;
    } catch (e: any) { if (formTurn === turn) msg = e?.message ?? String(e); }
    const a = await details;
    if (formTurn === turn) takeAttrs(a);
  }
  function editProduct(pr: Item<Product>) {
    formOpen = true; wiz = false;
    const v = pr.value;
    editingProduct = pr;
    kind = isPhysical(v) ? "physical" : "digital";
    p = { title: v.title, description: v.description, price_hot: v.price_hot, price_fiat: v.price_fiat ?? "", category: v.category, more: v.more ?? "",
      cover_image: v.cover_image, images: [...(v.images ?? [])], section: v.section ?? "", featured: !!v.featured };
    free = isFree(v);
    if (free) p.price_fiat = "";
    ship = { shipping_hot: v.shipping_hot || "0", shipping_fiat: v.shipping_fiat || "0", stock: v.stock == null ? "" : String(v.stock),
      ships_to: (v.ships_to ?? []).join(", "), processing_days: String(v.processing_days ?? 3),
      shipping_extra_fiat: v.shipping_extra_fiat || "0", rates: (v.ship_rates ?? []).map(r => ({ ...r })) };
    profilePick = readLS<Record<string, string>>("peercraft.shipProfileOf", {})[b64(pr.hash)] ?? "";
    opts = [0, 1, 2].map(i => ({ name: v.options?.[i]?.name ?? "", values: (v.options?.[i]?.values ?? []).join(", ") }));
    sub = subOfTags(v.tags) || guessSub(v.category, v.title, v.tags);
    attrs = {}; optPics = null; own = readOwn(b64(pr.hash));
    loadRest(pr, ++formTurn);
    more = { tags: (v.tags ?? []).filter(x => !x.startsWith("sub:")).join(", "), pers: v.personalization ?? "", persReq: !!v.personalization_required, persPrice: v.personalization_price ?? "",
      persExtra: (v.extra_personalization ?? []).map(f => ({ ...f, price: f.price ?? "" })),
      prices: readChoices(v.options ?? [], v.price_on, v.option_prices), stocks: readChoices(v.options ?? [], v.stock_on, v.option_stock?.map(String)) };
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    editingProduct = null;
    p = { ...emptyProduct(), category: p.category }; free = false;
    opts = emptyOpts();
    more = emptyMore(); sub = ""; attrs = {}; optPics = null; own = emptyOwn(); formTurn++;
    videos = []; loadingMedia = false; wiz = false;
  }



  async function onBanner(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) s.banner = await imageToDataUrl(f, 1600).catch(err => { msg = err.message; return ""; });
  }

  async function useWallet() {
    try { s.wallet_address = await connectWallet(); } catch (e: any) { msg = e.message; }
  }

  async function onLogo(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) s.logo = await imageToDataUrl(f, 300).catch(() => "");
  }


  // Stripe connected (or disconnected): only the card link changes, the rest of the form stays unsaved.
  async function cardLink(on: boolean) {
    if (!store || (!on && !isSitePayLink(store.value.card_link))) return;
    const latest = await api.latestStoreRecord(store.hash), old = (latest ? item<Store>(latest)?.value : null) ?? store.value;
    const v = { ...old, currency: old.currency || "USD", card_link: on ? old.card_link || sitePayLink(store.key) : isSitePayLink(old.card_link) ? "" : old.card_link };
    await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, v);
    store = { ...store, value: v }; s.card_link = v.card_link ?? "";
  }

  async function saveStore() {
    msg = ""; okMsg = "";
    const wrong = discs.map(codeError).find(Boolean) || (sale.on && sale.from && sale.until && sale.from > sale.until ? "cdBadDates" : "");
    if (wrong) { msg = $t(wrong as any); return; }
    if (store && part === "pay") { const tp = taxProblem(taxInfo); if (tp) { msg = $t(tp as any); return; } }
    if (!store && !rulesOk) { msg = $t("sfRulesNeed"); return; }
    busy = true;
    try {
      const v = {
        ...s, wallet_address: s.wallet_address.trim(), card_link: s.card_link.trim(),
        tagline: s.tagline.trim(), location: s.location.trim(),
        sections: [...new Set(sectionsText.split("\n").map(x => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 20),
        paypal_me: s.paypal_me.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
        pickup: s.pickup.trim().slice(0, 200),
        discounts: cleanDiscounts(),
        sale_percent: sale.on ? Math.min(90, Math.max(1, Math.round(Number(sale.percent) || 0))) : 0,
        sale_from: sale.on ? dayStart(sale.from) : 0,
        sale_until: sale.on ? dayEnd(sale.until) : 0,
        sale_countries: sale.on ? readCountries(sale.countries) : [],
        vacation: !!s.vacation,
        vacation_note: s.vacation ? (s.vacation_note ?? "").trim().slice(0, 300) : "",
      };
      if (!v.currency) v.currency = "USD";
      if (!okToPublish(v)) { busy = false; return; }
      // One name, one shop: a name another seller already uses is refused (see shopname.ts).
      // Only checked when the name is new, so a shop can always save its other settings.
      if (!store || nameKey(v.name) !== nameKey(store.value.name)) {
        const other = await takenBy(api, v.name, store?.key ?? "");
        if (other) { msg = fill($t("nameTaken"), other.value.name); busy = false; return; }
      }
      if (store) {
        const latest = await api.latestStoreRecord(store.hash);
        // Offers, sets, shipping offers, minimum order and custom orders are edited on other pages: keep the latest ones.
        const lv = (latest ? item<Store>(latest)?.value : null) as Partial<Store> | null;
        // iyzico card payments: the shop says which apps may write payment links (see iyzico.ts).
        (v as Store).more = withLinks(withIyzi(lv?.more ?? (s as Store).more, isIyziLink(v.card_link), b64(api.me())), readLinks((s as Store).more));
        (v as Store).more = withShopFacts((v as Store).more, $state.snapshot(faq), v.announcement ?? "", lv?.announcement);
        if (lv) Object.assign(v, { custom_orders: lv.custom_orders ?? false, min_order: lv.min_order ?? "", bundles: lv.bundles ?? [], offers: lv.offers ?? [], sets: lv.sets ?? [],
          free_ship_over: lv.free_ship_over ?? "", free_ship_countries: lv.free_ship_countries ?? [], ship_upgrades: lv.ship_upgrades ?? [], gift_wrap_price: lv.gift_wrap_price ?? "" });
        await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, v);
      } else {
        (v as Store).more = withLinks(withIyzi("", isIyziLink(v.card_link), b64(api.me())), readLinks((s as Store).more));
        (v as Store).more = withShopFacts((v as Store).more, $state.snapshot(faq), v.announcement ?? "", "");
        await api.createStore(v);
      }
      const first = !store;
      if (first) { try { localStorage.removeItem(SHOP_DRAFT); } catch {} draftNote = ""; }
      editing = false;
      await load();
      if (mode === "edit" && !first) startEdit();
      okMsg = $t("savedShop");
      if (first || mode === "edit") saved();
    } catch (e: any) { msg = e?.message ?? String(e); }
    // Info & appearance: the shop look (colours, banners) is saved with the same button.
    if (store && part === "info" && lookReady && !msg) { try { await saveShopLook(); } catch (e: any) { msg = e?.message === "Failed to fetch" ? $t("lkOffline") : e?.message ?? String(e); } }
    if (store && part === "pay" && !msg && (klarna !== klarnaWas || JSON.stringify(taxInfo) !== taxWas)) {
      try { const cur = (await loadLook(store.key, true)) ?? emptyLook(); const ti = $state.snapshot(taxInfo);
        await saveLook(store.key, { ...cur, klarna, tax: ti.tax, taxc: ti.c, taxp: ti.p, taxids: ti.ids }); klarnaWas = klarna; taxWas = JSON.stringify(ti); }
      catch (e: any) { msg = e?.message === "Failed to fetch" ? $t("lkOffline") : e?.message ?? String(e); }
    }
    busy = false;
  }

  async function addProduct() {
    msg = "";
    if (moreSize(p.more) > MAX_MORE) { msg = $t("trTooLong"); return; }
    busy = true;
    try {
      const extra = kind === "physical"
        ? {
            kind: "physical",
            shipping_hot: ship.shipping_hot.trim() === "" ? "0" : ship.shipping_hot.trim(),
            stock: ship.stock.trim() === "" ? null : Number(ship.stock),
            ships_to: ship.ships_to.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2),
            processing_days: Math.min(90, Math.max(0, Number(ship.processing_days) || 0)),
            shipping_fiat: p.price_fiat.trim() ? (ship.shipping_fiat.trim() === "" ? "0" : ship.shipping_fiat.trim()) : "",
            shipping_extra_fiat: p.price_fiat.trim() ? (ship.shipping_extra_fiat.trim() || "0") : "",
            ship_rates: p.price_fiat.trim() ? ship.rates
              .map(r => ({ country: r.country.trim().toUpperCase(), price: r.price.trim() || "0", extra: r.extra.trim() || "0" }))
              .filter((r, i, a) => /^[A-Z]{2}$/.test(r.country) && a.findIndex(x => x.country === r.country) === i) : [],
          }
        : { kind: "digital", shipping_hot: "", shipping_fiat: "", stock: null, ships_to: [], processing_days: 0, shipping_extra_fiat: "", ship_rates: [] };
      // A country with its own price must be one the listing ships to.
      if (extra.ships_to.length) for (const r of extra.ship_rates) if (!extra.ships_to.includes(r.country)) extra.ships_to.push(r.country);
      if (!p.price_hot.trim()) extra.shipping_hot = "";
      const sections = store!.value.sections ?? [];
      const value: Product = {
        ...p, section: sections.includes(p.section) ? p.section : "", options: cleanOptions(),
        price_hot: p.price_hot.trim(), price_fiat: takesFiat ? p.price_fiat.trim() : "", ...extra, store_hash: store!.hash,
        tags: [...(sub === "other" || subsOf(p.category).some(x => x.k === sub) ? ["sub:" + sub] : []), ...cleanTags(more.tags).filter(x => !x.startsWith("sub:"))].slice(0, 13),
        personalization: more.pers.trim().slice(0, PERS_MAX), personalization_price: persFee(more.pers, more.persPrice),
        personalization_required: !!more.pers.trim() && more.persReq,
        extra_personalization: more.pers.trim() ? more.persExtra.map(f => ({ prompt: f.prompt.trim().slice(0, PERS_MAX), required: f.required, price: persFee(f.prompt, f.price) })).filter(f => f.prompt).slice(0, 4) : [],
        option_prices: [], option_stock: [], price_on: [], stock_on: [],
      };
      Object.assign(value, await placePhotos(api, [p.cover_image, ...$state.snapshot(p.images)].filter(Boolean)));
      value.videos = await placeVideos(api, $state.snapshot(videos));
      const ch = value.options?.[0]?.values ?? [];
      const gratis = free && kind === "digital";
      value.more = withMore(value.more, { free: gratis ? 1 : undefined });
      if (gratis) Object.assign(value, { price_fiat: FREE_PRICE, price_hot: "", personalization_price: "",
        extra_personalization: (value.extra_personalization ?? []).map(f => ({ ...f, price: "" })) });
      if (value.price_fiat && !gratis) { const c = packChoices(more.prices, (v, off) => (off ? "" : v || value.price_fiat!)); value.price_on = c.on; value.option_prices = c.list; }
      if (kind === "physical") { const c = packChoices(more.stocks, v => v); value.stock_on = c.on; value.option_stock = c.list.map(v => Math.max(0, Math.round(Number(v) || 0))); }
      // Remember which shipping profile this listing uses (Settings > Shipping profiles updates them together).
      const prof = profiles.find(x => x.name === profilePick);
      const sameAsProfile = !!prof && kind === "physical" && prof.shipping_fiat === ship.shipping_fiat && prof.ships_to === ship.ships_to && prof.processing_days === ship.processing_days;
      const rememberProfile = (h: Item<Product>["hash"]) => {
        const m = readLS<Record<string, string>>("peercraft.shipProfileOf", {});
        if (sameAsProfile) m[b64(h)] = prof!.name; else delete m[b64(h)];
        writeLS("peercraft.shipProfileOf", m);
      };
      const ownNote = $state.snapshot(own);
      if (!okToPublish(value)) { busy = false; return; }
      if (editingProduct) {
        rememberProfile(editingProduct.hash);
        writeOwn(b64(editingProduct.hash), ownNote, ch);
        const latest = await api.latestProduct(editingProduct.hash);
        await api.updateProduct(editingProduct.hash, latest?.signed_action.hashed.hash ?? editingProduct.hash, value);
        if (kind === "digital") for (const f of pFiles) await api.addFile(editingProduct.hash, await readFile(f), partNote);
        await saveAttrs(b64(store!.hash), b64(editingProduct.hash), attrsToSave(value.category));
      } else {
        const created = await api.createProduct(value);
        rememberProfile(created.hash);
        writeOwn(b64(created.hash), ownNote, ch);
        if (kind === "digital") for (const f of pFiles) await api.addFile(created.hash, await readFile(f), partNote);
        const a = attrsToSave(value.category);
        if (Object.keys(a).length) await saveAttrs(b64(store!.hash), b64(created.hash), a);
      }
      if (draftId) dropDraft(draftId);
      draftId = null;
      cancelEdit();
      pFiles = [];
      formOpen = false;
      await load();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function replaceFile(pr: Item<Product>, e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { await api.setFile(pr.hash, await readFile(f), partNote); files[pr.key] = await api.fileList(pr.hash); } catch (err: any) { msg = err.message; }
  }

  async function remove(pr: Item<Product>) {
    if (!confirm(fill($t("confirmDeleteN"), 1))) return;
    try { await api.deleteProduct(pr.hash); await load(); } catch (e: any) { msg = e.message; }
  }

  const linkOk = (v: string) => /^https:\/\/\S{3,290}$/.test(v.trim());
  const ppOk = (v: string) => /^[A-Za-z0-9]{1,20}$/.test(v.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""));
  let storeValid = $derived(
    s.name.trim().length > 0 &&
    (s.wallet_address.trim() === "" || isAddress(s.wallet_address.trim())) &&
    (s.card_link.trim() === "" || linkOk(s.card_link)) &&
    (s.paypal_me.trim() === "" || ppOk(s.paypal_me)),
  );
  let storeMissing = $derived(
    !s.name.trim() ? $t("needName")
    : !storeValid ? $t("checkRed") : "");
  // A shop with no way to get paid yet still prices in its own currency (it adds PayPal/card/pickup later).
  let noPayYet = $derived(!!store && !store.value.card_link && !store.value.paypal_me && !store.value.pickup && !store.value.wallet_address);
  let takesFiat = $derived(!!store && (!!store.value.card_link || !!store.value.paypal_me || !!store.value.pickup || noPayYet));
  let takesHot = $derived(!!store && !!store.value.wallet_address);
  const amountOk = (v: string) => /^\d+(\.\d+)?$/.test(v.trim());
  const fiatOk = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) > 0;
  let shipValid = $derived(
    (!takesHot || amountOk(ship.shipping_hot || "0")) && (!takesFiat || /^\d+(\.\d{1,2})?$/.test(ship.shipping_fiat.trim() || "0")) && (ship.stock.trim() === "" || /^\d+$/.test(ship.stock.trim())) && /^\d*$/.test(ship.processing_days.trim()),
  );
  let productValid = $derived(free && kind === "digital" ? p.title.trim().length > 0 && canFree && !tooMany && !loadingMedia && (pFiles.length > 0 || !!editingProduct) :
    p.title.trim().length > 0 &&
    (p.price_hot.trim() === "" || (amountOk(p.price_hot) && Number(p.price_hot) > 0)) &&
    (p.price_fiat.trim() === "" || fiatOk(p.price_fiat)) &&
    ((takesHot && p.price_hot.trim() !== "") || (takesFiat && p.price_fiat.trim() !== "")) &&
    !tooMany && !loadingMedia &&
    (kind === "digital" ? pFiles.length > 0 || !!editingProduct : shipValid),
  );
  // Why the listing can't be published yet, each with the field to fix (the button stays clickable:
  // pressing it shows the list and goes to the first field, so nothing blocks without a reason).
  let problems = $derived.by(() => {
    const out: { text: string; id: string }[] = [];
    const add = (k: string, id: string) => out.push({ text: $t(k as any), id });
    if (!p.title.trim()) add("lfTitle", "pf-title");
    if (free && kind === "digital") { if (!canFree) add("freeNeedMethod", "pf-title"); }
    else {
      if (p.price_fiat.trim() && !fiatOk(p.price_fiat)) add("lfPriceBad", "pf-price");
      if (p.price_hot.trim() && !(amountOk(p.price_hot) && Number(p.price_hot) > 0)) add("lfPriceBad", "pf-hot");
      if (!((takesHot && p.price_hot.trim() !== "") || (takesFiat && p.price_fiat.trim() !== ""))) add("lfPrice", takesFiat ? "pf-price" : "pf-hot");
    }
    if (kind === "digital" && !pFiles.length && !editingProduct) add("lfFile", "pf-file");
    if (kind !== "digital") {
      if (takesFiat && !/^\d+(\.\d{1,2})?$/.test(ship.shipping_fiat.trim() || "0")) add("lfShipBad", "pf-ship");
      if (takesHot && !amountOk(ship.shipping_hot || "0")) add("lfShipBad", "pf-shiphot");
      if (ship.stock.trim() !== "" && !/^\d+$/.test(ship.stock.trim())) add("lfStock", "pf-stock");
      if (!/^\d*$/.test(ship.processing_days.trim())) add("lfDays", "pf-days");
    }
    if (tooMany) add("lfTooMany", "");
    if (loadingMedia) add("lfLoading", "");
    return out.filter((x, i) => out.findIndex(y => y.text === x.text) === i);
  });
  let bad = $derived(new Set(problems.map(x => x.id)));
  let tried = $state(false);
  function tryPublish() {
    if (problems.length || !productValid) {
      tried = true;
      const el = problems.map(x => x.id && document.getElementById(x.id)).find(Boolean) as HTMLElement | undefined;
      el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus();
      return;
    }
    tried = false; addProduct();
  }
  // A comma typed in a price ("12,50") is read as a dot, so it never blocks publishing silently.
  $effect(() => { for (const o of [p, ship] as Record<string, any>[]) for (const k of ["price_fiat", "price_hot", "shipping_fiat", "shipping_hot"]) if (typeof o[k] === "string" && o[k].includes(",")) o[k] = o[k].replace(",", "."); });
</script>

{#snippet was(pr: Item<Product>)}{@const x = $itemSale(pr.key, pr.value)}{#if x}{" "}<s class="was">{Number(x.was).toLocaleString(undefined, { minimumFractionDigits: 2 })}</s>{" "}<span class="spct" title={x.until ? fill($t("saleEnds"), new Date(x.until).toLocaleDateString()) : ""}>−{x.pct}%</span>{/if}{/snippet}

{#if !loaded}
  <p class="muted">…</p>
{:else if !store && mode !== "edit"}
  <div class="emptyl"><p>{$t("listingsNeedShop")}</p><p class="muted small">{$t("importAfterShop")}</p><button class="btn" onclick={editShop}>{$t("openShop")}</button></div>
  <Backup {api} done={load} hasShop={false} />
{:else if store && part === "info"}
  <!-- Shop home editor: colour row on top, the real shop page below with ✎ buttons, side drawer for each part. -->
  <div class="vedit">
    <div class="vhead">
      <h1>{$t("nInfo")}</h1>
      <a class="ghost" href={SITE_URL + "/shop/#/s/" + encodeURIComponent(store.key)} target="_blank" rel="noopener">↗ {$t("viewOnWeb")}</a>
    </div>
    <div class="vcolors"><ShopLook bind:look={shopLook} show="color" storeId={store.key} banner={s.banner} logo={s.logo} /></div>
    <ShopLook bind:look={shopLook} show="links" storeId={store.key} />
    <p class="muted small vhint">✎ {$t("lkEditHint")}</p>
    <div class="vpage">
      <ShopPage {api} shopKey={store.key} storeOverride={liveStore} lookOverride={lookReady ? shopLook : null} onedit={k => (drawer = k)} open={() => {}} back={() => {}} />
    </div>
    <div class="row savebar">
      <button class="btn" onclick={saveStore} disabled={busy || !storeValid}>{busy ? $t("saving") : $t("save")}</button>
      {#if okMsg}<span class="okm">✓ {okMsg}</span>{/if}
      {#if msg}<span class="err">{msg}</span>{/if}
    </div>
  </div>
  {#if drawer}
    <div class="dshade" role="presentation" onclick={() => (drawer = "")}></div>
    <aside class="drawer" aria-label={$t("edit")}>
      <div class="dtop"><b>{$t(({ banner: "banner", head: "nYourShop", announce: "announcement", featured: "lkFeatured", about: "shopDesc", sections: "sections" } as const)[drawer])}</b>
        <button class="ghost sm" onclick={() => (drawer = "")}>{$t("done")}</button></div>
      {#if drawer === "banner"}
        <ShopLook bind:look={shopLook} show="banner" storeId={store.key} {products} sections={[...new Set(sectionsText.split("\n").map(x => x.trim()).filter(Boolean))]} />
        {#if shopLook.banner.kind === "one"}
          <label>{$t("banner")}<input type="file" accept="image/*" onchange={onBanner} /></label>
          <p class="muted small">{$t("bannerHelp")}</p>
          {#if s.banner}<img class="bannerprev" src={s.banner} alt="" /><button class="link danger" onclick={() => (s.banner = "")}>{$t("delete")}</button>{/if}
        {/if}
      {:else if drawer === "head"}
        <label>{$t("shopName")}<input bind:value={s.name} maxlength="80" /></label>
        <label>{$t("logo")}<input type="file" accept="image/*" onchange={onLogo} /></label>
        {#if s.logo}<img class="logo" src={s.logo} alt="" />{/if}
        <label>{$t("tagline")}<input bind:value={s.tagline} maxlength="120" placeholder={$t("taglinePh")} /></label>
        <label>{$t("location")}<input bind:value={s.location} maxlength="80" placeholder="Terrebonne, Québec" /></label>
      {:else if drawer === "announce"}
        <label>{$t("announcement")}<textarea bind:value={s.announcement} rows="5" maxlength="2000"></textarea></label>
      {:else if drawer === "featured"}
        <ShopLook bind:look={shopLook} show="featured" storeId={store.key} {products} sections={[...new Set(sectionsText.split("\n").map(x => x.trim()).filter(Boolean))]} />
      {:else if drawer === "about"}
        <label>{$t("shopDesc")}<textarea bind:value={s.description} rows="10" maxlength="2000"></textarea></label>
        <ShopLook bind:look={shopLook} show="about" storeId={store.key} />
      {:else}
        <label>{$t("sections")}<textarea bind:value={sectionsText} rows="8" placeholder={$t("sectionsPh")}></textarea></label>
        <p class="muted small">{$t("sectionsHelp")}</p>
      {/if}
      <button class="btn" onclick={async () => { await saveStore(); if (!msg) drawer = ""; }} disabled={busy || !storeValid}>{busy ? $t("saving") : $t("save")}</button>
    </aside>
  {/if}
{:else if !store || editing || mode === "edit"}
  <div class="editcols" class:one={!!store}>
  <div class="panel">
    {#if !store}<h1>{$t("openShop")}</h1>{:else if part === "sales"}<h2 class="sub">{$t("pYourCodes")}</h2>{:else if partTitle[part]}<h1>{$t(partTitle[part] as any)}</h1>{/if}
    {#if show("basics") && store && part === "basics"}
    <p class="muted">{$t("ysIntro")}</p>
    {#each [["name", "shopName", s.name], ["tagline", "tagline", s.tagline], ["logo", "logo", ""], ["location", "location", s.location], ["currency", "currency", s.currency]] as [f, label, val]}
      <div class="frow">
        <div class="fhead"><b>{$t(label as any)}</b>
          <button class="ghost sm" aria-expanded={ef === f} onclick={() => (ef = ef === f ? "" : f)}>{ef === f ? $t("done") : val || (f === "logo" && s.logo) ? $t("edit") : $t("add")}</button></div>
        {#if ef !== f}
          {#if f === "logo"}{#if s.logo}<img class="logo" src={s.logo} alt="" />{:else}<span class="muted">{$t("ysNone")}</span>{/if}
          {:else}<span class:muted={!val}>{val || $t("ysNone")}</span>{/if}
        {:else if f === "name"}<input bind:value={s.name} maxlength="80" aria-label={$t("shopName")} />
        {:else if f === "tagline"}<input bind:value={s.tagline} maxlength="120" placeholder={$t("taglinePh")} aria-label={$t("tagline")} />
        {:else if f === "logo"}<input type="file" accept="image/*" onchange={onLogo} aria-label={$t("logo")} />{#if s.logo}<img class="logo" src={s.logo} alt="" />{/if}
        {:else if f === "location"}<input bind:value={s.location} maxlength="80" placeholder="Terrebonne, Québec" aria-label={$t("location")} />
        {:else}<select bind:value={s.currency} aria-label={$t("currency")}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select>{/if}
      </div>
    {/each}
    {:else if show("basics")}
    <label>{$t("shopName")}<input bind:value={s.name} maxlength="80" /></label>
    <label>{$t("tagline")}<input bind:value={s.tagline} maxlength="120" placeholder={$t("taglinePh")} /></label>
    <label>{$t("logo")}<input type="file" accept="image/*" onchange={onLogo} /></label>
    {#if s.logo}<img class="logo" src={s.logo} alt="" />{/if}
    <label>{$t("location")}<input bind:value={s.location} maxlength="80" placeholder="Terrebonne, Québec" /></label>
    <label>{$t("currency")}<select bind:value={s.currency}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
    {/if}
    {#if show("info")}
    {#if !store || part === "all"}<h2 class="sub">{$t("shopPage")}</h2>{/if}
    <label>{$t("banner")}<input type="file" accept="image/*" onchange={onBanner} /></label>
    <p class="muted small">{$t("bannerHelp")}</p>
    {#if s.banner}<img class="bannerprev" src={s.banner} alt="" /><button class="link danger" onclick={() => (s.banner = "")}>{$t("delete")}</button>{/if}
    <label>{$t("announcement")}<textarea bind:value={s.announcement} rows="2" maxlength="2000"></textarea></label>
    <label>{$t("shopDesc")}<textarea bind:value={s.description} rows="3" maxlength="2000"></textarea></label>
    <label>{$t("sections")}<textarea bind:value={sectionsText} rows="4" placeholder={$t("sectionsPh")}></textarea></label>
    <p class="muted small">{$t("sectionsHelp")}</p>
    {/if}
    {#if show("pay")}
    {#if !store || part === "all"}<h2 class="sub">{$t("payTo")}</h2>{/if}
    <p class="muted small">{$t("payToNote")}</p>
    {#if !(s.wallet_address.trim() || s.card_link.trim() || s.paypal_me.trim() || s.pickup.trim())}<p class="needpay">{$t("payLater")}</p>{/if}
    <fieldset class="cardway"><legend>{$t("cardWay")}</legend>
      <label class="inl"><input type="radio" name="cardway" checked={!isIyziLink(s.card_link)} onchange={() => (s.card_link = store && !isIyziLink(store.value.card_link) ? store.value.card_link ?? "" : "")} /> {$t("cardWayStripe")}</label>
      <label class="inl"><input type="radio" name="cardway" checked={isIyziLink(s.card_link)} onchange={() => (s.card_link = IYZI_LINK)} /> {$t("cardWayIyzi")}</label>
    </fieldset>
    {#if isIyziLink(s.card_link)}
      <div class="iyzi">
        <p class="iyzinote">ℹ️ {$t("iyziNoField")}</p>
        <ol class="iyzisteps">
          <li><b>{$t("iyziS1t")}</b> {$t("iyziS1")}<br /><a class="btn small" href="https://www.iyzico.com/isim-icin/hesap-olustur" target="_blank" rel="noreferrer">{$t("iyziOpen")} ↗</a></li>
          <li><b>{$t("iyziS2t")}</b> {$t("iyziS2")}</li>
          <li><b>{$t("iyziS3t")}</b> {$t("iyziS3")}</li>
          <li><b>{$t("iyziS4t")}</b> {$t("iyziS4")}</li>
          <li><b>{$t("iyziS5")}</b></li>
        </ol>
        {#if !IYZI_CUR.includes(s.currency || "USD")}<p class="needpay">{$t("iyziCur").replace("{n}", s.currency)}</p>{/if}
        <div class="iyzilinks">
          <h3>{$t("iyziLinksT")}</h3>
          <p class="muted small">{$t("iyziLinksP")}</p>
          {#each needed as n (n.cents)}
            {@const val = linkText[n.cents] ?? savedLinks[n.cents] ?? ""}
            <div class="ilrow" class:have={!!savedLinks[n.cents]}>
              <span class="amt">{n.text} {s.currency}</span>
              <span class="muted small uses">{n.uses.slice(0, 3).map(u => u.where ? `${u.title} (${u.where.length === 2 ? countryName(u.where) : u.where})` : u.title).join(" · ")}{n.uses.length > 3 ? ` +${n.uses.length - 3}` : ""}</span>
              <input value={val} oninput={e => setLink(n.cents, e.currentTarget.value)} placeholder="https://iyzi.link/…" spellcheck="false" class:bad={!!val.trim() && !isIyziPayUrl(val)} aria-label={`${n.text} ${s.currency}`} />
              <span class="ok">{savedLinks[n.cents] ? "✓" : ""}</span>
            </div>
          {:else}
            <p class="muted small">{$t("iyziNoNeed")}</p>
          {/each}
          {#if needed.length}<p class="small">{$t("iyziHave").replace("{n}", String(needed.filter(n => savedLinks[n.cents]).length)).replace("{m}", String(needed.length))}</p>{/if}
        </div>
        <details class="small"><summary>{$t("iyziMatchQ")}</summary><p>{$t("iyziMatchA")}</p></details>
        <details class="small"><summary>{$t("iyziNoLinkQ")}</summary><p>{$t("iyziNoLinkA")}</p>
          <span class="iyzimock" aria-hidden="true"><b>{$t("iyziPayTitle")}</b><span class="small">{$t("iyziPayHow").replace("{n}", "$57.30")}</span><span class="row"><span class="fake">https://iyzi.link/…</span><span class="fakebtn">{$t("iyziPaySave")}</span></span></span>
        </details>
        <details class="small"><summary>{$t("iyziWhyQ")}</summary><p>{$t("iyziWhyA")}</p></details>
        <p class="small">🌍 {$t("iyziAbroad")}</p>
        <p class="muted small">🔒 {$t("iyziWhat")} {$t("iyziFee")} {$t("iyziNoKlarna")}</p>
      </div>
    {:else}
    {#if store}<StripeConnect {api} storeId={store.key} hasLink={!!s.card_link.trim()} {cardLink} />
      <GiftCards storeId={store.key} currency={store.value.currency ?? ""} />{/if}
    <label>{$t("cardLink")}<input value={isSitePayLink(s.card_link) ? "" : s.card_link} oninput={e => (s.card_link = e.currentTarget.value || (store && isSitePayLink(store.value.card_link) ? store.value.card_link! : ""))} placeholder="https://buy.stripe.com/…" spellcheck="false" /></label>
    {/if}
    {#if store && !isIyziLink(s.card_link)}
      <label class="inl"><input type="checkbox" bind:checked={klarna} disabled={!s.card_link.trim()} /> {$t("klarnaOn")}</label>
      <details class="small"><summary>{$t("klarnaHow")}</summary>
        <ol><li>{$t("klarnaS1")}</li><li>{$t("klarnaS2")}</li><li>{$t("klarnaS3")}</li></ol>
        <p class="muted">{$t("klarnaFee")}</p>
      </details>
      <TaxSettings bind:value={taxInfo} />
    {/if}
    <label>{$t("paypalMe")}<input bind:value={s.paypal_me} placeholder="paypal.me/yourname" spellcheck="false" /></label>
    <label>{$t("pickupPlace")}<input bind:value={s.pickup} maxlength="200" placeholder={$t("pickupPh")} /></label>
    <p class="muted small">{$t("pickupHelp")}</p>
    <label>{$t("payoutWallet")}<input bind:value={s.wallet_address} placeholder="0x…" spellcheck="false" /></label>
    {#if injected()}<button class="ghost" onclick={useWallet}>{$t("useWallet")}</button>{/if}
    {/if}
    {#if show("sales")}
    <h2 class="sub" id="pc-codes">{$t("discountCodes")}</h2>
    <p class="muted small">{$t("discountHelp")}</p>
    {#each discs as d, i}
      <div class="codebox">
        <div class="row disc">
          <input aria-label={$t("discountCode")} bind:value={d.code} maxlength="20" placeholder="WELCOME10" spellcheck="false" style="text-transform:uppercase" />
          <select aria-label={$t("cdGives")} bind:value={d.gives}><option value="percent">{$t("cdPercent")}</option><option value="amount">{$t("cdFixed")} ({s.currency})</option><option value="ship">{$t("freeShipping")}</option></select>
          {#if d.gives === "percent"}<input aria-label={$t("percentOff")} bind:value={d.percent} inputmode="numeric" maxlength="2" placeholder="10" /><span>% {$t("off")}</span>
          {:else if d.gives === "amount"}<input aria-label={$t("cdFixed")} bind:value={d.amount} inputmode="decimal" maxlength="9" placeholder="5" /><span>{s.currency} {$t("off")}</span>{/if}
          <button class="link danger" onclick={() => discs.splice(i, 1)}>{$t("remove")}</button>
        </div>
        <details open={!!(d.from || d.to || d.min || d.uses)}><summary class="small">{$t("cdLimits")}</summary>
          <div class="limits">
            <label>{$t("cdFrom")}<input type="date" bind:value={d.from} /></label>
            <label>{$t("cdTo")}<input type="date" bind:value={d.to} /></label>
            <label>{$t("xMinimum")} ({s.currency})<input bind:value={d.min} inputmode="decimal" maxlength="9" placeholder={$t("xNone")} /></label>
            <label>{$t("cdUses")}<input bind:value={d.uses} inputmode="numeric" maxlength="6" placeholder={$t("cdNoLimit")} /></label>
          </div></details>
        {#if codeError(d)}<p class="small err">{$t(codeError(d) as any)}</p>{/if}
      </div>
    {/each}
    {#if discs.length < 10}<button class="ghost" onclick={() => discs.push(newCode())}>+ {$t("addCode")}</button>{/if}
    <h2 id="pc-sale">{$t("saleTitle")}</h2>
    <label class="check"><input type="checkbox" bind:checked={sale.on} /> {$t("saleOn")}</label>
    {#if sale.on}
      <div class="row disc">
        <input aria-label={$t("percentOff")} bind:value={sale.percent} inputmode="numeric" maxlength="2" /><span>% {$t("off")}</span>
        <label class="inl">{$t("cdFrom")}<input type="date" bind:value={sale.from} /></label>
        <label class="inl">{$t("saleUntil")}<input type="date" bind:value={sale.until} /></label>
      </div>
      <label>{$t("saleWhere")}<input bind:value={sale.countries} placeholder={$t("saleWherePh")} spellcheck="false" /></label>
      {#if sale.countries.trim()}<p class="small" class:err={!readCountries(sale.countries).length}>{readCountries(sale.countries).map(countryName).join(", ") || $t("saleWhereBad")}</p>{/if}
      <p class="muted small">{$t("saleHelp")}</p>
    {/if}
    {/if}
    {#if show("options")}
    <h2>{$t("vacationTitle")}</h2>
    <label class="check"><input type="checkbox" bind:checked={s.vacation} /> {$t("vacationOn")}</label>
    {#if s.vacation}<label>{$t("vacationNote")}<input bind:value={s.vacation_note} maxlength="300" placeholder={$t("vacationPh")} /></label>
      <label class="check"><input type="checkbox" bind:checked={vac.on} /> {$t("vacReply")}</label>
      {#if vac.on}<label>{$t("vacReplyText")}<textarea rows="3" bind:value={vac.text} maxlength="2000" placeholder={s.vacation_note || $t("vacReplyPh")}></textarea></label>{/if}
      <p class="muted small">{$t("vacReplyHelp")}</p>
    {/if}
    {/if}
    {#if show("policies")}
    {#if part === "policies"}<PolicyTabs bind:value={s.policies} /><ShopFaqEdit bind:list={faq} />
    {:else}<label>{$t("policies")}<textarea bind:value={s.policies} rows="4" maxlength="5000" placeholder={$t("policiesPh")}></textarea></label>{/if}
    {/if}
    <div class="row savebar">
      {#if storeMissing}<span class="small muted miss">{storeMissing}</span>{/if}
      {#if !store}<label class="small"><input type="checkbox" bind:checked={rulesOk} /> {$t("sfRules")} (<a href={SITE_URL + "/prohibited/"} target="_blank" rel="noopener">{$t("sfRulesLink")}</a>)</label>{/if}
      <button class="btn" onclick={saveStore} disabled={busy || !storeValid}>{busy ? $t("saving") : store ? $t("save") : $t("create")}</button>
      {#if store && part !== "pay" && part !== "sales"}<button class="ghost" onclick={() => (livePrev = true)}>👁 {$t("lkLive")}</button>{/if}
      {#if okMsg}<span class="okm">✓ {okMsg}</span>{/if}
      {#if !store && draftNote}<span class="small muted">✓ {draftNote}</span>{/if}
    </div>
    {#if msg}<p class="err">{msg}</p>{/if}
  </div>
  {#if store && livePrev}<LivePreview {api} storeId={store.key} storeValue={liveStore} look={part === "info" ? $state.snapshot(shopLook) as Look : null} onclose={() => (livePrev = false)} onsave={async () => { await saveStore(); if (!msg) livePrev = false; }} saving={busy} />{/if}
  {#if !store}<ShopPreview {s} sections={[...new Set(sectionsText.split("\n").map(x => x.trim()).filter(Boolean))].slice(0, 20)} {products} />{/if}
  </div>
{:else if !formOpen}
  <div class="lhead">
    <h1>{$t("listings")}</h1>
    <label class="lsearch"><input type="search" bind:value={q} placeholder={$t("searchListingsPh")} aria-label={$t("searchListings")} /></label>
    {#if store}<button class="ghost impb" onclick={() => (shopPrev = true)}>👁 {$t("lkLive")}</button>{/if}
    <button class="ghost impb" aria-expanded={showImport} onclick={() => (showImport = !showImport)}>⇪ {$t("importEtsy")}</button>
    <button class="btn" onclick={newListing}>+ {$t("addListing")}</button>
  </div>
  {#if store && shopPrev}<LivePreview {api} storeId={store.key} onclose={() => (shopPrev = false)} saved />{/if}
  {#if showGaps && store}<Gaps storeId={b64(store.hash)} {products} save={saveProductValue} done={load} close={() => (showGaps = false)} open={editProduct} />
  {:else if textOnly}<div class="dupbar"><span>{fill($t("gpBar"), textOnly)}</span><button class="btn sm" onclick={() => (showGaps = true)}>✨ {$t("gpBtn")}</button></div>{/if}
  {#if showImport}<div class="imptop"><ImportProducts {api} {store} done={load} /></div>{/if}
  <div class="lbody">
    <div>
      {#if extraCopies.length}
        <div class="dupbar">
          <span>{fill($t("dupFound"), extraCopies.length)}</span>
          <button class="btn sm" disabled={busy} onclick={removeDuplicates}>{busy && dedupeDone ? `${dedupeDone} / ${extraCopies.length}` : $t("dupRemove")}</button>
        </div>
      {/if}
      <div class="bulk">
        <label class="selall"><input type="checkbox" checked={visible.length > 0 && visible.every(x => picked.includes(x.key))} onchange={e => (picked = (e.target as HTMLInputElement).checked ? visible.map(x => x.key) : [])} aria-label={$t("selectAll")} /></label>
        <button class="ghost sm" disabled={!picked.length} onclick={() => setFeatured(true)}>★ {$t("feature")}</button>
        <button class="ghost sm" disabled={!picked.length} onclick={() => setFeatured(false)}>{$t("unfeature")}</button>
        <select class="sm" disabled={!picked.length || busy} bind:value={bulkSec} onchange={bulkMove} aria-label={$t("secMove")}>
          <option value="">{$t("secMove")}</option>
          {#each store?.value.sections ?? [] as sec}<option value={sec}>{sec}</option>{/each}
          <option value="__none">{$t("secNone")}</option>
          <option value="__new">＋ {$t("secNew")}</option>
        </select>
        {#if newSecFor === "__bulk"}
          <form class="newsec inline" onsubmit={e => { e.preventDefault(); const list = products.filter(x => picked.includes(x.key)); newSectionFor(list).then(() => { picked = []; bulkSec = ""; }); }}>
            <input bind:value={newSecName} maxlength="40" placeholder={$t("secNamePh")} />
            <button type="submit" class="btn sm" disabled={busy || !newSecName.trim()}>{$t("add")}</button><button type="button" class="link" onclick={() => { newSecFor = ""; bulkSec = ""; }}>{$t("cancel")}</button>
          </form>
        {/if}
        <select class="sm" disabled={!picked.length || busy} bind:value={bulkAct} aria-label={$t("bulkEdit")} onfocus={() => (profiles = readProfiles())}>
          <option value="">{$t("bulkEdit")} ▾</option>
          <option value="tags">{$t("bulkTags")}</option>
          <option value="price">{$t("bulkPrice")}</option>
          <option value="sale">{$t("bulkPromo")}</option>
          <option value="saleoff" disabled={!products.some(x => picked.includes(x.key) && $ownSales[x.key])}>{$t("bulkPromoEnd")}</option>
          <option value="ship" disabled={!profiles.length}>{$t("bulkShip")}</option>
          <option value="pers">{$t("bulkPers")}</option>
          <option value="made">{$t("bulkMade")}</option>
        </select>
        <button class="ghost sm dangerb" disabled={!picked.length} onclick={removePicked}>{$t("delete")}{picked.length ? ` (${picked.length})` : ""}</button>
      </div>
      {#if bulkAct && picked.length}
        <form class="bulkform" onsubmit={e => { e.preventDefault(); runBulk(); }}>
          <b>{fill($t("bulkFor"), picked.length)}</b>
          {#if bulkAct === "tags"}
            <!-- svelte-ignore a11y_autofocus -->
            <input bind:value={bulkTags} placeholder={$t("tagsPh")} aria-label={$t("bulkTags")} autofocus />
          {:else if bulkAct === "made"}
            <div class="bmade"><MadeHow bind:more={bulkMade} /></div>
          {:else if bulkAct === "price"}
            {#if bulkPriceMode === "new"}
              <!-- svelte-ignore a11y_autofocus -->
              <label class="inl">{$t("bulkNewPrice")} <input bind:value={bulkNewPrice} inputmode="decimal" placeholder="25.00" aria-label={$t("bulkNewPrice")} autofocus /> {store?.value.currency ?? ""}</label>
              <span class="small muted">{$t("bulkNewPriceHelp")}</span>
              <button type="button" class="link small" onclick={() => (bulkPriceMode = "pct")}>{$t("bulkByPct")}</button>
            {:else}
              <label class="inl"><input bind:value={bulkPct} inputmode="decimal" placeholder="10" aria-label={$t("bulkPrice")} />%</label>
              <span class="small muted">{$t("bulkPriceHelp")}</span>
              <button type="button" class="link small" onclick={() => (bulkPriceMode = "new")}>{$t("bulkByNew")}</button>
            {/if}
          {:else if bulkAct === "sale"}
            <!-- svelte-ignore a11y_autofocus -->
            <label class="inl"><input class="pct" bind:value={bulkSalePct} inputmode="numeric" maxlength="2" aria-label={$t("percentOff")} autofocus />% {$t("off")}</label>
            <label class="inl">{$t("saleUntil")} <input type="date" bind:value={bulkSaleUntil} min={new Date().toISOString().slice(0, 10)} /></label>
            <span class="small muted">{$t("isHelp")}{#if saleNow(store?.value)} {$t("isBoth")}{/if}</span>
          {:else if bulkAct === "saleoff"}
            <span class="small muted">{$t("isEndHelp")}</span>
          {:else if bulkAct === "pers"}
            <label class="inl"><input type="radio" bind:group={bulkPersMode} value="on" /> {$t("bulkPersOn")}</label>
            {#if bulkPersMode === "on"}<PersEdit bind:value={bulkPersText} label={$t("persLabel")} placeholder={$t("impPersPh")} /><label class="inl"><input type="checkbox" bind:checked={bulkPersReq} /> {$t("bulkPersReq")}</label>{/if}
            <label class="inl"><input type="radio" bind:group={bulkPersMode} value="off" /> {$t("bulkPersOff")}</label>
          {:else}
            <select bind:value={bulkProf} aria-label={$t("bulkShip")}><option value="">{$t("chooseProfile")}</option>{#each profiles as sp}<option value={sp.name}>{sp.name}</option>{/each}</select>
          {/if}
          <button type="submit" class="btn sm" disabled={busy || (bulkAct === "tags" ? !bulkTags.trim() : bulkAct === "price" ? (bulkPriceMode === "new" ? !(Number(bulkNewPrice.replace(",", ".")) > 0) : !Number(bulkPct.replace(",", "."))) : bulkAct === "sale" ? !(Number(bulkSalePct) >= 1 && Number(bulkSalePct) <= 90) : bulkAct === "made" ? !bulkMade : bulkAct === "pers" || bulkAct === "saleoff" ? false : !bulkProf)}>{$t("apply")}</button>
          <button type="button" class="link" onclick={() => { bulkAct = ""; bulkPriceMode = "new"; }}>{$t("cancel")}</button>
        </form>
      {/if}
      {#if bulkDone}<p class="okm small">✓ {bulkDone}</p>{/if}
      {#if msg}<p class="err">{msg}</p>{/if}
      {#if status === "drafts"}
        {#if !drafts.length}<p class="muted">{$t("noDrafts")}</p>{/if}
        <div class="llist">
          {#each drafts as d (d.id)}
            <div class="lrow">
              <div class="thumb"><Cover focus={focusOf(d.p)} src={d.p.cover_image} category={d.p.category} title={d.p.title} /></div>
              <button class="open grow" onclick={() => openDraft(d)}><b>{d.p.title || $t("untitled")}</b><span class="small muted">{$t("draftSavedOn")} {new Date(d.saved).toLocaleString()}</span></button>
              <button class="link" onclick={() => openDraft(d)}>{$t("edit")}</button>
              <button class="link danger" onclick={() => dropDraft(d.id)}>{$t("delete")}</button>
            </div>
          {/each}
        </div>
      {:else if !products.length}
        <div class="emptyl"><p>{$t("noListingsYet")}</p><div class="row cen"><button class="btn" onclick={newListing}>+ {$t("addListing")}</button><button class="ghost" onclick={() => (showImport = true)}>⇪ {$t("importEtsy")}</button></div></div>
      {:else if !visible.length}<p class="muted">{$t("noMatch")}</p>{/if}
      {#if status !== "drafts"}
      {#if layout === "grid"}
        <div class="lgrid">
          {#each pageItems as pr (pr.key)}
            <div class="lcard" class:sel={picked.includes(pr.key)}>
              <button class="open" onclick={() => editProduct(pr)}>
                <div class="im"><Cover focus={focusOf(pr.value)} src={pr.value.cover_image} category={pr.value.category} title={pr.value.title} /></div>
                <span class="tt">{pr.value.title}</span>
                <span class="small muted">{stockText(pr)}</span>
                <span class="pr">{priceText(pr)}{@render was(pr)}</span>
              </button>
              <div class="cfoot">
                <input type="checkbox" checked={picked.includes(pr.key)} onchange={() => togglePick(pr.key)} aria-label={pr.value.title} />
                <button class="starb" class:on={pr.value.featured} aria-pressed={!!pr.value.featured} title={$t("featuredLabel")} onclick={() => toggleStar(pr)}>★</button>
                <details class="gear"><summary aria-label={$t("edit")}>⚙ ▾</summary>
                  <div class="menu"><button onclick={() => editProduct(pr)}>{$t("edit")}</button><button onclick={() => copyListing(pr)}>{$t("copyListing")}</button>
                    <a href={webLink(pr)} target="_blank" rel="noopener">{$t("viewOnWeb")} ↗</a>
                    <button onclick={e => { closeMenu(e); navigator.clipboard?.writeText(webLink(pr)); }}>{$t("copyLink")}</button>
                    <button class="danger" onclick={() => remove(pr)}>{$t("delete")}</button>
                    <div class="msep">{$t("secMenu")}</div>
                    {#if newSecFor === pr.key}
                      <form class="newsec" onsubmit={e => { e.preventDefault(); newSectionFor([pr]); }}>
                        <!-- svelte-ignore a11y_autofocus -->
                        <input bind:value={newSecName} maxlength="40" placeholder={$t("secNamePh")} autofocus />
                        <div class="row"><button type="submit" class="btn sm" disabled={busy || !newSecName.trim()}>{$t("add")}</button><button type="button" class="link" onclick={() => (newSecFor = "")}>{$t("cancel")}</button></div>
                      </form>
                    {:else}
                      <button class="sec" onclick={() => { newSecName = ""; newSecFor = pr.key; }}>＋ {$t("secNew")}</button>
                      {#each store.value.sections ?? [] as sec}
                        <button class="sec" class:cur={pr.value.section === sec} disabled={busy} onclick={e => { closeMenu(e); moveToSection([pr], sec); }}>{pr.value.section === sec ? "✓ " : ""}{sec}</button>
                      {/each}
                      {#if pr.value.section}<button class="sec" disabled={busy} onclick={e => { closeMenu(e); moveToSection([pr], ""); }}>{$t("secNone")}</button>{/if}
                    {/if}
                  </div>
                </details>
              </div>
            </div>
          {/each}
        </div>
      {:else}
        <div class="llist">
          {#each pageItems as pr (pr.key)}
            <div class="lrow" class:sel={picked.includes(pr.key)}>
              <input type="checkbox" checked={picked.includes(pr.key)} onchange={() => togglePick(pr.key)} aria-label={pr.value.title} />
              <div class="thumb"><Cover focus={focusOf(pr.value)} src={pr.value.cover_image} category={pr.value.category} title={pr.value.title} /></div>
              <button class="open grow" onclick={() => editProduct(pr)}><b>{#if pr.value.featured}★ {/if}{pr.value.title}</b><span class="small muted">{pr.value.section || ""}</span></button>
              <span class="small muted">{stockText(pr)}</span>
              <span class="pr">{priceText(pr)}{@render was(pr)}</span>
              <button class="link" onclick={() => editProduct(pr)}>{$t("edit")}</button>
              <a class="link" href={webLink(pr)} target="_blank" rel="noopener">{$t("viewOnWeb")} ↗</a>
              <button class="link danger" onclick={() => remove(pr)}>{$t("delete")}</button>
            </div>
          {/each}
        </div>
      {/if}
      {/if}
      {#if pages > 1 && status !== "drafts"}
        <nav class="pager" aria-label={$t("pages")}>
          <button disabled={page === 0} onclick={() => (page -= 1)} aria-label="‹">‹</button>
          {#each Array(pages) as _, i}<button class:on={page === i} aria-current={page === i ? "page" : undefined} onclick={() => (page = i)}>{i + 1}</button>{/each}
          <button disabled={page >= pages - 1} onclick={() => (page += 1)} aria-label="›">›</button>
        </nav>
      {/if}
    </div>
    <aside class="lside">
      <div class="lay" role="group" aria-label={$t("layout")}>
        <button class:on={layout === "grid"} aria-pressed={layout === "grid"} onclick={() => (layout = "grid")} aria-label={$t("gridView")}>▦</button>
        <button class:on={layout === "list"} aria-pressed={layout === "list"} onclick={() => (layout = "list")} aria-label={$t("listView")}>☰</button>
      </div>
      <label>{$t("sortBy")}<select bind:value={sort}>
        <option value="new">{$t("sortNew")}</option><option value="old">{$t("sortOld")}</option>
        <option value="az">{$t("sortAz")}</option><option value="za">{$t("sortZa")}</option><option value="plow">{$t("sortPriceLow")}</option>
        <option value="phigh">{$t("sortPriceHigh")}</option><option value="stock">{$t("sortStock")}</option>
        <option value="stockhi">{$t("sortStockHi")}</option>
      </select></label>
      <fieldset>
        <legend>{$t("listingStatus")}</legend>
        <label class="rad"><input type="radio" bind:group={status} value="all" /> {$t("all")} <span>{products.length}</span></label>
        <label class="rad"><input type="radio" bind:group={status} value="active" /> {$t("active")} <span>{products.filter(x => !isSoldOut(x)).length}</span></label>
        <label class="rad"><input type="radio" bind:group={status} value="soldout" /> {$t("soldOut")} <span>{products.filter(isSoldOut).length}</span></label>
        <label class="rad"><input type="radio" bind:group={status} value="drafts" /> {$t("drafts")} <span>{drafts.length}</span></label>
      </fieldset>
      <label class="rad"><input type="checkbox" bind:checked={onlyFeatured} /> {$t("featured")}</label>
      <label class="rad"><input type="checkbox" bind:checked={fewPhotos} /> {fill($t("fFewPhotos"), FEW)} <span>{products.filter(x => photosOf(x.value) < FEW).length}</span></label>
      <label>{$t("fVideo")}<select bind:value={videoFilter}><option value="">{$t("all")}</option><option value="yes">{$t("fWithVideo")}</option><option value="no">{$t("fNoVideo")}</option></select></label>
      {#if allTags.length}<label>{$t("fTag")}<select bind:value={tagFilter}><option value="">{$t("all")}</option>{#each allTags as x}<option value={x}>{x}</option>{/each}</select></label>{/if}
      {#if store.value.sections?.length}
        <label>{$t("sections")}<select bind:value={secFilter}><option value="">{$t("all")}</option>{#each store.value.sections as sec}<option value={sec}>{sec}</option>{/each}</select></label>
      {/if}
      <button class="link mng" onclick={() => nav("set-info")}>{$t("mngSections")}</button>
      {#if profiles.length}
        <label>{$t("shipProfile")}<select bind:value={profFilter}><option value="">{$t("all")}</option>{#each profiles as sp}<option value={sp.name}>{sp.name}</option>{/each}<option value="__none">{$t("noProfile")}</option></select></label>
      {/if}
      <button class="link mng" onclick={() => nav("set-shipping")}>{$t("mngProfiles")}</button>
      <button class="link" onclick={editShop}>✎ {$t("editShop")}</button>
    </aside>
  </div>
{:else if wiz && !editingProduct && store}
  <ListingWizard bind:p bind:ship bind:kind bind:free bind:pFiles bind:profilePick bind:sub bind:attrs bind:opts currency={store.value.currency ?? ""} {takesFiat} {takesHot} {canFree} {cats} {profiles}
    maxPhotos={MAX_PHOTOS} {busy} {msg} problems={problems} addFiles={addFiles} {applyProfile} publish={tryPublish} full={() => { wiz = false; window.scrollTo({ top: 0 }); }}
    draft={() => { saveDraft(); closeForm(); }} cancel={closeForm} hasPers={!!more.pers.trim()}
    storeId={b64(store.hash)} persAsk={more.pers} gotTags={tg => { if (!more.tags.trim()) more.tags = tg.join(", "); }}
      parts={{ media: sMedia, ai: sAi, trans: sTrans, tags: sTags, opts: sOpts, pers: sPers, shipMore: sShipMore, profSave: sProfSave, own: sOwn, settings: sSettings }} />
{:else}
  <nav class="crumbs"><button class="link" onclick={closeForm}>{$t("listings")}</button> › <span>{editingProduct ? editingProduct.value.title : $t("newListing")}</span></nav>
  <h1 class="ftitle">{editingProduct ? $t("editProduct") : $t("newListing")}</h1>
  <div class="ftabs" role="tablist">
    {#each [["f-photos", "tabPhotos"], ["f-about", "tabAbout"], ["f-options", "options"], ["f-price", "tabPrice"], ["f-ship", kind === "physical" ? "tabShipping" : "file"], ["f-own", "ownT"], ["f-settings", "tabSettings"]] as [id, label]}
      <button role="tab" onclick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>{$t(label as any)}</button>
    {/each}
  </div>
  <div class="fform">
    {#if !editingProduct}
      <section class="fcard">
        <h2>{$t("whatSell")}</h2>
        <div class="kind" role="radiogroup">
          <label><input type="radio" bind:group={kind} value="physical" /> {$t("kindPhysical")}</label>
          <label><input type="radio" bind:group={kind} value="digital" /> {$t("kindDigital")}</label>
        </div>
      </section>
    {/if}
    <section class="fcard" id="f-photos">
      <h2>{$t("tabPhotos")}</h2>
      <p class="muted small">{$t("photosHelp")}</p>
      <div class="photos">
        {#if p.cover_image}<div class="ph main"><img src={p.cover_image} alt="" /><span class="badge">{$t("coverBadge")}</span><button class="x" aria-label={$t("delete")} onclick={() => { p.cover_image = ""; noFocus(); }}>×</button></div>{/if}
        {#each p.images as img, i}
          <div class="ph"><img src={img} alt="" /><button class="mv" title={$t("photoFirst")} aria-label={$t("photoFirst")} onclick={() => movePhoto(i)}>◀</button><button class="x" aria-label={$t("delete")} onclick={() => (p.images = p.images.filter((_, j) => j !== i))}>×</button></div>
        {/each}
        {#if !p.cover_image || p.images.length < EXTRA_PHOTOS}
          <label class="drop">+ {$t("addPhotos")}<input type="file" accept="image/*" multiple onchange={onAnyPhotos} /></label>
        {/if}
      </div>
      {@render sMedia()}
    </section>
    <section class="fcard" id="f-about">
      <h2>{$t("tabAbout")}</h2>
      {@render sAi()}
      <label>{$t("title")}<input id="pf-title" class:bad={tried && bad.has("pf-title")} bind:value={p.title} maxlength="140" /></label>
      <label>{$t("description")}<textarea bind:value={p.description} rows="6" maxlength="5000"></textarea></label>
      {@render sTrans()}
      <label>{$t("category")}<select bind:value={p.category}>{#each cats as c}<option value={c}>{$t(c)}</option>{/each}</select></label>
      {#if subsOf(p.category).length}
        <label>{$t("subcategory")}<select bind:value={sub}><option value="">{$t("subChoose")}</option>{#each subsOf(p.category) as x}<option value={x.k}>{subName(x, $lang)}</option>{/each}<option value="other">{$t("subOther")}</option></select></label>
        {#if sub === "other"}
          <label>{$t("subOtherWhat")}<input value={(attrs.other_kind as string) ?? ""} oninput={e => (attrs.other_kind = e.currentTarget.value)} maxlength="80" placeholder={$t("subOtherPh")} /></label>
        {/if}
      {/if}
      {@render sTags()}
      <AttrFields category={p.category} {sub} bind:attrs />
      <MadeHow bind:more={p.more} />
    </section>
    <section class="fcard" id="f-options">
      <h2>{$t("options")}</h2>
      <p class="muted small">{$t("optionsHelp")}</p>
      {@render sOpts()}
      <h3>{$t("persTitle")}</h3>
      {@render sPers()}
    </section>
    <section class="fcard" id="f-price">
      <h2>{$t("tabPrice")}</h2>
      {#if kind === "digital"}
        <label class="check"><input type="checkbox" bind:checked={free} disabled={!canFree && !free} /> {$t("freeOn")}</label>
        <p class="small muted">{canFree ? $t("freeHelp") : $t("freeNeedMethod")}</p>
      {/if}
      {#if !(free && kind === "digital")}
      <div class="two">
        {#if takesFiat}<label>{$t("priceFiat")} ({store.value.currency})<input id="pf-price" class:bad={tried && bad.has("pf-price")} bind:value={p.price_fiat} inputmode="decimal" placeholder="25.00" /></label>{/if}
        {#if takesHot}<label>{takesFiat ? $t("priceHotOpt") : $t("price")}<input id="pf-hot" class:bad={tried && bad.has("pf-hot")} bind:value={p.price_hot} inputmode="decimal" placeholder="1200" /></label>{/if}
      </div>
      {/if}
      {#if kind === "physical"}<label class="half">{$t("stock")}<input id="pf-stock" class:bad={tried && bad.has("pf-stock")} bind:value={ship.stock} inputmode="numeric" placeholder="10" /></label>{/if}
    </section>
    <section class="fcard" id="f-ship">
      {#if kind === "digital"}
        <h2>{$t("file")}</h2>
        <p class="muted small">{fill($t("fileHelp"), MAX_FILES)}</p>
        {#if busy && upNote}<p class="small" role="status">{upNote}</p>{/if}
        <ul class="flist">
          {#if editingProduct}{@const pr = editingProduct}{#each files[pr.key] ?? [] as f}<li><span class="ok">✓</span> {f.file_name} <span class="muted small">{fmtSize(f.size)}</span> <button class="link danger" onclick={() => dropFile(pr, f)}>{$t("remove")}</button></li>{/each}{/if}
          {#each pFiles as f, i}<li>{f.name} <span class="muted small">{fmtSize(f.size)}</span> <button class="link danger" onclick={() => pFiles.splice(i, 1)}>{$t("remove")}</button></li>{/each}
        </ul>
        {#if roomForFiles > 0}<input id="pf-file" class:bad={tried && bad.has("pf-file")} type="file" multiple onchange={pickFiles} aria-label={$t("file")} />{/if}
      {:else}
        <h2>{$t("tabShipping")}</h2>
        <div class="profrow">
          <label>{$t("shipProfile")}<select bind:value={profilePick} onchange={() => applyProfile(profilePick)}>
            <option value="">{profiles.length ? $t("chooseProfile") : $t("noProfiles")}</option>
            {#each profiles as pr}<option value={pr.name}>{pr.name}</option>{/each}</select></label>
          {#if profilePick}<button class="link danger" onclick={() => deleteProfile(profilePick)}>{$t("delete")}</button>{/if}
        </div>
        <div class="two">
          {#if takesFiat}<label>{$t("shippingFiat")}<input id="pf-ship" class:bad={tried && bad.has("pf-ship")} bind:value={ship.shipping_fiat} inputmode="decimal" placeholder="0" /></label>{/if}
          {#if takesHot}<label>{$t("shipping")}<input id="pf-shiphot" class:bad={tried && bad.has("pf-shiphot")} bind:value={ship.shipping_hot} inputmode="decimal" placeholder="0" /></label>{/if}
        </div>
      {@render sShipMore()}
        <label class="half">{$t("processing")}<input id="pf-days" class:bad={tried && bad.has("pf-days")} bind:value={ship.processing_days} inputmode="numeric" placeholder="3" /></label>
      {@render sProfSave()}
      {/if}
    </section>
    <section class="fcard" id="f-own">
      <h2>{$t("ownT")}</h2>
      {@render sOwn()}
    </section>
    <section class="fcard" id="f-settings">
      <h2>{$t("tabSettings")}</h2>
      {@render sSettings()}
    </section>
  </div>
  {#if previewing}
    <div class="modal" role="dialog" aria-modal="true" aria-label={$t("previewBtn")}>
      <div class="mbox">
        <button class="x close" aria-label={$t("back")} onclick={() => (previewing = false)}>×</button>
        <div class="pv">
          <div class="pvim"><Cover focus={focusOf(p)} src={p.cover_image} category={p.category} title={p.title} /></div>
          <div><h2>{p.title || "—"}</h2><p class="pvprice">{p.price_fiat && takesFiat ? `${p.price_fiat} ${store.value.currency}` : p.price_hot ? `${p.price_hot} HOT` : ""}</p>
            {#each cleanOptions() as o}<label>{o.name}<select>{#each o.values as v}<option>{v}</option>{/each}</select></label>{/each}
            <p class="pre small">{p.description}</p></div>
        </div>
      </div>
    </div>
  {/if}
  <div class="fbar">
    <button class="link" onclick={closeForm}>{$t("cancel")}</button>
    {#if problems.length}<span class="small" class:muted={!tried} class:err={tried}>{$t("lfMissing")} {problems.map(x => x.text).join(" · ")}</span>{/if}
    <span class="sp"></span>
    {#if draftMsg}<span class="okm">✓ {draftMsg}</span>{/if}
    {#if !editingProduct}<button class="ghost" onclick={saveDraft}>{$t("saveDraft")}</button>{/if}
    <button class="ghost" onclick={() => (previewing = true)}>{$t("previewBtn")}</button>
    <button class="btn" onclick={tryPublish} disabled={busy}>{busy ? $t("saving") : editingProduct ? $t("save") : $t("publishBtn")}</button>
  </div>
  {#if msg}<p class="err">{msg}</p>{/if}
{/if}


<!-- Parts of the full form that the listing wizard shows too (same fields, same state). -->
{#snippet sMedia()}
      {#if p.cover_image}{#key p.cover_image}<CoverFocus bind:more={p.more} src={p.cover_image} />{/key}{/if}
      <h3>{$t("videoTitle")}</h3>
      <p class="muted small">{$t("videoHelp")}</p>
      {#each videos as v, i}
        <div class="vid"><!-- svelte-ignore a11y_media_has_caption --><video src={v} controls muted playsinline></video><button class="link danger" onclick={() => (videos = videos.filter((_, j) => j !== i))}>{$t("delete")}</button></div>
      {/each}
      {#if loadingMedia}<p class="muted small">{$t("mediaLoading")}</p>
      {:else if videos.length < 2}<label class="drop vdrop">+ {$t("videoAdd")}<input type="file" accept="video/mp4,video/webm" onchange={onVideo} /></label>{/if}
{/snippet}

{#snippet sAi()}
      {#if store}
        <AiFill storeId={b64(store.hash)} currency={store?.value.currency} photos={[p.cover_image, ...p.images].filter(Boolean)} {kind} category={p.category} {sub}
          form={{ price: p.price_fiat, stock: ship.stock, shipping: ship.shipping_fiat, days: ship.processing_days, countries: readCountries(ship.ships_to), options: formOptions, pers: more.pers, persPrice: more.persPrice }}
          last={lastShipping} editing={!!editingProduct}
          answered={applyAnswers} apply={applyAi} addPhotos={addPageMedia} toImport={() => { closeForm(); showImport = true; }} />
      {/if}
{/snippet}

{#snippet sTrans()}
      <Translations bind:more={p.more} title={p.title} description={p.description} />
{/snippet}

{#snippet sTags()}
      <label>{$t("tagsLabel")}<input bind:value={more.tags} placeholder={$t("tagsPh")} /></label>
      <p class="muted small">{fill($t("tagsHelp"), cleanTags(more.tags).length)}</p>
{/snippet}

{#snippet sOpts()}
      {#each opts as o, i}
        <div class="two">
          <input bind:value={o.name} maxlength="40" placeholder={$t(i === 0 ? "optNamePh1" : i === 1 ? "optNamePh2" : "optNamePh3")} aria-label={$t("optName")} />
          <input bind:value={o.values} placeholder={i === 0 ? "40 cm, 45 cm, 50 cm" : $t(i === 1 ? "optValsPh2" : "optValsPh3")} aria-label={$t("optValues")} />
        </div>
        <OptLists category={p.category} use={(name, values) => { o.name = name; o.values = values.join(", "); }} />
      {/each}
      {#if formOptions.some(o => o.name && o.values.length)}
        {#if takesFiat}<ChoiceTable options={formOptions} bind:value={more.prices} kind="price" head={`${$t("priceFiat")} (${store?.value.currency})`} placeholder={p.price_fiat || "25.00"} />{/if}
        {#if kind === "physical"}<ChoiceTable options={formOptions} bind:value={more.stocks} kind="stock" head={$t("stockShort")} placeholder="0" />{/if}
      {/if}
      {#if listingPhotos.length > 1 && opts.some((_, i) => usable(i))}
        <div class="optph">
          <label class="check"><input type="checkbox" checked={!!optPics} onchange={e => (optPics = e.currentTarget.checked ? { o: opts.findIndex((_, i) => usable(i)), m: {} } : null)} /> {$t("optPhOn")}</label>
          <p class="muted small">{$t("optPhHelp")}</p>
          {#if optPics}
            {#if opts.filter((_, i) => usable(i)).length > 1}
              <select aria-label={$t("optName")} value={optPics.o} onchange={e => (optPics = { o: Number(e.currentTarget.value), m: {} })}>
                {#each opts as o, i}{#if usable(i)}<option value={i}>{o.name.trim()}</option>{/if}{/each}
              </select>
            {/if}
            {#each picValues as v (v)}
              <div class="oprow" role="group" aria-label={v}>
                <b>{v}</b>
                {#each listingPhotos as ph, i}
                  <button type="button" class="opbtn" aria-pressed={optPics.m[v] === ph} aria-label={`${v}: ${i + 1} / ${listingPhotos.length}`}
                    onclick={() => { const m = optPics!.m; if (m[v] === ph) delete m[v]; else m[v] = ph; }}><img src={ph} alt="" /></button>
                {/each}
              </div>
            {/each}
          {/if}
        </div>
      {/if}
{/snippet}

{#snippet sPers()}
      {#if askedBefore.length && (!more.pers.trim() || more.persExtra.length < 4)}
        <label class="half">{$t("persAgain")}<select value="" onchange={e => { askAgain(e.currentTarget.value); e.currentTarget.value = ""; }}>
          <option value="">{$t("attrPick")}</option>{#each askedBefore as q (q)}<option value={q}>{parsePers(q).text || q}</option>{/each}</select></label>
      {/if}
      <PersEdit bind:value={more.pers} bind:price={more.persPrice} cur={takesFiat ? store?.value.currency || "USD" : ""} label={$t("persLabel")} placeholder={$t("persPh")} />
      {#if more.pers.trim()}<label class="check"><input type="checkbox" bind:checked={more.persReq} /> {$t("persReq")}</label>
        {#each more.persExtra as f, i}
          <div class="persx">
            <PersEdit bind:value={f.prompt} bind:price={f.price} cur={takesFiat ? store?.value.currency || "USD" : ""} label={fill($t("persN"), i + 2)} placeholder={$t("persPh2")} />
            <label class="check"><input type="checkbox" bind:checked={f.required} /> {$t("persReq")}</label>
            <button class="link danger" onclick={() => (more.persExtra = more.persExtra.filter((_, j) => j !== i))}>{$t("delete")}</button>
          </div>
        {/each}
        {#if more.persExtra.length < 4}<button class="link" onclick={() => (more.persExtra = [...more.persExtra, { prompt: "", required: false, price: "" }])}>＋ {$t("persAdd")}</button>{/if}
      {/if}
{/snippet}

{#snippet sShipMore()}
        {#if takesFiat}
          <label class="half">{$t("shipExtra")}<input bind:value={ship.shipping_extra_fiat} inputmode="decimal" placeholder="0" /></label>
          <p class="muted small">{$t("shipExtraHelp")}</p>
        {/if}
        <label>{$t("shipsTo")}<input bind:value={ship.ships_to} placeholder="TR, DE, US" /></label>
        {#if takesFiat}
          <h3>{$t("shipRates")}</h3>
          <p class="muted small">{$t("shipRatesHelp")}</p>
          {#if ship.rates.length}
            <table class="vary">
              <thead><tr><th>{$t("shipCountry")}</th><th>{$t("shipFirst")} ({store?.value.currency})</th><th>{$t("shipEachMore")}</th><th></th></tr></thead>
              <tbody>
                {#each ship.rates as r, i}
                  <tr>
                    <td><input bind:value={r.country} maxlength="2" placeholder="US" aria-label={$t("shipCountry")} oninput={() => (r.country = r.country.toUpperCase())} /></td>
                    <td><input bind:value={r.price} inputmode="decimal" placeholder="0" aria-label={$t("shipFirst")} /></td>
                    <td><input bind:value={r.extra} inputmode="decimal" placeholder="0" aria-label={$t("shipEachMore")} /></td>
                    <td><button class="link danger" aria-label={$t("delete")} onclick={() => (ship.rates = ship.rates.filter((_, j) => j !== i))}>×</button></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
          <button class="link" onclick={() => (ship.rates = [...ship.rates, { country: "", price: "", extra: "" }])}>＋ {$t("shipAddCountry")}</button>
        {/if}
{/snippet}

{#snippet sProfSave()}
        <div class="profrow">
          <input bind:value={profileName} maxlength="40" placeholder={$t("profileNamePh")} aria-label={$t("profileNamePh")} />
          <button class="ghost sm" disabled={!profileName.trim()} onclick={saveProfile}>{$t("saveProfile")}</button>
        </div>
{/snippet}

{#snippet sOwn()}
      <p class="muted small">{$t("ownHelp")}</p>
      <label class="half">{$t("ownSku")}<input bind:value={own.sku} maxlength="60" placeholder={$t("ownSkuPh")} /></label>
      {#if firstChoices.length && opts[0].name.trim()}
        <details class="ownby" open={Object.keys(own.by).length > 0}>
          <summary>{fill($t("ownBy"), opts[0].name.trim())}</summary>
          <table class="vary"><tbody>
            {#each firstChoices as c (c)}<tr><td>{c}</td><td><input bind:value={own.by[c]} maxlength="60" aria-label={`${c} ${$t("ownSku")}`} /></td></tr>{/each}
          </tbody></table>
        </details>
      {/if}
      {#if kind === "physical"}
        <div class="ownrow">
          <label>{$t("ownW")}<input bind:value={own.w} inputmode="decimal" /></label>
          <label>{$t("ownUnit")}<select bind:value={own.wu}>{#each ["g", "kg", "oz", "lb"] as u}<option value={u}>{u}</option>{/each}</select></label>
        </div>
        <div class="ownrow">
          <label>{$t("ownL")}<input bind:value={own.l} inputmode="decimal" /></label>
          <label>{$t("ownB")}<input bind:value={own.b} inputmode="decimal" /></label>
          <label>{$t("ownH")}<input bind:value={own.h} inputmode="decimal" /></label>
          <label>{$t("ownUnit")}<select bind:value={own.su}>{#each ["cm", "mm", "in"] as u}<option value={u}>{u}</option>{/each}</select></label>
        </div>
      {/if}
      <label>{$t("ownNote")}<textarea bind:value={own.note} rows="2" maxlength="1000" placeholder={$t("ownNotePh")}></textarea></label>
{/snippet}

{#snippet sSettings()}
      {#if store?.value.sections?.length}
        <label class="half">{$t("section")}<select bind:value={p.section}><option value="">—</option>{#each store?.value.sections as sec}<option value={sec}>{sec}</option>{/each}</select></label>
      {:else}<p class="muted small">{$t("noSectionsYet")} <button class="link" onclick={editShop}>{$t("editShop")}</button></p>{/if}
      <label class="check"><input type="checkbox" bind:checked={p.featured} /> {$t("featuredLabel")}</label>
{/snippet}

<style>
  input.bad { border-color: var(--bad); box-shadow: 0 0 0 2px color-mix(in srgb, var(--bad) 25%, transparent); }
  .codebox { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 8px; margin-bottom: 10px; }
  .codebox select { width: auto; }
  .limits { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; margin-top: 8px; }
  .flist { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .dupbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; background: var(--warnbg); border-radius: 12px; padding: 12px 16px; margin-bottom: 14px; font-weight: 600; }
  .impb { min-height: 46px; }
  .imptop { margin: 0 0 20px; }
  .row.cen { justify-content: center; }
  .cardway { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; }
  .cardway legend { font-weight: 600; padding: 0; margin-bottom: 4px; }
  .iyzi { background: var(--card); border-radius: 12px; padding: 12px 16px; display: grid; gap: 6px; }
  .iyzi p, .iyzi ol { margin: 0; }
  .iyzi ol { padding-left: 20px; display: grid; gap: 10px; }
  .iyzinote { border-left: 3px solid var(--brand); padding: 6px 10px; background: var(--bg); border-radius: 6px; }
  .iyzisteps a.btn { margin-top: 8px; min-height: 38px; text-decoration: none; }
  .iyzilinks { display: grid; gap: 6px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; }
  .iyzilinks h3 { margin: 0; font-size: 15px; }
  .ilrow { display: grid; grid-template-columns: 110px 1fr 18px; gap: 4px 10px; align-items: center; }
  .ilrow .amt { font-weight: 700; }
  .ilrow .uses { grid-column: 2 / 4; }
  .ilrow input { grid-column: 1 / 3; padding: 7px 10px; font-size: 14px; }
  .ilrow input.bad { border-color: var(--bad); }
  .ilrow .ok { color: var(--ok); font-weight: 700; }
  .iyzimock { margin-top: 8px; }
  .iyzimock { display: grid; gap: 4px; margin-top: 4px; padding: 10px 12px; border: 1px dashed var(--soft); border-radius: 10px; max-width: 420px; }
  .iyzimock .row { display: flex; gap: 6px; }
  .iyzimock .fake { flex: 1; padding: 5px 8px; border: 1px solid var(--line); border-radius: 6px; opacity: .7; }
  .iyzimock .fakebtn { padding: 5px 10px; border-radius: 6px; background: var(--brand); color: #fff; }
  .needpay { background: var(--warnbg); border-radius: 10px; padding: 10px 14px; margin: 0; font-weight: 600; }
  .panel { display: grid; gap: 12px; max-width: 560px; border: 1px solid var(--line); border-radius: 18px; padding: 22px; align-content: start; }
  .savebar { position: sticky; bottom: 0; background: var(--bg); padding: 12px 0 4px; border-top: 1px solid var(--line); z-index: 2; }
  .okm { color: var(--ok); font-weight: 600; }
  .miss { flex-basis: 100%; }
  .editcols { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 28px; align-items: start; }
  .editcols.one { grid-template-columns: minmax(0, 1fr); }
  .editcols.one .panel { max-width: none; }
  .vedit { display: grid; gap: 12px; }
  .vhead { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
  .vhead h1 { margin: 0; }
  .vhead a.ghost { text-decoration: none; }
  .vcolors { background: var(--card); border-radius: 16px; padding: 18px 20px; }
  .vhint { margin: 0; }
  .vpage { --bleed: -24px; --up: 0; --down: -24px; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; padding: 0 24px 24px; background: var(--bg); }
  .vpage :global(.banner) { margin-top: 0 !important; }
  .dshade { position: fixed; inset: 0; background: #0004; z-index: 900; }
  .drawer { position: fixed; top: 0; right: 0; bottom: 0; width: min(440px, 100vw); z-index: 901; background: var(--bg); box-shadow: -8px 0 30px #0003; padding: 18px 20px; overflow: auto; display: grid; gap: 12px; align-content: start; }
  .dtop { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 18px; }
  @media (max-width: 960px) { .editcols { grid-template-columns: 1fr; } }
  .disc { align-items: center; gap: 8px; } .disc input:first-child { flex: 1; } .disc input:not(:first-child) { width: 72px; flex: none; } .disc input[type="date"] { width: 150px; } .codebox .disc input:first-child { min-width: 160px; } .codebox .disc select { width: auto; flex: none; }
  .logo { width: 84px; height: 84px; border-radius: 50%; object-fit: cover; }
  .bannerprev { width: 100%; aspect-ratio: 4 / 1; object-fit: cover; border-radius: 12px; }
  .optph { margin: 14px 0; }
  .ownby { margin: 4px 0 10px; } .ownby summary { cursor: pointer; }
  .ownrow { display: flex; flex-wrap: wrap; gap: 12px; } .ownrow label { flex: 1 1 110px; max-width: 170px; }
  .oprow { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 8px 0; border-bottom: 1px solid var(--line); }
  .oprow b { min-width: 110px; overflow-wrap: anywhere; }
  .opbtn { padding: 0; width: 52px; height: 52px; border: 2px solid var(--line); border-radius: 8px; overflow: hidden; background: none; cursor: pointer; }
  .opbtn img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .opbtn[aria-pressed="true"] { border-color: var(--brand); box-shadow: 0 0 0 2px var(--brand); }
  .photos { display: flex; gap: 8px; flex-wrap: wrap; }
  .ph { position: relative; }
  .ph img { width: 72px; height: 72px; object-fit: cover; border-radius: 10px; display: block; }
  .ph .x { position: absolute; top: -6px; right: -6px; width: 22px; height: 22px; border-radius: 50%; border: 0; background: var(--ink); color: var(--bg); cursor: pointer; line-height: 1; }
  .check { display: flex; gap: 8px; align-items: center; font-weight: 600; }
  table.vary { border-collapse: collapse; width: 100%; max-width: 520px; margin: 6px 0 14px; }
  table.vary th, table.vary td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  table.vary input { width: 100%; min-width: 80px; }
  .inl { display: flex; gap: 8px; align-items: center; font-weight: 500; }
  .inl input { width: auto; }
  .kind { display: flex; gap: 18px; flex-wrap: wrap; }
  .kind label { display: flex; gap: 6px; align-items: center; font-weight: 600; }
  .kind input, .check input { width: auto; margin: 0; flex: none; }
  .sub { font-size: 18px; margin: 8px 0 0; }
  .frow { display: grid; gap: 8px; padding: 16px 0; border-bottom: 1px solid var(--line); }
  .fhead { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .fhead .sm { padding: 6px 14px; font-size: 14px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .thumb { width: 76px; flex: none; border-radius: 10px; overflow: hidden; }
  .row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .ok { color: var(--ok); }
  /* Listings page */
  .lhead { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin-bottom: 22px; }
  .lhead h1 { margin: 0; font-size: 28px; margin-right: auto; }
  .lsearch input { width: min(420px, 60vw); border-radius: 999px; }
  .lbody { display: grid; grid-template-columns: minmax(0, 1fr) 240px; gap: 28px; align-items: start; }
  @media (max-width: 900px) { .lbody { grid-template-columns: 1fr; } .lside { order: -1; } }
  .lside { display: grid; gap: 16px; position: sticky; top: 16px; }
  .lside fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; }
  .lside legend { font-weight: 700; font-size: 17px; margin-bottom: 6px; }
  .rad { display: flex; gap: 8px; align-items: center; justify-content: flex-start; font-weight: 500; }
  .rad input { width: auto; margin: 0; flex: none; }
  .bulk button:disabled { opacity: .45; cursor: default; }
  .rad span { color: var(--soft); font-size: 14px; }
  .lay { display: flex; gap: 8px; }
  .lay button { width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--ink); background: var(--bg); color: var(--ink); cursor: pointer; font-size: 18px; }
  .lay button.on { background: var(--ink); color: var(--bg); }
  .bulk { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 18px; }
  .selall { border: 1px solid var(--ink); border-radius: 999px; padding: 8px 14px; display: flex; }
  .sm { padding: 8px 16px; }
  .dangerb:not(:disabled) { color: var(--bad); border-color: var(--bad); }
  .lgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 16px; }
  .lcard { border: 1px solid var(--line); border-radius: 6px; background: var(--bg); display: flex; flex-direction: column; }
  .lcard.sel { outline: 2px solid var(--ink); }
  .open { all: unset; cursor: pointer; display: flex; flex-direction: column; gap: 3px; padding-bottom: 10px; }
  .open:focus-visible { outline: 3px solid var(--blue); }
  .lcard .open > :not(.im) { padding: 0 10px; }
  .lcard .im { overflow: hidden; border-radius: 6px 6px 0 0; margin-bottom: 6px; }
  .tt { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pr { font-weight: 600; }
  .cfoot { display: flex; align-items: center; justify-content: space-between; border-top: 1px solid var(--line); padding: 8px 12px; margin-top: auto; }
  .starb { border: 0; background: none; font-size: 22px; color: var(--soft); cursor: pointer; line-height: 1; }
  .starb.on { color: #e8a317; }
  .gear { position: relative; }
  .gear summary { list-style: none; cursor: pointer; font-size: 18px; color: var(--soft); }
  .gear summary::-webkit-details-marker { display: none; }
  .menu { position: absolute; right: 0; bottom: 30px; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 8px 24px #0002; display: grid; min-width: 140px; z-index: 5; overflow: hidden; }
  .menu button { all: unset; cursor: pointer; padding: 10px 14px; }
  .menu button:hover, .menu button:focus-visible { background: var(--hover); }
  .menu .danger { color: var(--bad); }
  .menu { min-width: 220px; max-height: 70vh; overflow-y: auto; }
  .menu .msep { padding: 10px 14px 4px; border-top: 1px solid var(--line); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--soft); }
  .menu .sec { padding: 8px 14px; font-size: 14px; }
  .menu .sec.cur { font-weight: 600; }
  .menu .sec:disabled { opacity: .5; cursor: default; }
  .newsec { padding: 6px 14px 12px; display: grid; gap: 8px; }
  .menu .newsec button.btn { background: var(--ink); color: var(--bg); padding: 7px 16px; border-radius: 999px; font-weight: 600; }
  .menu .newsec button.btn:disabled { opacity: .45; }
  .bulk select { width: auto; min-width: 170px; }
  .vid { display: flex; gap: 12px; align-items: flex-end; }
  .ph .mv { position: absolute; left: 6px; bottom: 6px; border: 0; border-radius: 999px; width: 28px; height: 28px; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; }
  .vid video { width: 220px; max-height: 260px; border-radius: 10px; background: #000; }
  .vdrop { width: 220px; height: 80px; }
  .persx { display: grid; grid-template-columns: 1fr auto auto; gap: 10px; align-items: end; }
  .bulkform { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; margin: -6px 0 16px; background: var(--soft-bg, transparent); }
  .bulkform input { width: auto; min-width: 220px; }
  .bmade { flex: 1 1 100%; }
  .bulkform .inl { display: inline-flex; align-items: center; gap: 4px; }
  .bulkform .inl input { min-width: 0; width: 80px; }
  .mng { font-size: 13px; text-align: left; margin-top: -6px; }
  .gear .menu a { display: block; padding: 8px 12px; color: inherit; text-decoration: none; }
  .gear .menu a:hover { background: var(--hover, rgba(0,0,0,.05)); }
  .newsec input { width: 100%; }
  .newsec .row { display: flex; gap: 10px; align-items: center; }
  .newsec.inline { display: inline-flex; padding: 0; align-items: center; }
  .newsec.inline input { width: 200px; }
  .llist { display: grid; }
  .lrow { display: flex; gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid var(--line); }
  .lrow .thumb { width: 64px; flex: none; border-radius: 8px; overflow: hidden; }
  .lrow .grow { flex: 1; display: grid; gap: 2px; }
  .pager { display: flex; gap: 8px; margin: 22px 0; }
  .pager button { width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--line); background: var(--bg); color: var(--ink); cursor: pointer; }
  .pager button.on { border-color: var(--ink); font-weight: 700; }
  .emptyl { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; display: grid; gap: 12px; justify-items: start; }
  /* Listing form */
  .crumbs { font-size: 15px; margin-bottom: 6px; }
  .crumbs .link { text-decoration: underline; }
  .ftitle { margin: 0 0 12px; font-size: 26px; }
  .ftabs { display: flex; gap: 26px; flex-wrap: wrap; border-bottom: 1px solid var(--line); margin-bottom: 18px; position: sticky; top: 0; background: var(--bg); z-index: 3; }
  .ftabs button { all: unset; cursor: pointer; padding: 12px 0; border-bottom: 2px solid transparent; }
  .ftabs button:hover, .ftabs button:focus-visible { border-bottom-color: var(--ink); }
  .fform { display: grid; gap: 16px; max-width: 900px; padding-bottom: 90px; }
  .fcard { border: 1px solid var(--line); border-radius: 14px; padding: 22px 26px; display: grid; gap: 12px; scroll-margin-top: 60px; }
  .fcard h2 { margin: 0; font-size: 21px; }
  .half { max-width: 260px; }
  .ph.main img { width: 120px; height: 120px; }
  .ph .badge { position: absolute; left: 6px; bottom: 6px; background: var(--bg); border-radius: 6px; padding: 1px 6px; font-size: 12px; font-weight: 600; }
  .drop { width: 120px; height: 120px; border: 2px dashed var(--line); border-radius: 10px; display: grid; place-items: center; text-align: center; cursor: pointer; font-weight: 600; font-size: 14px; padding: 6px; box-sizing: border-box; }
  .drop input { display: none; }
  .fbar { position: sticky; bottom: 0; display: flex; gap: 12px; align-items: center; background: var(--bg); border-top: 1px solid var(--line); padding: 14px 4px; z-index: 4; }
  .fbar .sp { flex: 1; }
  .profrow { display: flex; gap: 10px; align-items: end; flex-wrap: wrap; }
  .profrow label { flex: 1; min-width: 200px; }
  .profrow input { flex: 1; min-width: 200px; }
  .modal { position: fixed; inset: 0; background: #0006; display: grid; place-items: center; z-index: 50; padding: 20px; }
  .mbox { background: var(--bg); border-radius: 18px; padding: 26px; max-width: 860px; width: 100%; max-height: 90vh; overflow: auto; position: relative; }
  .close { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; border-radius: 50%; border: 0; background: var(--ink); color: var(--bg); cursor: pointer; font-size: 18px; }
  .pv { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  @media (max-width: 700px) { .pv { grid-template-columns: 1fr; } }
  .pvim { border-radius: 12px; overflow: hidden; }
  .pvprice { font-size: 24px; font-weight: 700; margin: 4px 0 12px; }
  .pre { white-space: pre-wrap; }
  .was { font-weight: 400; color: var(--soft); font-size: 13px; }
  .spct { color: #c2410c; font-weight: 700; font-size: 13px; }
  .bulkform .inl input[type="radio"], .bulkform .inl input[type="checkbox"] { width: auto; margin: 0; }
  .bulkform input.pct { width: 66px; min-width: 66px; }
  .bulkform input[type="date"] { width: 170px; min-width: 170px; }
</style>
