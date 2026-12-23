<script lang="ts" module>
  export type AiResult = {
    kind: "physical" | "digital"; category: string; price: string; price_hint: string; shipping_price: string;
    stock: string; processing_days: string; ships_to: string[]; options: { name: string; values: string[] }[];
    personalization: string; title: string; description: string; tags: string[];
    /** Listing details the answers or the photos give, by field key (lib/attrs.ts); lists are joined with "|". */
    details?: { key: string; value: string }[];
  };
  /** What the seller answered themselves: goes into the form as typed, whatever the AI says. */
  export type Answers = {
    price?: string; stock?: string; shipping?: string; days?: string; countries?: string[];
    options?: { name: string; values: string[] }[];
    /** What the buyer writes or sends for a personalised item ("" = not personalised), and its extra price. */
    pers?: string; persPrice?: string;
  };
</script>

<script lang="ts">
  // "Write it for me": the seller answers short questions one by one, peer-craft.com asks
  // Claude (web/src/ai.js) to write the title, description, tags and details from the answers
  // and the photos. Numbers, choices and shipping go straight from the answers into the form.
  // Nothing can be left out by accident: every question is answered or marked "not for this item".
  import { tick } from "svelte";
  import { DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES } from "../lib/api";
  import { aiFields } from "../lib/attrs";
  import { countryName, shipCountries } from "../lib/countries";
  import { guessCategory } from "../lib/subcats";
  import PersEdit from "./PersEdit.svelte";
  import { fill, lang, t } from "../lib/i18n";

  let { storeId, photos, currency = "", kind, category, sub = "", now = null, answered, apply }: {
    storeId: string; photos: string[]; currency?: string; kind: "physical" | "digital"; category: string; sub?: string;
    /** Editing a listing: what it says today (its category is then kept). */
    now?: Answers | null;
    answered: (a: Answers) => void; apply: (r: AiResult) => void;
  } = $props();

  const SITE = "https://peer-craft.com", LAST = "peercraft.aiFillShip";
  let open = $state(false);
  let busy = $state(false);
  let err = $state("");
  let hint = $state("");
  let done = $state(false);
  let status: { enabled: boolean; used: number; limit: number } | null = $state(null);
  /** Things the AI still wants to know, with the seller's answers. */
  let questions: { q: string; a: string }[] = $state([]);

  let what = $state(""), made = $state(""), size = $state(""), extra = $state("");
  let noMade = $state(false), noSize = $state(false);
  let price = $state(""), stock = $state(""), toOrder = $state(false);
  let choose = $state<"" | "yes" | "no">("");
  let opts = $state([{ name: "", values: "" }]);
  let shipping = $state(""), free = $state(false), days = $state("");
  let countries = $state<string[]>([]), world = $state(false);
  let personal = $state<"" | "yes" | "no">(""), pers = $state(""), persPrice = $state("");
  let showMissing = $state(false);
  let box = $state<HTMLDivElement>();

  function start() {
    open = true;
    let last: any = null;
    try { last = JSON.parse(localStorage.getItem(LAST) || "null"); } catch {}
    if (now) {
      price = now.price ?? ""; stock = now.stock ?? ""; toOrder = !stock; days = now.days ?? "";
      const o = now.options ?? [];
      choose = o.length ? "yes" : "no"; opts = o.length ? o.map(x => ({ name: x.name, values: x.values.join(", ") })) : [{ name: "", values: "" }];
      countries = now.countries ?? []; world = !countries.length;
      personal = now.pers ? "yes" : "no"; pers = now.pers ?? ""; persPrice = now.persPrice ?? "";
      free = !Number(now.shipping); shipping = free ? "" : now.shipping ?? "";
    } else if (last) { shipping = last.shipping ?? ""; free = !!last.free; days = last.days ?? ""; countries = last.countries ?? []; world = !!last.world; }
    fetch(`${SITE}/api/ai/status?store=${encodeURIComponent(storeId)}`, { cache: "no-store" }).then(r => r.json()).then(j => (status = j)).catch(() => (status = null));
  }

  const money = (v: string) => (/^\d+([.,]\d{1,2})?$/.test(v.trim()) ? v.trim().replace(",", ".") : "");
  const whole = (v: string) => (/^\d{1,4}$/.test(v.trim()) ? String(Number(v)) : "");
  let physical = $derived(kind === "physical");
  let choices = $derived(choose === "yes" ? opts.map(o => ({ name: o.name.trim(), values: o.values.split(/[,/]/).map(x => x.trim()).filter(Boolean) })).filter(o => o.name && o.values.length).slice(0, 3) : []);
  /** Questions still open, by name. */
  let missing = $derived([
    ...(what.trim().length < 3 ? ["what"] : []),
    ...(!made.trim() && !noMade ? ["made"] : []),
    ...(!size.trim() && !noSize ? ["size"] : []),
    ...(currency && !Number(money(price)) ? ["price"] : []),
    ...(physical && !toOrder && !whole(stock) ? ["stock"] : []),
    ...(!choose || (choose === "yes" && !choices.length) ? ["choose"] : []),
    ...(!personal || (personal === "yes" && !pers.trim()) ? ["personal"] : []),
    ...(physical && currency && !free && !money(shipping) ? ["shipping"] : []),
    ...(physical && !world && !countries.length ? ["countries"] : []),
    ...(physical && !whole(days) ? ["days"] : []),
  ]);
  const bad = (k: string) => showMissing && missing.includes(k);

  function notes(): string {
    const line = (k: string, v: string) => (v ? `${k}: ${v}\n` : "");
    return (line("What it is", what.trim()) + line(physical ? "Made of" : "What the buyer gets", noMade ? "" : made.trim()) + line("Size", noSize ? "" : size.trim())
      + (noSize ? "Size does not apply to this item, do not ask about it.\n" : "") + (noMade ? "The seller has nothing to say about the material, do not ask about it.\n" : "")
      + line("Price", currency ? money(price) : "") + (physical ? line("In stock", toOrder ? "made to order" : whole(stock)) : "")
      + choices.map(o => line("Buyer chooses " + o.name, o.values.join(", "))).join("")
      + (personal === "yes" ? line("Personalised for the buyer. The buyer is asked", pers.trim()) : "Not personalised.\n")
      + (physical ? line("Ships to", world ? "worldwide" : countries.join(", ")) + line("Ready in days", whole(days)) : "")
      + line("Also", extra.trim())
      + questions.filter(x => x.a.trim()).map(x => line(x.q, x.a.trim())).join("")).slice(0, 3000);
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
  async function run() {
    err = ""; hint = ""; done = false;
    if (!photos.length) { err = $t("aiFillNeedPhoto"); return; }
    if (missing.length) {
      showMissing = true; err = fill($t("aqMissing"), missing.length);
      await tick(); box?.querySelector(".bad")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const mine: Answers = { options: choices, pers: personal === "yes" ? pers.trim() : "", persPrice: personal === "yes" ? money(persPrice) : "", ...(currency ? { price: money(price) } : {}),
      ...(physical ? { stock: toOrder ? "" : whole(stock), days: whole(days), countries: world ? [] : $state.snapshot(countries), ...(currency ? { shipping: free ? "0" : money(shipping) } : {}) } : {}) };
    if (physical) try { localStorage.setItem(LAST, JSON.stringify({ shipping, free, days, countries, world })); } catch {}
    answered(mine);
    busy = true;
    try {
      const cat = now ? { category, sub } : guessCategory(what, physical ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES);
      const small = await Promise.all(photos.slice(0, 3).map(shrink));
      const r = await fetch(`${SITE}/api/ai/listing`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ store: storeId, facts: notes(), photos: small, lang: $lang, currency, kind, category: cat?.category ?? "", fields: cat ? aiFields(cat.category, cat.sub) : [] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { err = $t((ERR[j.error] ?? "aiFillFailed") as any) + " " + $t("aqKept"); return; }
      apply(j as AiResult);
      done = true;
      hint = j.price_hint ?? "";
      const old = questions.filter(x => x.a.trim());
      questions = [...old, ...(j.questions ?? []).filter((q: string) => !old.some(x => x.q === q)).map((q: string) => ({ q, a: "" }))];
      if (status) status = { ...status, used: j.used ?? status.used };
    } catch { err = $t("aiFillFailed") + " " + $t("aqKept"); }
    finally { busy = false; }
  }
  let openQuestions = $derived(questions.length > 0);
  let place = $state("");
</script>

<div class="aif" bind:this={box}>
  {#if !open}
    <button class="ghost" onclick={start}>✨ {$t("aiFillBtn")}</button>
    <p class="muted small">{$t("aqIntro")}</p>
  {:else}
    <b>✨ {$t("aiFillBtn")}</b>
    <p class="muted small">{$t("aqHelp")}</p>
    {#if status && !status.enabled}<p class="muted small">{$t("aiFillOff")}</p>{/if}
    <ol>
      <li class:bad={bad("what")}><label>{$t("aqWhat")}<input bind:value={what} maxlength="200" placeholder={$t(physical ? "aqWhatPh" : "aqWhatPhD")} /></label></li>
      <li class:bad={bad("made")}><label>{$t(physical ? "aqMade" : "aqGets")}<input bind:value={made} disabled={noMade} maxlength="300" placeholder={$t(physical ? "aqMadePh" : "aqGetsPh")} /></label>
        <label class="na"><input type="checkbox" bind:checked={noMade} /> {$t("aqNone")}</label></li>
      <li class:bad={bad("size")}><label>{$t("aqSize")}<input bind:value={size} disabled={noSize} maxlength="200" placeholder={$t(physical ? "aqSizePh" : "aqSizePhD")} /></label>
        <label class="na"><input type="checkbox" bind:checked={noSize} /> {$t("aqNone")}</label></li>
      {#if currency}<li class:bad={bad("price")}><label>{$t("aqPrice")}<span class="num"><input bind:value={price} inputmode="decimal" maxlength="12" placeholder="38" /> {currency}</span></label></li>{/if}
      {#if physical}<li class:bad={bad("stock")}><label>{$t("aqStock")}<input class="short" bind:value={stock} disabled={toOrder} inputmode="numeric" maxlength="4" placeholder="5" /></label>
        <label class="na"><input type="checkbox" bind:checked={toOrder} /> {$t("aqToOrder")}</label></li>{/if}
      <li class:bad={bad("choose")}><span class="q" id="aq-choose">{$t("aqChoose")}</span>
        <div class="chips" role="group" aria-labelledby="aq-choose">
          <button type="button" class="chip" aria-pressed={choose === "yes"} onclick={() => (choose = "yes")}>{$t("aqYes")}</button>
          <button type="button" class="chip" aria-pressed={choose === "no"} onclick={() => (choose = "no")}>{$t("aqNo")}</button></div>
        {#if choose === "yes"}
          {#each opts as o, i}<div class="pair"><input bind:value={o.name} maxlength="40" placeholder={$t("optNamePh1")} aria-label={$t("optName")} /><input bind:value={o.values} placeholder={$t("aqValsPh")} aria-label={$t("optValues")} />
            {#if opts.length > 1}<button type="button" class="link danger" aria-label={$t("delete")} onclick={() => opts.splice(i, 1)}>×</button>{/if}</div>{/each}
          {#if opts.length < 3}<button type="button" class="link add" onclick={() => opts.push({ name: "", values: "" })}>+ {$t("aqMoreChoice")}</button>{/if}
        {/if}</li>
      <li class:bad={bad("personal")}><span class="q" id="aq-pers">{$t("aqPers")}</span>
        <div class="chips" role="group" aria-labelledby="aq-pers">
          <button type="button" class="chip" aria-pressed={personal === "yes"} onclick={() => (personal = "yes")}>{$t("aqYes")}</button>
          <button type="button" class="chip" aria-pressed={personal === "no"} onclick={() => (personal = "no")}>{$t("aqNo")}</button></div>
        {#if personal === "yes"}<PersEdit bind:value={pers} bind:price={persPrice} cur={currency} label={$t("aqPersAsk")} placeholder={$t("aqPersPh")} />{/if}</li>
      {#if physical}
        <li class:bad={bad("countries")}><span class="q" id="aq-where">{$t("aqWhere")}</span>
          <div class="chips" role="group" aria-labelledby="aq-where">
            <button type="button" class="chip" aria-pressed={world} onclick={() => (world = !world)}>{$t("aqWorld")}</button>
            {#if !world}
              {#each [...new Set(["CA", "US", ...countries])] as c}<button type="button" class="chip" aria-pressed={countries.includes(c)} onclick={() => (countries = countries.includes(c) ? countries.filter(x => x !== c) : [...countries, c])}>{countryName(c)}</button>{/each}
              <select bind:value={place} aria-label={$t("aqOther")} onchange={() => { if (place && !countries.includes(place)) countries = [...countries, place]; place = ""; }}>
                <option value="">+ {$t("aqOther")}</option>{#each shipCountries() as c}<option value={c.code}>{c.name}</option>{/each}</select>
            {/if}</div></li>
        {#if currency}<li class:bad={bad("shipping")}><label>{$t("aqShip")}<span class="num"><input bind:value={shipping} disabled={free} inputmode="decimal" maxlength="12" placeholder="8" /> {currency}</span></label>
          <label class="na"><input type="checkbox" bind:checked={free} /> {$t("aqFree")}</label></li>{/if}
        <li class:bad={bad("days")}><label>{$t("aqDays")}<input class="short" bind:value={days} inputmode="numeric" maxlength="2" placeholder="2" /></label></li>
      {/if}
      <li><label>{$t("aqExtra")}<textarea bind:value={extra} rows="2" maxlength="1000" placeholder={$t("aqExtraPh")}></textarea></label></li>
    </ol>
    {#if done}<p class="okl small">✓ {$t("aiFillDone")}</p>{/if}
    {#if hint}<p class="hint small"><b>{$t("aiFillPriceIdea")}</b> {hint}</p>{/if}
    {#if openQuestions}
      <div class="qs"><b class="small">{$t("aqStill")}</b>
        {#each questions as x}<label class="small">{x.q}<input bind:value={x.a} maxlength="300" /></label>{/each}</div>
    {/if}
    <div class="row">
      <button class="btn" onclick={run} disabled={busy || (status !== null && !status.enabled) || (done && openQuestions && !questions.some(x => x.a.trim()))}>{busy ? $t("aiFillBusyNow") : done && openQuestions ? $t("aqAgain") : $t("aiFillGo")}</button>
      <button class="ghost" onclick={() => (open = false)}>{done ? $t("done") : $t("cancel")}</button>
      {#if status?.enabled}<span class="muted small">{fill($t("aiFillUsed"), status.used, status.limit)}</span>{/if}
    </div>
    {#if err}<p class="err small" role="alert">{err}</p>{/if}
  {/if}
</div>

<style>
  .aif { border: 1px dashed var(--line); border-radius: 12px; padding: 14px 16px; margin-bottom: 12px; display: grid; gap: 10px; justify-items: start; }
  ol { margin: 4px 0; padding: 0; width: 100%; list-style: none; counter-reset: q; display: grid; gap: 8px; }
  li { counter-increment: q; position: relative; padding: 12px 14px 12px 52px; border: 1px solid var(--line); border-radius: 12px; display: grid; gap: 8px; }
  li::before { content: counter(q); position: absolute; left: 14px; top: 12px; width: 26px; height: 26px; border-radius: 50%; background: var(--card); display: grid; place-items: center; font-weight: 700; font-size: 14px; }
  li.bad { border-color: #e5484d; box-shadow: 0 0 0 1px #e5484d; } li.bad::before { background: #e5484d; color: #fff; }
  li label:not(.na), .q { display: grid; gap: 6px; font-weight: 700; } li label input, li textarea { font-weight: 400; }
  .na { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--soft); } .na input { width: auto; }
  .num { display: flex; align-items: center; gap: 8px; } .num input, .short { max-width: 140px; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .chips select { width: auto; }
  .chip { all: unset; cursor: pointer; padding: 7px 16px; border-radius: 999px; border: 1px solid var(--line); font-size: 15px; }
  .chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); } .chip:focus-visible { outline: 3px solid var(--blue); }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) auto; gap: 8px; } .add { justify-self: start; }
  .row { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .err { color: #e5484d; font-weight: 600; } .okl { color: var(--ok); font-weight: 600; }
  .hint { background: color-mix(in srgb, #3b82f6 10%, transparent); border-radius: 10px; padding: 8px 12px; }
  .qs { background: color-mix(in srgb, #f59e0b 12%, transparent); border-radius: 10px; padding: 12px 14px; display: grid; gap: 10px; width: 100%; box-sizing: border-box; }
  .qs label { display: grid; gap: 4px; }
  p { margin: 0; }
</style>
