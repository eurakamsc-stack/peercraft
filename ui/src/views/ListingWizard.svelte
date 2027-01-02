<script lang="ts">
  // New listing, one small question per screen (Dec 29, Özge: "the listing form is boring").
  // It fills the same fields as the full form in MyShop.svelte and publishes with the same checks;
  // "Add more details" opens the full form with everything already typed, so nothing is lost.
  import { fill, t } from "../lib/i18n";
  import { fmtSize, MAX_FILE } from "../lib/files";
  import { MAX_FILES } from "../lib/api";
  import { lang } from "../lib/i18n";
  import { subName, subsOf } from "../lib/subcats";
  import { fieldsFor, type Attrs } from "../lib/attrs";
  import { listsFor } from "../lib/optlists";
  import AttrFields from "./AttrFields.svelte";
  import MadeHow from "./MadeHow.svelte";
  import { aiText, localText, type Facts } from "../lib/lwtext";
  import { untrack, type Snippet } from "svelte";
  /** Parts of the full form (MyShop.svelte), so nothing the full form offers is missing here. */
  type Parts = Record<"media" | "ai" | "trans" | "tags" | "opts" | "pers" | "shipMore" | "profSave" | "own" | "settings", Snippet>;

  type Ship = { shipping_hot: string; shipping_fiat: string; stock: string; ships_to: string; processing_days: string; shipping_extra_fiat: string; rates: { country: string; price: string; extra: string }[] };
  type Prof = { name: string; shipping_fiat: string; shipping_hot: string; ships_to: string; processing_days: string };
  type P = { title: string; description: string; price_fiat: string; price_hot: string; category: string; cover_image: string; images: string[]; more: string };
  let {
    p = $bindable(), ship = $bindable(), kind = $bindable(), free = $bindable(), pFiles = $bindable(), profilePick = $bindable(),
    sub = $bindable(), attrs = $bindable(), opts = $bindable(),
    currency, takesFiat, takesHot, canFree, cats, profiles, maxPhotos, busy, msg, problems,
    addFiles, applyProfile, publish, full, draft, cancel, parts, hasPers, storeId = "", persAsk = "", gotTags = () => {},
  }: {
    p: P; ship: Ship; kind: "physical" | "digital"; free: boolean; pFiles: File[]; profilePick: string;
    sub: string; attrs: Attrs; opts: { name: string; values: string }[];
    currency: string; takesFiat: boolean; takesHot: boolean; canFree: boolean; cats: readonly string[]; profiles: Prof[]; maxPhotos: number;
    busy: boolean; msg: string; problems: { text: string }[];
    addFiles: (f: File[]) => Promise<void>; applyProfile: (name: string) => void; publish: () => void; full: () => void; draft: () => void; cancel: () => void;
    parts: Parts; hasPers: boolean;
    /** For the written description: the shop (for "Write it for me"), the buyer's question, and tags Claude gave. */
    storeId?: string; persAsk?: string; gotTags?: (t: string[]) => void;
  } = $props();

  // The questions, in order. Stock and shipping only for things that are posted.
  // What comes after the category follows what was picked: the kind of item, then its own
  // details (a necklace: metal, stone, chain; a painting: technique, width, height), then the
  // choice the buyer makes (a necklace: length in cm; a print: size).
  const ALL = ["kind", "photos", "title", "cat", "sub", "details", "choice", "pers", "price", "ship", "stock", "file", "about", "notes", "ready"] as const;
  type Q = (typeof ALL)[number];
  let subs = $derived(subsOf(p.category));
  let hasDetails = $derived(fieldsFor(p.category, sub).some(([k]) => k !== "other_kind"));
  let qs = $derived(ALL.filter(q => (kind === "physical" ? q !== "file" : q !== "ship" && q !== "stock")
    && (q !== "sub" || subs.length > 0) && (q !== "details" || hasDetails)));
  let at = $state<Q>("kind");
  let n = $derived(qs.indexOf(at));
  // The top shows named stages (Photos, Item details…) instead of "Step 7 of 14".
  const STAGES: [string, Q[]][] = [["lwSgKind", ["kind"]], ["lwSgPhotos", ["photos"]], ["lwSgDetails", ["title", "cat", "sub", "details", "choice", "pers"]],
    ["lwSgPrice", ["price", "ship", "stock", "file"]], ["lwSgAbout", ["about", "notes"]], ["lwSgReady", ["ready"]]];
  let stage = $derived(STAGES.findIndex(([, q]) => q.includes(at)));
  const jump = (i: number) => { const q = STAGES[i][1].find(x => qs.includes(x)); if (q && i < stage) { at = q; err = ""; window.scrollTo({ top: 0 }); } };
  const go = (d: number) => { at = qs[Math.max(0, Math.min(qs.length - 1, n + d))]; err = ""; window.scrollTo({ top: 0 }); };
  let err = $state(""), fileErr = $state("");
  let persYes = $state(hasPers);
  // A note like "Write a name first" goes away as soon as the seller changes something.
  $effect(() => { void [p.title, priceVal, shipWay, stockWay, ship.stock, ship.shipping_fiat, pFiles.length, free]; err = ""; });

  // Prices: a comma, a currency sign or "TL" are what people type; the form wants 12.50.
  const clean = (v: string) => v.replace(/[^\d.,]/g, "").replace(/,(?=\d{1,2}$)/, ".").replace(/,/g, "");
  const priceOk = (v: string) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0;
  const hotOk = (v: string) => /^\d+(\.\d+)?$/.test(v) && Number(v) > 0;
  let priceVal = $state(takesFiat ? p.price_fiat : p.price_hot);
  function setPrice(v: string) {
    priceVal = v;
    const c = clean(v);
    if (takesFiat) p.price_fiat = c; else p.price_hot = c;
  }

  // Shipping: a saved profile, free, or the seller's own price.
  let shipWay = $state<string>(profilePick ? `p:${profilePick}` : "");
  function pickShip(w: string) {
    const was = shipWay;
    shipWay = w;
    if (w.startsWith("p:")) { profilePick = w.slice(2); applyProfile(profilePick); }
    else { profilePick = ""; if (w === "free") { ship.shipping_fiat = "0"; ship.shipping_hot = "0"; } else if (was !== "own") ship.shipping_fiat = ""; }
  }
  const feeText = (pr: Prof) => (Number(pr.shipping_fiat || 0) ? `${pr.shipping_fiat} ${currency}` : $t("lwFreeShip"));

  // The buyer's choice: one ready list (lengths, sizes…) where the seller unticks what they don't make.
  // Lists for the kind of item come first (a necklace: chain lengths before ring sizes).
  let allLists = $derived(listsFor(p.category).filter(l => l.cats.includes(p.category) && !(kind === "digital" && (l.k === "frame" || l.k === "giftwrap")))
    .map((l, i) => ({ l, r: l.k === "giftwrap" ? 3 : l.subs?.includes(sub) ? 0 : l.subs ? 2 : 1, i })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.l));
  let moreLists = $state(false);
  let lists = $derived(moreLists ? allLists : allLists.slice(0, 6));
  let listK = $state("");
  let listOn = $state<string[]>([]);
  let ownChoice = $state(false);
  // Values the seller adds to a ready list (Dec 29, Özge: "satıcının kendisinin elle girebilmesi de gerekiyor").
  let extraVals = $state<string[]>([]), ownVal = $state("");
  // Size lists (print, paper, cushion…): width and height boxes and a unit, as many sizes as wanted (Canva sizes vary).
  const SIZE_LISTS = ["printCm", "printIn", "paper", "docSize", "cushion", "rug", "bed"];
  let isSize = $derived(SIZE_LISTS.includes(listK));
  let sw = $state(""), sh = $state(""), su = $state("cm");
  function addSize() {
    const n = (v: string) => v.trim().replace(",", ".");
    if (!(Number(n(sw)) > 0 && Number(n(sh)) > 0)) return;
    ownVal = `${n(sw)} x ${n(sh)} ${su}`; sw = sh = "";
    addOwnVal();
  }
  const listVals = (k: string) => [...(lists.find(l => l.k === k)?.values($lang) ?? []), ...extraVals];
  function pickList(k: string) { listK = k; ownChoice = false; listOn = []; extraVals = []; ownVal = ""; writeChoice(); }
  function addOwnVal() {
    const all = listVals(listK).map(x => x.toLocaleLowerCase());
    const add = ownVal.split(",").map(x => x.trim().slice(0, 40)).filter(Boolean);
    for (const v of add) {
      const at = all.indexOf(v.toLocaleLowerCase());
      if (at < 0) { extraVals = [...extraVals, v]; all.push(v.toLocaleLowerCase()); if (!listOn.includes(v)) listOn = [...listOn, v]; }
      else { const x = listVals(listK)[at]; if (!listOn.includes(x)) listOn = listVals(listK).filter(y => listOn.includes(y) || y === x); }
    }
    ownVal = ""; writeChoice();
  }
  function flipVal(v: string) { listOn = listOn.includes(v) ? listOn.filter(x => x !== v) : listVals(listK).filter(x => listOn.includes(x) || x === v); writeChoice(); }
  function writeChoice() {
    const l = lists.find(x => x.k === listK);
    opts[0] = l && listOn.length ? { name: l.name[$lang] ?? l.name.en, values: listOn.join(", ") } : { name: "", values: "" };
  }
  function noChoice() { listK = ""; listOn = []; ownChoice = false; opts[0] = { name: "", values: "" }; go(1); }
  let stockWay = $state(ship.stock === "" ? "" : ["1", "2", "5", "10"].includes(ship.stock) ? ship.stock : "own");

  let photos = $derived([p.cover_image, ...p.images].filter(Boolean));
  async function onPhotos(e: Event) {
    const el = e.target as HTMLInputElement;
    await addFiles([...(el.files ?? [])]);
    el.value = "";
  }
  function dropPhoto(i: number) {
    const all = photos.filter((_, j) => j !== i);
    p.cover_image = all[0] ?? ""; p.images = all.slice(1);
  }
  function onFile(e: Event) {
    const el = e.target as HTMLInputElement;
    const list = [...(el.files ?? [])];
    // Every file left out gets a reason the seller can see (Dec 29: a file "did not go in" on another computer).
    const big = list.filter(f => f.size > MAX_FILE), empty = list.filter(f => f.size === 0);
    const ok = list.filter(f => f.size > 0 && f.size <= MAX_FILE);
    const all = [...pFiles, ...ok];
    fileErr = [big.length ? `${big.map(f => f.name).join(", ")}: ${$t("fileTooBig")}` : "",
      empty.length ? `${empty.map(f => f.name).join(", ")}: ${$t("lwFileEmpty")}` : "",
      all.length > MAX_FILES ? fill($t("fileMax"), MAX_FILES) : ""].filter(Boolean).join(" ");
    pFiles = all.slice(0, MAX_FILES);
    el.value = "";
  }

  /** Why "Next" can't go on yet; empty when it can. */
  function block(q: Q): string {
    if (q === "title" && !p.title.trim()) return $t("lwNeedTitle");
    if (q === "price" && !(kind === "digital" && free)) {
      const v = takesFiat ? p.price_fiat : p.price_hot;
      if (!(takesFiat ? priceOk(v) : hotOk(v))) return $t("lwNeedPrice");
    }
    if (q === "ship") {
      if (!shipWay) return $t("lwNeedShip");
      // An empty price must not quietly become free shipping (Dec 29 real-app check).
      if (shipWay === "own" && !ship.shipping_fiat.trim()) return $t("lwNeedShipFee");
      if (shipWay === "own" && !/^\d+(\.\d{1,2})?$/.test(clean(ship.shipping_fiat))) return $t("lfShipBad");
    }
    if (q === "stock" && stockWay === "own" && !/^\d+$/.test(ship.stock.trim())) return $t("lfStock");
    if (q === "file" && !pFiles.length) return $t("lwNeedFile");
    if (q === "choice" && ownChoice && !(opts[0].name.trim() && opts[0].values.trim())) return $t("lwNeedChoice");
    return "";
  }
  function next() {
    if (at === "ship" && shipWay === "own" && ship.shipping_fiat.trim()) ship.shipping_fiat = clean(ship.shipping_fiat);
    const b = block(at);
    if (b) { err = b; return; }
    go(1);
  }
  // The description writes itself from the answers so far (Dec 29, Özge: asking again here is silly):
  // a plain text, made on this computer, comes at once. Claude's text from the same answers and the
  // first photos is asked for only when the seller presses the button (`ai`), because that sends
  // them to peer-craft.com; it is put in only while this step is still open and the seller has not
  // changed the text, so nothing they have not seen is ever published.
  // Changed answers rewrite the plain text, a text of the seller's own stays.
  let autoText = $state(""), lastFacts = "", writing = $state(false), byAi = $state(false);
  function facts(): Facts {
    const s = subs.find(x => x.k === sub);
    return { lang: $lang, kind, title: p.title, category: p.category, sub,
      kindName: sub === "other" ? String(attrs.other_kind ?? "").trim() : s ? subName(s, $lang) : "",
      attrs: $state.snapshot(attrs) as Attrs, opts: $state.snapshot(opts), pers: persYes ? persAsk : "", days: ship.processing_days };
  }
  async function writeAbout(force = false, ai = false) {
    const f = facts(), key = JSON.stringify(f);
    const mine = p.description.trim() && p.description !== autoText;
    if (mine && !force) return;
    if (key === lastFacts && !force) return;
    lastFacts = key; byAi = false;
    p.description = autoText = localText(f);
    if (!ai) return;
    writing = true;
    const r = await aiText(storeId, f, photos, currency);
    writing = false;
    // Only if the seller is still here and has not started typing meanwhile.
    if (r && at === "about" && p.description === autoText && lastFacts === key) {
      p.description = autoText = r.text.slice(0, 5000); byAi = true;
      if (r.tags.length) gotTags(r.tags);
    }
  }
  $effect(() => { if (at === "about") untrack(() => writeAbout()); });

  let shown = $derived(takesFiat ? (free && kind === "digital" ? $t("freePrice") : p.price_fiat ? `${p.price_fiat} ${currency}` : "") : p.price_hot ? `${p.price_hot} HOT` : "");
  let shipLine = $derived(kind === "digital" ? $t("lwDigitalLine")
    : `${Number(ship.shipping_fiat || 0) ? fill($t("lwShipLine"), `${ship.shipping_fiat} ${currency}`) : $t("lwFreeShip")} · ${fill($t("lwDays"), ship.processing_days || "0")}`);
