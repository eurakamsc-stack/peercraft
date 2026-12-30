<script lang="ts" module>
  export type AiResult = {
    kind: "physical" | "digital"; category: string; price: string; price_hint: string; shipping_price: string;
    stock: string; processing_days: string; ships_to: string[]; options: { name: string; values: string[] }[];
    personalization: string; title: string; description: string; tags: string[];
    /** Listing details the answers or the photos give, by field key (lib/attrs.ts); lists are joined with "|". */
    details?: { key: string; value: string }[];
  };
  /** Numbers, choices and shipping for the form: from the seller's words, their answers or their last listing. */
  export type Answers = {
    price?: string; stock?: string; shipping?: string; days?: string; countries?: string[];
    options?: { name: string; values: string[] }[];
    /** What the buyer writes or sends for a personalised item ("" = not personalised), and its extra price. */
    pers?: string; persPrice?: string;
  };
</script>

<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  // "Write it for me": the seller may write a sentence about the item, or nothing. peer-craft.com
  // asks Claude (web/src/ai.js) to fill the listing from it and the photos. Only what is still
  // missing is then asked, one short question at a time; shipping comes from the last listing.
  import { tick, untrack } from "svelte";
  import { aiFields } from "../lib/attrs";
  import { countryName, shipCountries } from "../lib/countries";
  import { DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES } from "../lib/api";
  import { guessCategory } from "../lib/subcats";
  import PersEdit from "./PersEdit.svelte";
  import { fill, lang, t } from "../lib/i18n";

  let { storeId, photos, currency = "", kind, category, sub = "", form, last = null, editing = false, answered, apply, addPhotos, toImport }: {
    storeId: string; photos: string[]; currency?: string; kind: "physical" | "digital"; category: string; sub?: string;
    /** What the form says now: a field that is filled in is not asked about. */
    form: Answers;
    /** Shipping of the seller's newest listing, used again for a new one. */
    last?: Pick<Answers, "shipping" | "days" | "countries"> | null;
    /** An existing listing: its category, numbers and shipping stay unless the seller's words change them. */
    editing?: boolean;
    answered: (a: Answers) => void; apply: (r: AiResult) => void;
    /** Photos found on the seller's own page (data URLs). */ addPhotos: (d: string[]) => Promise<void>;
    /** Opens the import of a marketplace's file. */ toImport: () => void;
  } = $props();

  const SITE = SITE_URL;
  type Q = { k: "price" | "stock" | "custom" | "where" | "ship" | "days" | "ai"; q?: string };
  let step = $state<"closed" | "write" | "ask" | "done">("closed");
  let busy = $state(false), err = $state(""), hint = $state("");
  let status: { enabled: boolean; used: number; limit: number } | null = $state(null);
  let words = $state("");
  /** What the seller's own page said, when they pasted its link. */
  let page = $state(""), reading = $state(false), blocked = $state<"" | "etsy" | "market" | "none">("");
  let list: Q[] = $state([]), at = $state(0);
  /** Typed answers by question name (AI questions: by their text). */
  let typed: Record<string, string> = $state({});
  let custom = $state<"" | "no" | "choose" | "write">("");
  let optName = $state(""), optValues = $state("");
  let pers = $state(""), persPrice = $state("");
  let countries = $state<string[]>([]), world = $state(false), place = $state("");
  let bad = $state(false);
  let usedLast = $state(false);
  let box = $state<HTMLDivElement>();
  let q = $derived(list[at]);
  let physical = $derived(kind === "physical");

  const money = (v = "") => (/^\d{1,7}([.,]\d{1,2})?$/.test(v.trim()) ? v.trim().replace(",", ".") : "");
  const whole = (v = "") => (/^\d{1,4}$/.test(v.trim()) ? String(Number(v)) : "");
  const splitValues = (v: string) => v.split(/[,/]/).map(x => x.trim()).filter(Boolean);

  function start() {
    step = "write"; err = "";
    fetch(`${SITE}/api/ai/status?store=${encodeURIComponent(storeId)}`, { cache: "no-store" }).then(r => r.json()).then(j => (status = j)).catch(() => (status = null));
  }

  // Photos are sent smaller (max 1024 px, JPEG): enough for writing, quick to send.
  async function shrink(src: string): Promise<string> {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  }

  const ERR: Record<string, string> = { off: "aiFillOff", "members only": "aiFillMembers", "shop limit": "aiFillLimit", busy: "aiFillBusy", refused: "aiFillRefused" };
  /** Everything the seller told us, one line each. */
  function notes(): string {
    const f = form;
    return [words.trim() || "The seller wrote nothing about the item yet.", page,
      ...list.filter(x => x.k === "ai" && typed[x.q!]?.trim()).map(x => `${x.q} ${typed[x.q!].trim()}`),
      ...(f.options?.filter(o => o.name && o.values.length).map(o => `The buyer chooses ${o.name}: ${o.values.join(", ")}`) ?? []),
      ...(f.pers ? [`Personalised for the buyer, who is asked: ${f.pers}`] : [])].filter(Boolean).join("\n").slice(0, 6900);
  }
  async function write(again: boolean): Promise<AiResult & { questions?: string[] } | null> {
    busy = true; err = "";
    try {
      const guess = editing || again ? { category, sub } : guessCategory(words + " " + page.slice(0, 200), physical ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES);
      const small = await Promise.all(photos.slice(0, 3).map(shrink));
      const r = await fetch(`${SITE}/api/ai/listing`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ store: storeId, facts: notes(), photos: small, lang: $lang, currency, kind, again, category: guess?.category ?? "", fields: guess ? aiFields(guess.category, guess.sub) : [] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err = $t((ERR[j.error] ?? "aiFillFailed") as any); return null; }
      if (status) status = { ...status, used: j.used ?? status.used };
      apply(j as AiResult);
      return j;
    } catch { err = $t("aiFillFailed"); return null; }
    finally { busy = false; }
  }

  /** A link in the box: the site reads that one page (web/src/link.js). False when it can't be used. */
  async function readLink(url: string): Promise<boolean> {
    if (/\/\/([a-z0-9-]+\.)*etsy\.(com|me)([/?#]|$)/i.test(url)) { blocked = "etsy"; return false; }
    reading = true;
    try {
      const r = await fetch(`${SITE}/api/link`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ store: storeId, url }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { blocked = j.error === "etsy" || j.error === "market" ? j.error : "none"; return false; }
      page = ["From the seller's own page:", `Name: ${j.title}`, j.price ? `Price: ${j.price} ${j.currency}` : "",
        ...(j.options ?? []).map((o: { name: string; values: string[] }) => `The buyer chooses ${o.name}: ${o.values.join(", ")}`), j.description].filter(Boolean).join("\n");
      if (!photos.length && j.photos?.length) { await addPhotos(j.photos); await tick(); }
      return true;
    } catch { blocked = "none"; return false; }
    finally { reading = false; }
  }
  const linkIn = (s: string) => /https?:\/\/[^\s<>"]+/i.exec(s)?.[0] ?? (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S+$/i.test(s.trim()) ? "https://" + s.trim() : "");

  async function run() {
    blocked = ""; page = ""; err = "";
    const url = linkIn(words);
    // A link inside a longer pasted text is just part of that text.
    if (url && words.trim().length < url.length + 200 && !(await readLink(url))) return;
    if (!photos.length) { err = $t("aiFillNeedPhoto"); return; }
    list = [];
    const j = await write(false);
    if (!j) return;
    hint = j.price_hint ?? "";
    // What the seller's words gave goes into the form; words win over what is there.
    const a: Answers = {};
    if (currency && j.price) a.price = j.price;
    if (j.options.length) a.options = j.options;
    if (j.personalization) a.pers = j.personalization;
    usedLast = false;
    if (physical) {
      if (j.stock) a.stock = j.stock;
      if (j.ships_to.length) a.countries = j.ships_to;
      if (currency && j.shipping_price) a.shipping = j.shipping_price;
      if (j.processing_days) a.days = j.processing_days;
      if (!editing && last) {
        usedLast = !(a.countries && a.shipping && a.days);
        a.countries ??= last.countries; a.shipping ??= last.shipping; a.days ??= last.days;
      }
    }
    const now = untrack(() => $state.snapshot(form)) as Answers;
    answered(a);
    const open: Q[] = [];
    if (!editing) {
      if (currency && !a.price && !Number(money(now.price))) open.push({ k: "price" });
      if (physical && !a.stock && !now.stock) open.push({ k: "stock" });
      if (!a.options && !a.pers && !now.pers && !now.options?.some(o => o.name && o.values.length)) open.push({ k: "custom" });
      if (physical && !last) {
        if (!a.countries) open.push({ k: "where" });
        if (currency && a.shipping === undefined) open.push({ k: "ship" });
        if (!a.days) open.push({ k: "days" });
      }
    }
    list = [...(j.questions ?? []).slice(0, 3).map(x => ({ k: "ai" as const, q: x })), ...open];
    typed = {}; custom = ""; optName = optValues = pers = persPrice = ""; countries = []; world = false;
    at = 0; bad = false;
    step = list.length ? "ask" : "done";
    focus();
  }
  async function focus() { await tick(); box?.querySelector<HTMLElement>(".card input, .card .chip")?.focus({ preventScroll: true }); }

  /** Puts the answer in the form; false when it is empty or not a number. */
  function take(x: Q): boolean {
    const v = typed[x.k] ?? "";
    if (x.k === "ai") return !!typed[x.q!]?.trim();
    if (x.k === "price") { const m = money(v); if (!Number(m)) return false; answered({ price: m }); }
    if (x.k === "stock") { if (!whole(v)) return false; answered({ stock: whole(v) }); }
    if (x.k === "ship") { if (!money(v)) return false; answered({ shipping: money(v) }); }
    if (x.k === "days") { if (!whole(v)) return false; answered({ days: whole(v) }); }
    if (x.k === "where") { if (!world && !countries.length) return false; answered({ countries: world ? [] : $state.snapshot(countries) }); }
    if (x.k === "custom") {
      if (custom === "choose") { if (!optName.trim() || !splitValues(optValues).length) return false; answered({ options: [{ name: optName.trim(), values: splitValues(optValues) }] }); }
      else if (custom === "write") { if (!pers.trim()) return false; answered({ pers: pers.trim(), persPrice: money(persPrice) }); }
      else if (custom !== "no") return false;
    }
    return true;
  }
  function next() { if (!take(q)) { bad = true; return; } forward(); }
  function skip() { if (q.k === "ai") typed[q.q!] = ""; forward(); }
  async function forward() {
    bad = false;
    if (at < list.length - 1) { at++; focus(); return; }
    // The last one: answers to the AI's own questions belong in the text, so it writes once more.
    if (list.some(x => x.k === "ai" && typed[x.q!]?.trim())) await write(true);
    step = "done";
  }
  function choose(v: typeof custom) { custom = v; bad = false; if (v === "no") forward(); else focus(); }
  function pick(k: "stock" | "ship", v: string) { answered(k === "stock" ? { stock: v } : { shipping: v }); forward(); }

  /** What the listing now has, to check at a glance; "" = still empty. */
  let summary = $derived([
    ...(currency ? [{ k: "aqSPrice", v: Number(money(form.price)) ? `${form.price} ${currency}` : "" }] : []),
    ...(physical ? [{ k: "aqSStock", v: form.stock || $t("aqToOrder") }, { k: "aqSShip", v: [currency ? (Number(form.shipping) ? `${form.shipping} ${currency}` : $t("aqFree")) : "",
      form.countries?.length ? form.countries.slice(0, 4).map(c => countryName(c)).join(", ") + (form.countries.length > 4 ? " +" + (form.countries.length - 4) : "") : $t("aqWorld"), Number(form.days || 3) ? fill($t("aqSDays"), form.days || "3") : ""].filter(Boolean).join(" · ") }] : []),
  ]);
</script>

<div class="aif" bind:this={box}>
  {#if step === "closed"}
    <button class="btn" onclick={start}>✨ {$t("aqBtn")}</button>
    <p class="muted small">{$t("aqIntro")}</p>
  {:else if step === "write"}
    <label class="big">{$t("aqTell")}<textarea bind:value={words} rows="3" maxlength="6000" disabled={busy || reading} oninput={() => (blocked = "")} placeholder={$t(physical ? "aqTellPh" : "aqTellPhD")}></textarea></label>
    <p class="muted small">{$t("aqTellHelp")}</p>
    {#if blocked === "etsy"}<div class="note" role="alert"><p>{$t("lkEtsy")}</p><button class="btn sm" onclick={toImport}>⇪ {$t("lkEtsyFile")}</button><p>{$t("lkEtsyCopy")}</p></div>
    {:else if blocked}<p class="note" role="alert">{$t(blocked === "market" ? "lkMarket" : "lkNone")}</p>{/if}
    {#if status && !status.enabled}<p class="muted small">{$t("aiFillOff")}</p>{/if}
    <div class="row">
      <button class="btn" onclick={run} disabled={busy || reading || (status !== null && !status.enabled)}>{reading ? $t("lkReading") : busy ? $t("aiFillBusyNow") : "✨ " + $t("aiFillGo")}</button>
      <button class="link" disabled={busy} onclick={() => (step = "closed")}>{$t("cancel")}</button>
      {#if status?.enabled}<span class="muted small">{fill($t("aiFillUsed"), status.used, status.limit)}</span>{/if}
    </div>
  {:else if step === "ask"}
    <p class="okl small">✓ {$t("aqWritten")}</p>
    <form class="card" class:bad onsubmit={e => { e.preventDefault(); if (!busy) next(); }}>
      <span class="muted small">{fill($t("aqOf"), at + 1, list.length)}</span>
      {#key at}
        {#if q.k === "ai"}<label class="big">{q.q}<input bind:value={typed[q.q!]} maxlength="300" /></label>
        {:else if q.k === "price"}<label class="big">{$t("aqPrice")}<span class="num"><input bind:value={typed.price} inputmode="decimal" maxlength="12" /> {currency}</span></label>
          {#if hint}<p class="muted small">{$t("aiFillPriceIdea")} {hint}</p>{/if}
        {:else if q.k === "stock"}<label class="big">{$t("aqStock")}<span class="num"><input bind:value={typed.stock} inputmode="numeric" maxlength="4" /></span></label>
          <button type="button" class="chip" onclick={() => pick("stock", "")}>{$t("aqToOrder")}</button>
        {:else if q.k === "ship"}<label class="big">{$t("aqShip")}<span class="num"><input bind:value={typed.ship} inputmode="decimal" maxlength="12" /> {currency}</span></label>
          <button type="button" class="chip" onclick={() => pick("ship", "0")}>{$t("aqFree")}</button>
        {:else if q.k === "days"}<label class="big">{$t("aqDays")}<span class="num"><input bind:value={typed.days} inputmode="numeric" maxlength="2" /></span></label>
        {:else if q.k === "where"}<b class="q">{$t("aqWhere")}</b>
          <div class="chips"><button type="button" class="chip" aria-pressed={world} onclick={() => (world = !world)}>{$t("aqWorld")}</button>
            {#if !world}{#each [...new Set(["CA", "US", ...countries])] as c}<button type="button" class="chip" aria-pressed={countries.includes(c)} onclick={() => (countries = countries.includes(c) ? countries.filter(x => x !== c) : [...countries, c])}>{countryName(c)}</button>{/each}
              <select bind:value={place} aria-label={$t("aqOther")} onchange={() => { if (place && !countries.includes(place)) countries = [...countries, place]; place = ""; }}>
                <option value="">+ {$t("aqOther")}</option>{#each shipCountries() as c}<option value={c.code}>{c.name}</option>{/each}</select>{/if}</div>
        {:else}<b class="q">{$t("aqCustom")}</b>
          <div class="chips"><button type="button" class="chip" aria-pressed={custom === "no"} onclick={() => choose("no")}>{$t("aqNo")}</button>
            <button type="button" class="chip" aria-pressed={custom === "choose"} onclick={() => choose("choose")}>{$t("aqCChoose")}</button>
            <button type="button" class="chip" aria-pressed={custom === "write"} onclick={() => choose("write")}>{$t("aqCWrite")}</button></div>
          {#if custom === "choose"}<div class="pair"><label>{$t("aqCName")}<input bind:value={optName} maxlength="40" placeholder={$t("optNamePh1")} /></label><label>{$t("aqCValues")}<input bind:value={optValues} placeholder={$t("aqValsPh")} /></label></div>
          {:else if custom === "write"}<PersEdit bind:value={pers} bind:price={persPrice} cur={currency} label={$t("aqPersAsk")} placeholder={$t("aqPersPh")} />{/if}
        {/if}
      {/key}
      {#if bad}<p class="err small" role="alert">{$t("aqBad")}</p>{/if}
      <div class="row">
        <button class="btn" disabled={busy}>{busy ? $t("aiFillBusyNow") : $t("aqNext")}</button>
        <button type="button" class="link" disabled={busy} onclick={skip}>{$t("aqSkip")}</button>
        {#if at > 0}<button type="button" class="link" disabled={busy} onclick={() => { at--; bad = false; focus(); }}>{$t("back")}</button>{/if}
      </div>
    </form>
  {:else}
    <p class="okl">✓ {$t("aqReady")}</p>
    <ul class="sum">{#each summary as x}<li><span class="muted">{$t(x.k as any)}</span> {#if x.v}{x.v}{:else}<b class="err">{$t("aqEmpty")}</b>{/if}</li>{/each}</ul>
    {#if page}<p class="muted small">{$t("lkFrom")}</p>{/if}
    {#if usedLast}<p class="muted small">{$t("aqFromLast")}</p>{/if}
    <button class="link" onclick={() => { step = "write"; err = ""; }}>{$t("aqAgain")}</button>
  {/if}
  {#if err}<p class="err small" role="alert">{err}</p>{/if}
</div>

<style>
  .aif { border: 1px solid var(--line); border-radius: 14px; padding: 18px; margin-bottom: 14px; display: grid; gap: 12px; justify-items: start; background: var(--card); }
  .big { display: grid; gap: 8px; width: 100%; font-weight: 700; font-size: 18px; } .q { font-size: 18px; }
  .big input, .big textarea { font-weight: 400; font-size: 16px; width: 100%; box-sizing: border-box; background: var(--bg); }
  .card { display: grid; gap: 14px; width: 100%; justify-items: start; }
  .num { display: flex; align-items: center; gap: 8px; font-size: 16px; } .num input { max-width: 150px; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .chips select { width: auto; }
  .chip { all: unset; cursor: pointer; padding: 9px 18px; border-radius: 999px; border: 1px solid var(--line); font-size: 15px; background: var(--bg); }
  .chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); } .chip:focus-visible { outline: 3px solid var(--blue); }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); gap: 10px; width: 100%; }
  .row { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
  .err { color: #e5484d; font-weight: 600; } .okl { color: var(--ok); font-weight: 600; }
  .note { background: var(--warnbg); border-radius: 12px; padding: 12px 16px; display: grid; gap: 10px; justify-items: start; }
  .sum { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  p { margin: 0; }
  @media (max-width: 640px) { .pair { grid-template-columns: minmax(0, 1fr); } }
</style>