</script>

<section class="lw">
  <header class="top">
    <button class="link" onclick={cancel}>← {$t("listings")}</button>
    <span class="cnt"></span>
    <button class="link" onclick={full}>{$t("lwFull")}</button>
  </header>
  <ol class="stages">
    {#each STAGES as [k], i}
      <li class:done={i < stage} class:now={i === stage}>
        <button type="button" disabled={i >= stage} onclick={() => jump(i)} aria-current={i === stage ? "step" : undefined}>
          <span class="dot">{#if i < stage}✓{:else}{i + 1}{/if}</span><span class="nm">{k === "lwSgPrice" && kind === "digital" ? $t("lwSgPriceDig") : $t(k as any)}</span>
        </button>
      </li>
    {/each}
  </ol>

  <div class="body" class:solo={at === "ready"}>
  <div class="card" data-step={at}>
    {#if at === "kind"}
      <h1>{$t("lwKindH")}</h1>
      <p class="lead">{$t("lwKindP")}</p>
      <div class="big2">
        <button class="pick kindc" class:on={kind === "physical"} onclick={() => { kind = "physical"; go(1); }}>
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z M3 7.5l9 4.5 9-4.5 M12 12v9" /></svg>
          <b>{$t("lwKindPhys")}</b><span>{$t("lwKindPhysP")}</span><i class="go">→</i></button>
        <button class="pick kindc" class:on={kind === "digital"} onclick={() => { kind = "digital"; go(1); }}>
          <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z M14 3v5h5 M12 11v6 M9.5 14.5 12 17l2.5-2.5" /></svg>
          <b>{$t("lwKindDig")}</b><span>{$t("lwKindDigP")}</span><i class="go">→</i></button>
      </div>

    {:else if at === "photos"}
      <h1>{$t("lwPhotosH")}</h1>
      <p class="lead">{$t("lwPhotosP")}</p>
      <div class="ph">
        {#each photos as src, i (src)}
          <div class="th" class:first={i === 0}><img {src} alt="" />{#if i === 0}<span class="badge">{$t("coverBadge")}</span>{/if}
            <button class="x" aria-label={$t("delete")} onclick={() => dropPhoto(i)}>×</button></div>
        {/each}
        {#if photos.length < maxPhotos}
          <label class="drop" class:alone={!photos.length}><span>＋</span><small>{photos.length ? $t("lwMorePhotos") : $t("addPhotos")}</small>
            <input type="file" accept="image/*" multiple onchange={onPhotos} /></label>
        {/if}
      </div>
      <details class="more"><summary>{$t("lwMoreMedia")}</summary><div class="part">{@render parts.media()}</div></details>

    {:else if at === "title"}
      <h1>{$t("lwTitleH")}</h1>
      <p class="lead">{$t("lwTitleP")}</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="huge" bind:value={p.title} maxlength="140" placeholder={$t("lwTitlePh")} autofocus aria-label={$t("title")}
        onkeydown={e => e.key === "Enter" && next()} />

    {:else if at === "cat"}
      <h1>{$t("lwCatH")}</h1>
      <p class="lead">{$t("lwCatP")}</p>
      <div class="chips">
        {#each cats as c}<button class="chip" class:on={p.category === c} onclick={() => { if (p.category !== c) { sub = ""; listK = ""; } p.category = c; go(1); }}>{$t(c as any)}</button>{/each}
      </div>

    {:else if at === "sub"}
      <h1>{fill($t("lwSubH"), $t(p.category as any).toLocaleLowerCase($lang))}</h1>
      <p class="lead">{$t("lwSubP")}</p>
      <div class="chips">
        {#each subs as x}<button class="chip" class:on={sub === x.k} onclick={() => { sub = x.k; go(1); }}>{subName(x, $lang)}</button>{/each}
        <button class="chip" class:on={sub === "other"} onclick={() => (sub = "other")}>{$t("lwOther")}</button>
      </div>
      {#if sub === "other"}
        <!-- svelte-ignore a11y_autofocus -->
        <label class="days">{$t("subOtherWhat")}<input class="mid" value={(attrs.other_kind as string) ?? ""} oninput={e => (attrs.other_kind = e.currentTarget.value)} maxlength="80" placeholder={$t("subOtherPh")} autofocus /></label>
      {/if}

    {:else if at === "details"}
      <h1>{$t("lwDetH")} <span class="opt">{$t("lwOptional")}</span></h1>
      <p class="lead">{$t("lwDetP")}</p>
      <div class="det"><AttrFields category={p.category} {sub} bind:attrs first={5} bare /></div>
      <MadeHow bind:more={p.more} />

    {:else if at === "choice"}
      <h1>{$t("lwChH")}</h1>
      <p class="lead">{$t("lwChP")}</p>
      <div class="chips">
        {#each lists as l (l.k)}<button class="chip" class:on={listK === l.k && !ownChoice} onclick={() => pickList(l.k)}>{$t(("ol_" + l.k) as any)}</button>{/each}
        {#if allLists.length > lists.length}<button class="chip" onclick={() => (moreLists = true)}>{$t("nMore")}…</button>{/if}
        <button class="chip" class:on={ownChoice} onclick={() => { ownChoice = true; listK = ""; }}>{$t("lwChOwn")}</button>
        <button class="chip" onclick={noChoice}>{$t("lwChNo")}</button>
      </div>
      {#if listK && !ownChoice}
        <p class="lead small">{$t("lwChPick")}</p>
        <div class="chips vals">
          {#each listVals(listK) as v (v)}<button class="chip sm" class:on={listOn.includes(v)} onclick={() => flipVal(v)}>{v}</button>{/each}
        </div>
        {#if isSize}
          <form class="addv" onsubmit={e => { e.preventDefault(); addSize(); }}>
            <span class="lbl">{$t("lwChAddSize")}</span>
            <div class="wh">
              <input class="mid" bind:value={sw} inputmode="decimal" maxlength="7" placeholder={$t("lwW")} aria-label={$t("lwW")} />
              <span>x</span>
              <input class="mid" bind:value={sh} inputmode="decimal" maxlength="7" placeholder={$t("lwH")} aria-label={$t("lwH")} />
              <select bind:value={su} aria-label={$t("lwUnit")}><option value="cm">cm</option><option value="in">in</option><option value="px">px</option><option value="mm">mm</option></select>
              <button class="ghost" disabled={!(Number(sw.replace(",", ".")) > 0 && Number(sh.replace(",", ".")) > 0)}>+ {$t("lwChAddSizeBtn")}</button>
            </div>
          </form>
        {:else}
          <form class="addv" onsubmit={e => { e.preventDefault(); addOwnVal(); }}>
            <label>{$t("lwChAdd")}<input class="mid" bind:value={ownVal} maxlength="120" placeholder={$t("lwChAddPh2")} /></label>
            <button class="ghost" disabled={!ownVal.trim()}>+ {$t("lwChAddBtn")}</button>
          </form>
        {/if}
      {/if}
      {#if ownChoice}
        <div class="two">
          <label>{$t("lwChName")}<input class="mid" bind:value={opts[0].name} maxlength="40" placeholder={$t("lwChNamePh")} /></label>
          <label>{$t("lwChVals")}<input class="mid" bind:value={opts[0].values} placeholder={$t("lwChValsPh")} /></label>
        </div>
      {/if}

      <details class="more"><summary>{$t("lwMoreOpts")}</summary><div class="part">{@render parts.opts()}</div></details>

    {:else if at === "pers"}
      <h1>{$t("lwPersH")} <span class="opt">{$t("lwOptional")}</span></h1>
      <p class="lead">{$t("lwPersP")}</p>
      <div class="chips">
        <button class="chip" class:on={!persYes} onclick={() => { persYes = false; go(1); }}>{$t("lwPersNo")}</button>
        <button class="chip" class:on={persYes} onclick={() => (persYes = true)}>{$t("lwPersYes")}</button>
      </div>
      {#if persYes}<div class="part">{@render parts.pers()}</div>{/if}

    {:else if at === "price"}
      <h1>{$t("lwPriceH")}</h1>
      {#if kind === "digital" && canFree}
        <div class="chips">
          <button class="chip" class:on={!free} onclick={() => (free = false)}>{$t("lwPaid")}</button>
          <button class="chip" class:on={free} onclick={() => (free = true)}>{$t("freePrice")}</button>
        </div>
      {/if}
      {#if !(kind === "digital" && free)}
        <div class="money">
          <!-- svelte-ignore a11y_autofocus -->
          <input class="huge" value={priceVal} oninput={e => setPrice(e.currentTarget.value)} inputmode="decimal" placeholder="25" autofocus aria-label={$t("price")}
            onkeydown={e => e.key === "Enter" && next()} />
          <span>{takesFiat ? currency : "HOT"}</span>
        </div>
        <p class="lead small">{$t("lwPriceP")}</p>
        {#if takesFiat && takesHot}
          <label class="days">{$t("priceHotOpt")}<input class="mid" bind:value={p.price_hot} inputmode="decimal" placeholder="1200" /></label>
        {/if}
      {/if}

    {:else if at === "ship"}
      <h1>{$t("lwShipH")}</h1>
      <p class="lead">{$t("lwShipP")}</p>
      <div class="ways">
        {#each profiles as pr}
          <button class="pick" class:on={shipWay === `p:${pr.name}`} onclick={() => pickShip(`p:${pr.name}`)}><b>{pr.name}</b><span>{feeText(pr)} · {fill($t("lwDays"), pr.processing_days || "0")}</span></button>
        {/each}
        <button class="pick" class:on={shipWay === "free"} onclick={() => pickShip("free")}><b>{$t("lwFreeShip")}</b><span>{$t("lwFreeShipP")}</span></button>
        <button class="pick" class:on={shipWay === "own"} onclick={() => pickShip("own")}><b>{$t("lwOwnShip")}</b><span>{$t("lwOwnShipP")}</span></button>
      </div>
      {#if shipWay === "own"}
        <div class="two">
          <label>{fill($t("lwShipFee"), currency)}<input class="mid" class:bad={!!err && block("ship") !== ""} bind:value={ship.shipping_fiat} inputmode="decimal" placeholder="120" /></label>
          <label>{$t("processing")}<input class="mid" bind:value={ship.processing_days} inputmode="numeric" placeholder="3" /></label>
        </div>
      {/if}
      {#if shipWay && shipWay !== "own"}
        <label class="days">{$t("processing")}<input class="mid" bind:value={ship.processing_days} inputmode="numeric" placeholder="3" /></label>
      {/if}
      {#if shipWay === "own" && takesHot && takesFiat}
        <label class="days">{$t("shipping")}<input class="mid" bind:value={ship.shipping_hot} inputmode="decimal" placeholder="0" /></label>
      {/if}
      {#if shipWay}
        <details class="more"><summary>{$t("lwMoreShip")}</summary><div class="part">{@render parts.shipMore()}{@render parts.profSave()}</div></details>
      {/if}

    {:else if at === "stock"}
      <h1>{$t("lwStockH")}</h1>
      <p class="lead">{$t("lwStockP")}</p>
      <div class="chips">
        {#each ["1", "2", "5", "10"] as v}<button class="chip" class:on={stockWay === v} onclick={() => { stockWay = v; ship.stock = v; go(1); }}>{v}</button>{/each}
        <button class="chip" class:on={stockWay === ""} onclick={() => { stockWay = ""; ship.stock = ""; go(1); }}>{$t("lwMadeToOrder")}</button>
        <button class="chip" class:on={stockWay === "own"} onclick={() => { stockWay = "own"; ship.stock = ""; }}>{$t("lwOther")}</button>
      </div>
      {#if stockWay === "own"}
        <!-- svelte-ignore a11y_autofocus -->
        <input class="mid one" bind:value={ship.stock} inputmode="numeric" placeholder="20" autofocus aria-label={$t("stock")} onkeydown={e => e.key === "Enter" && next()} />
      {/if}

    {:else if at === "file"}
      <h1>{$t("lwFileH")}</h1>
      <p class="lead">{fill($t("lwFileP"), MAX_FILES)}</p>
      <ul class="files">
        {#each pFiles as f, i}<li><b>{f.name}</b> <span class="muted">{fmtSize(f.size)}</span> <button class="link danger" onclick={() => (pFiles = pFiles.filter((_, j) => j !== i))}>{$t("remove")}</button></li>{/each}
      </ul>
      {#if pFiles.length < MAX_FILES}
        <label class="drop alone"><span>＋</span><small>{$t("lwPickFile")}</small><input type="file" multiple onchange={onFile} /></label>
      {/if}
      {#if fileErr}<p class="err" role="alert">{fileErr}</p>{/if}

    {:else if at === "about"}
      <h1>{$t("lwAboutH")}</h1>
      <p class="lead">{$t(writing ? "lwAboutBusy" : p.description === autoText && autoText ? (byAi ? "lwAboutAi" : "lwAboutMine") : "lwAboutP")}</p>
      <textarea class="huge" bind:value={p.description} rows="10" maxlength="5000" placeholder={$t("lwAboutPh")} aria-label={$t("description")}></textarea>
      <div class="row2">
        <button class="ghost" disabled={writing || !photos.length} onclick={() => writeAbout(true, true)}>✨ {$t(byAi ? "lwAboutAgain" : "lwAboutWithAi")}</button>
        {#if p.description}<button class="link" disabled={writing} onclick={() => { p.description = ""; autoText = ""; }}>{$t("lwAboutClear")}</button>{/if}
      </div>
      <p class="muted small">{$t("lwAboutSends")}</p>
      <details class="more"><summary>{$t("lwMoreAbout")}</summary><div class="part">{@render parts.tags()}{@render parts.trans()}</div></details>

    {:else if at === "notes"}
      <h1>{$t("lwNotesH")} <span class="opt">{$t("lwOptional")}</span></h1>
      <p class="lead">{$t("lwNotesP")}</p>
      <div class="part">{@render parts.own()}</div>
      <h2 class="sub2">{$t("tabSettings")}</h2>
      <div class="part">{@render parts.settings()}</div>

    {:else}
      <h1>{$t("lwReadyH")}</h1>
      <p class="lead">{$t("lwReadyP")}</p>
      <div class="ready">
        <div class="pv">
          {#if p.cover_image}<img src={p.cover_image} alt="" />{:else}<div class="noimg">{$t("lwNoPhoto")}</div>{/if}
          <div class="pvt"><b>{p.title}</b><span class="pr">{shown}</span><span class="muted">{shipLine}</span>
            {#if opts[0].name.trim() && opts[0].values.trim()}<span class="ch"><b>{opts[0].name}:</b> {opts[0].values}</span>{/if}</div>
        </div>
        <div class="later">
          <b>{$t("lwLaterH")}</b>
          <p class="muted">{$t("lwLaterP")}</p>
          <button class="ghost" onclick={full}>{$t("lwAddMore")}</button>
        </div>
      </div>
      {#if problems.length}<p class="err">{$t("lfMissing")} {problems.map(x => x.text).join(" · ")}</p>{/if}
    {/if}

    {#if err}<p class="err">{err}</p>{/if}
    {#if msg}<p class="err">{msg}</p>{/if}

    {#if at !== "kind"}<footer class="act">
      {#if n > 0}<button class="ghost" onclick={() => go(-1)}>← {$t("back")}</button>{/if}
      <span class="sp"></span>
      {#if at === "about" || at === "notes" || at === "pers" || at === "details" || at === "choice"}<button class="link" onclick={() => go(1)}>{$t("lwSkip")}</button>{/if}
      {#if at === "ready"}
        <button class="ghost" onclick={draft}>{$t("saveDraft")}</button>
        <button class="btn big" onclick={publish} disabled={busy}>{busy ? $t("saving") : $t("publishBtn")}</button>
      {:else}
        <button class="btn big" onclick={next}>{$t("lwNext")} →</button>
      {/if}
    </footer>{/if}
  </div>
  {#if at !== "ready"}
    <!-- Wide screens: what buyers will see and a tip, so the sides are not empty (Özge, Dec 30). -->
    <aside class="side">
      <p class="sh">{$t("lwSideH")}</p>
      <div class="pv">
        {#if p.cover_image}<img src={p.cover_image} alt="" />{:else}<div class="noimg">{$t("lwNoPhoto")}</div>{/if}
        <div class="pvt"><b class:muted={!p.title.trim()}>{p.title.trim() || $t("lwSideTitle")}</b>{#if shown}<span class="pr">{shown}</span>{/if}<span class="muted">{shipLine}</span></div>
      </div>
      <div class="tip"><b>{$t("lwSideTip")}</b><p>{$t((["lwTip0", "lwTip1", "lwTip2", "lwTip3", "lwTip4"] as const)[Math.min(stage, 4)])}</p></div>
    </aside>
  {/if}
  </div>
</section>

<style>
  /* Calm, product-like sizes (Dec 29, Özge: the big text looked unprofessional). */
  .lw { max-width: 1280px; margin: 8px auto 48px; font-size: 15px; }
  .body { display: grid; gap: 24px; align-items: start; }
  @media (min-width: 1100px) { .body:not(.solo) { grid-template-columns: minmax(0, 1fr) 320px; } }
  @media (max-width: 1099px) { .side { display: none; } }
  .side { position: sticky; top: 16px; display: grid; gap: 14px; }
  .side .sh { margin: 0; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); }
  .side .pv img, .side .noimg { height: 220px; }
  .tip { background: var(--card); border-radius: 12px; padding: 14px 16px; font-size: 14px; } .tip p { margin: 4px 0 0; color: var(--soft); line-height: 1.5; }
  .card[data-step="kind"] { min-height: 0; }
  .top { display: flex; align-items: center; gap: 20px; } .top .link { font-size: 14px; }
  .cnt { flex: 1; text-align: center; color: var(--soft); font-weight: 500; font-size: 13px; letter-spacing: .02em; }
  .stages { list-style: none; display: flex; margin: 16px 0 24px; padding: 0; gap: 0; }
  .stages li { flex: 1; position: relative; display: flex; justify-content: center; }
  .stages li::before { content: ""; position: absolute; top: 13px; left: -50%; right: 50%; height: 2px; background: var(--line); z-index: 0; }
  .stages li:first-child::before { display: none; }
  .stages li.done::before, .stages li.now::before { background: var(--brand); }
  .stages button { position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 0; padding: 0; cursor: pointer; color: var(--soft); font: inherit; }
  .stages button:disabled { cursor: default; }
  .stages .dot { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font-size: 13px; font-weight: 600; background: var(--bg); border: 2px solid var(--line); }
  .stages .nm { font-size: 12.5px; font-weight: 500; white-space: nowrap; }
  .stages .done .dot { background: var(--brand); border-color: var(--brand); color: #fff; }
  .stages .done button:hover .nm { color: var(--ink); text-decoration: underline; }
  .stages .now .dot { border-color: var(--brand); color: var(--brand); }
  .stages .now .nm { color: var(--ink); font-weight: 600; }
  @media (max-width: 620px) { .stages .nm { display: none; } .stages .now .nm { display: block; position: absolute; top: 34px; } .stages { margin-bottom: 36px; } }
  .bar { height: 4px; border-radius: 4px; background: var(--card); margin: 12px 0 20px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand); border-radius: 4px; transition: width .3s ease; }
  .card { border: 1px solid var(--line); border-radius: 14px; padding: 32px 40px; display: grid; gap: 18px; min-height: 420px; align-content: start; box-shadow: 0 1px 2px rgba(0,0,0,.04); }
  h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: -.01em; line-height: 1.25; }
  .lead { margin: -8px 0 0; color: var(--soft); font-size: 15px; line-height: 1.5; } .lead.small { font-size: 14px; }
  .opt { font-size: 12px; font-weight: 600; padding: 2px 9px; border-radius: 99px; background: var(--card); color: var(--soft); vertical-align: middle; letter-spacing: 0; }
  .big2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .pick { all: unset; box-sizing: border-box; cursor: pointer; display: grid; gap: 4px; padding: 18px 20px; border: 1px solid var(--line); border-radius: 12px; }
  .pick:hover { border-color: var(--soft); } .pick:focus-visible { outline: 2px solid var(--blue); }
  .pick.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  .pick b { font-size: 16px; } .pick span { color: var(--soft); font-size: 14px; line-height: 1.45; }
  .big2 .pick { padding: 24px 22px; }
  .kindc { position: relative; gap: 6px; padding: 26px 24px 24px !important; transition: border-color .15s, box-shadow .15s, transform .15s; }
  .kindc:hover { box-shadow: 0 6px 18px rgba(0,0,0,.07); transform: translateY(-1px); }
  .kindc .ic { width: 34px; height: 34px; padding: 9px; border-radius: 10px; background: var(--card); fill: none; stroke: var(--ink); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; margin-bottom: 8px; }
  .kindc b { font-size: 17px; } .kindc .go { position: absolute; right: 20px; top: 26px; font-style: normal; color: var(--soft); font-size: 18px; }
  .kindc:hover .go { color: var(--ink); }
  .ways { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  .chip { border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 999px; padding: 8px 16px; font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; }
  .chip:hover { border-color: var(--soft); } .chip.on { border-color: var(--ink); box-shadow: inset 0 0 0 1px var(--ink); }
  input.huge, textarea.huge { font-size: 16px; padding: 12px 14px; border-radius: 10px; border-width: 1px; }
  textarea.huge { font-size: 15px; line-height: 1.55; resize: vertical; }
  input.mid { font-size: 15px; padding: 10px 12px; border-radius: 10px; }
  input.one { max-width: 200px; }
  .money { display: flex; align-items: center; gap: 10px; max-width: 360px; } .money span { font-size: 16px; font-weight: 600; color: var(--soft); }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; max-width: 600px; } .two label, .days { font-size: 14px; } .days { max-width: 300px; }
  .ph { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 10px; }
  .th { position: relative; aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: var(--card); }
  .th.first { grid-column: span 2; grid-row: span 2; }
  .th img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .badge { position: absolute; left: 8px; top: 8px; background: var(--ink); color: var(--bg); font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 99px; }
  .x { position: absolute; right: 6px; top: 6px; width: 26px; height: 26px; border-radius: 50%; border: 0; background: rgba(0,0,0,.55); color: #fff; font-size: 15px; cursor: pointer; }
  .drop { position: relative; display: grid; place-items: center; align-content: center; gap: 4px; aspect-ratio: 1; border: 1.5px dashed var(--line); border-radius: 10px; background: var(--card); cursor: pointer; color: var(--soft); }
  .drop.alone { aspect-ratio: auto; height: 200px; grid-column: 1 / -1; }
  .drop:hover { border-color: var(--soft); } .drop span { font-size: 26px; line-height: 1; } .drop small { font-size: 14px; font-weight: 500; }
  .drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .det :global(.grid) { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 16px 22px; margin-top: 0; }
  .det :global(.al) { font-size: 14px; } .det :global(.chip) { font-size: 13px; padding: 6px 12px; }
  .det :global(input), .det :global(select) { font-size: 15px; padding: 9px 12px; } .det :global(.more) { font-size: 14px; }
  input.bad { border-color: var(--bad, #c62828) !important; box-shadow: 0 0 0 2px #fde3e1; }
  .more { margin-top: 18px; border-top: 1px solid var(--line); padding-top: 14px; } .more summary { cursor: pointer; font-size: 14px; font-weight: 600; color: var(--accent, #2a4bd7); }
  .row2 { display: flex; gap: 16px; align-items: center; flex-wrap: wrap; margin-top: 4px; } .row2 .ghost { font-size: 14px; }
  .part { margin-top: 10px; font-size: 14px; } .sub2 { font-size: 18px; margin: 22px 0 4px; }
  .chip.sm { font-size: 14px; padding: 7px 14px; } .chip.sm.on { background: var(--ink); color: var(--bg); } .chip.sm.on::before { content: "✓ "; } .vals { margin-top: -4px; }
  .addv { display: flex; gap: 10px; align-items: end; flex-wrap: wrap; } .addv label { display: grid; gap: 6px; font-size: 14px; flex: 1; max-width: 420px; } .addv .ghost { min-height: 40px; padding: 0 16px; font-size: 14px; }
  .addv .lbl { width: 100%; font-size: 14px; } .wh { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .wh input { width: 96px; } .wh select { width: auto; font-size: 15px; padding: 9px 10px; border-radius: 10px; }
  .ch { font-size: 14px; } .ch b { font-size: 14px; letter-spacing: 0; }
  .files { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; font-size: 15px; }
  .ready { display: grid; grid-template-columns: 1.2fr 1fr; gap: 22px; align-items: start; }
  .pv { border: 1px solid var(--line); border-radius: 12px; overflow: hidden; box-shadow: 0 4px 16px rgba(0,0,0,.05); }
  .pv img, .noimg { width: 100%; height: 260px; object-fit: cover; display: block; }
  .noimg { display: grid; place-items: center; background: var(--card); color: var(--soft); }
  .pvt { display: grid; gap: 3px; padding: 14px 16px 16px; } .pvt b { font-size: 16px; } .pr { font-size: 17px; font-weight: 700; }
  .later { display: grid; gap: 8px; justify-items: start; padding: 20px; border-radius: 12px; background: var(--card); }
  .later b { font-size: 16px; } .later p { margin: 0; font-size: 14px; line-height: 1.5; }
  .act { display: flex; align-items: center; gap: 12px; margin-top: 6px; padding-top: 18px; border-top: 1px solid var(--line); }
  .act .sp { flex: 1; } .act .ghost { min-height: 40px; padding: 0 18px; font-size: 14px; } .act .link { font-size: 14px; }
  .big { min-height: 42px; font-size: 15px; padding: 0 26px; }
  .err { margin: 0; color: var(--bad); font-weight: 600; font-size: 14px; }
  @media (max-width: 800px) { .card { padding: 22px 18px; } .big2, .ready, .two { grid-template-columns: 1fr; } .th.first { grid-column: span 1; grid-row: span 1; } }
</style>
