<script lang="ts">
  // "Complete my listings": the file from another marketplace brings title, text, price and photos,
  // but leaves choices, details and countries empty. The seller's own text usually has them
  // (lib/gaps.ts): what is found is shown first, the seller unticks what is wrong, two shared
  // questions are asked once, and everything is saved in one go.
  import { subOfTags, subName, subsOf } from "../lib/subcats";
  import { attrRows, fillAttrs, shopAttrs, type Attrs } from "../lib/attrs";
  import { countryName, shipCountries } from "../lib/countries";
  import { findGaps, type Found } from "../lib/gaps";
  import { isPhysical, type Item, type Product } from "../lib/api";
  import { focusOf } from "../lib/more";
  import { PERS_MAX } from "../lib/pers";
  import { fill, lang, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import PersEdit from "./PersEdit.svelte";

  let { storeId, products, save, done, close, open }: {
    storeId: string; products: Item<Product>[];
    save: (p: Item<Product>, v: Product) => Promise<void>;
    /** Everything is saved: read the listings again. */ done: () => Promise<void> | void;
    close: () => void; open: (p: Item<Product>) => void;
  } = $props();

  type Row = { p: Item<Product>; g: Found; choice: boolean; details: boolean };
  let rows: Row[] = $state.raw([]);
  let on: Record<string, { choice: boolean; details: boolean }> = $state({});
  let step = $state<"load" | "list" | "where" | "pers" | "work" | "done">("load");
  let countries = $state<string[]>([]), world = $state(false), place = $state("");
  let pers = $state("");
  let n = $state(0), total = $state(0), failed = $state(0), offline = $state(false);
  let sum = $state({ choice: 0, details: 0, where: 0, pers: 0 });

  const has = (g: Found) => !!g.choice || Object.keys(g.details).length > 0 || !!g.sub;
  async function look() {
    let have: Record<string, Attrs> = {};
    // Without the site's answer the details could already be there: they are then left alone.
    try { have = await shopAttrs(storeId); } catch { offline = true; }
    const l = products.map(p => ({ p, g: findGaps(p.value, have[p.key] ?? {}) }));
    if (offline) for (const x of l) x.g.details = {};
    // First the ones to look at, so they are not missed.
    rows = l.filter(x => has(x.g) || x.g.pers).sort((a, b) => Number(!!b.g.choice?.look) - Number(!!a.g.choice?.look)).map(x => ({ ...x, choice: true, details: true }));
    on = Object.fromEntries(rows.map(r => [r.p.key, { choice: !!r.g.choice && !r.g.choice.look, details: true }]));
    step = "list";
  }
  look();

  let shown = $derived(rows.filter(r => has(r.g)));
  let nChoice = $derived(shown.filter(r => r.g.choice && on[r.p.key].choice).length);
  let nDetails = $derived(shown.filter(r => Object.keys(r.g.details).length && on[r.p.key].details).length);
  let persRows = $derived(rows.filter(r => r.g.pers));
  let anywhere = $derived(products.filter(p => isPhysical(p.value) && !p.value.ships_to?.length));

  const after = (s: "list" | "where") => { step = s === "list" && anywhere.length ? "where" : persRows.length ? "pers" : "work"; if (step === "work") run(); };

  async function run() {
    step = "work"; n = failed = 0;
    sum = { choice: 0, details: 0, where: 0, pers: 0 };
    const to = world ? [] : $state.snapshot(countries), byKey = new Map(rows.map(r => [r.p.key, r]));
    const changes: [Item<Product>, Product, { choice: boolean; where: boolean; pers: boolean }][] = [];
    for (const p of products) {
      const r = byKey.get(p.key), v = p.value, ch = { choice: false, where: false, pers: false };
      let next = v;
      if (r?.g.choice && on[p.key].choice) { next = { ...next, options: [r.g.choice.option], option_prices: [], option_stock: [], price_on: [], stock_on: [] }; ch.choice = true; }
      if (r?.g.sub && !subOfTags(v.tags)) next = { ...next, tags: [...(v.tags ?? []).slice(0, 12), "sub:" + r.g.sub] };
      if (to.length && isPhysical(v) && !v.ships_to?.length) { next = { ...next, ships_to: to }; ch.where = true; }
      if (r?.g.pers && pers.trim()) { next = { ...next, personalization: pers.trim().slice(0, PERS_MAX), personalization_required: true }; ch.pers = true; }
      if (next !== v) changes.push([p, next, ch]);
    }
    total = changes.length;
    for (const [p, v, ch] of changes) {
      try { await save(p, v); for (const k of ["choice", "where", "pers"] as const) if (ch[k]) sum[k]++; } catch { failed++; }
      n++;
    }
    const wanted = Object.fromEntries(shown.filter(r => on[r.p.key].details && Object.keys(r.g.details).length).map(r => [r.p.key, r.g.details]));
    sum.details = await fillAttrs(storeId, wanted);
    if (sum.details < Object.keys(wanted).length) offline = true;
    await done();
    step = "done";
  }
  const typeName = (v: Product, k: string) => { const s = subsOf(v.category).find(s => s.k === k); return s ? subName(s, $lang) : ""; };
</script>

<section class="gaps">
  <div class="top"><h2>{$t("gpTitle")}</h2>{#if step !== "work"}<button class="link" onclick={close}>{$t(step === "done" ? "done" : "cancel")}</button>{/if}</div>
  {#if step === "load"}<p class="muted">{$t("gpLooking")}</p>
  {:else if step === "list"}
    {#if !shown.length}
      <p>{$t("gpNothing")}</p>
      {#if anywhere.length || persRows.length}<button class="btn" onclick={() => after("list")}>{$t("aqNext")}</button>{/if}
    {:else}
      <p>{fill($t("gpFound"), shown.length)}</p>
      <ul>
        {#each shown as r (r.p.key)}
          {@const d = attrRows(r.g.details, $lang)}
          <li>
            <div class="thumb"><Cover src={r.p.value.cover_image} category={r.p.value.category} title={r.p.value.title} focus={focusOf(r.p.value)} /></div>
            <div class="what">
              <b>{r.p.value.title}</b>
              {#if r.g.choice}
                <label><input type="checkbox" bind:checked={on[r.p.key].choice} /> <span><span class="muted">{$t("gpChoice")}</span> {r.g.choice.option.name}: {r.g.choice.option.values.join(", ")}</span></label>
                {#if r.g.choice.look}<p class="look small">{$t("gpLook")} <button class="link" onclick={() => open(r.p)}>{$t("gpOpen")}</button></p>{/if}
              {/if}
              {#if d.length}<label><input type="checkbox" bind:checked={on[r.p.key].details} /> <span>{#each d as [k, v], i}<span class="muted">{k}:</span> {v}{i < d.length - 1 ? " · " : ""}{/each}</span></label>{/if}
              {#if r.g.sub}<p class="muted small">{$t("gpType")} {typeName(r.p.value, r.g.sub)}</p>{/if}
            </div>
          </li>
        {/each}
      </ul>
      <div class="foot"><button class="btn" onclick={() => after("list")}>{fill($t("gpGo"), nChoice, nDetails)}</button><span class="muted small">{$t("gpWrong")}</span></div>
    {/if}
  {:else if step === "where"}
    <b class="q">{$t("aqWhere")}</b>
    <p class="muted small">{fill($t("gpWhereHelp"), anywhere.length)}</p>
    <div class="chips"><button class="chip" aria-pressed={world} onclick={() => (world = !world)}>{$t("aqWorld")}</button>
      {#if !world}{#each [...new Set(["CA", "US", ...countries])] as c}<button class="chip" aria-pressed={countries.includes(c)} onclick={() => (countries = countries.includes(c) ? countries.filter(x => x !== c) : [...countries, c])}>{countryName(c)}</button>{/each}
        <select bind:value={place} aria-label={$t("aqOther")} onchange={() => { if (place && !countries.includes(place)) countries = [...countries, place]; place = ""; }}>
          <option value="">+ {$t("aqOther")}</option>{#each shipCountries() as c}<option value={c.code}>{c.name}</option>{/each}</select>{/if}</div>
    <div class="foot"><button class="btn" disabled={!world && !countries.length} onclick={() => after("where")}>{$t("aqNext")}</button>
      <button class="link" onclick={() => { countries = []; world = false; after("where"); }}>{$t("aqSkip")}</button></div>
  {:else if step === "pers"}
    <b class="q">{$t("aqPersAsk")}</b>
    <p class="muted small">{fill($t("gpPersHelp"), persRows.length)}</p>
    <ul class="mini">{#each persRows as r}<li>{r.p.value.title}</li>{/each}</ul>
    <PersEdit bind:value={pers} label={$t("persLabel")} placeholder={$t("aqPersPh")} />
    <div class="foot"><button class="btn" disabled={!pers.trim()} onclick={run}>{$t("aqNext")}</button>
      <button class="link" onclick={() => { pers = ""; run(); }}>{$t("aqSkip")}</button></div>
  {:else if step === "work"}
    <p aria-live="polite">{fill($t("gpWorking"), n, total)}</p>
    <progress max={Math.max(1, total)} value={n}></progress>
  {:else}
    <p class="okl">✓ {$t("gpDone")}</p>
    <ul class="mini">
      {#if sum.choice}<li>{fill($t("gpDChoice"), sum.choice)}</li>{/if}
      {#if sum.details}<li>{fill($t("gpDDetails"), sum.details)}</li>{/if}
      {#if sum.where}<li>{fill($t("gpDWhere"), sum.where)}</li>{/if}
      {#if sum.pers}<li>{fill($t("gpDPers"), sum.pers)}</li>{/if}
    </ul>
    <p class="muted small">{$t("gpByHand")}</p>
  {/if}
  {#if failed}<p class="err small" role="alert">{fill($t("gpFailed"), failed)}</p>{/if}
  {#if offline && step !== "load"}<p class="err small" role="alert">{$t("gpOffline")}</p>{/if}
</section>

<style>
  .gaps { border: 1px solid var(--line); border-radius: 18px; padding: 22px; margin-bottom: 18px; display: grid; gap: 12px; background: var(--card); }
  .top, .foot { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; } .top { justify-content: space-between; } h2, p { margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; } ul:not(.mini) { max-height: 60vh; overflow: auto; border-top: 1px solid var(--line); }
  ul:not(.mini) li { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; padding: 14px 4px; border-bottom: 1px solid var(--line); }
  .mini { padding-left: 18px; list-style: disc; max-height: 30vh; overflow: auto; }
  .thumb { width: 64px; height: 64px; border-radius: 10px; overflow: hidden; } .thumb :global(img), .thumb :global(svg) { width: 100%; height: 100%; object-fit: cover; display: block; }
  .what { display: grid; gap: 6px; min-width: 0; } .what label { display: flex; gap: 10px; align-items: flex-start; font-weight: 400; } .what input { flex: none; width: 18px; height: 18px; margin: 2px 0 0; }
  .look { font-weight: 600; } .q { font-size: 18px; }
  .chips { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; } .chips select { width: auto; }
  .chip { all: unset; cursor: pointer; padding: 9px 18px; border-radius: 999px; border: 1px solid var(--line); font-size: 15px; background: var(--bg); }
  .chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); } .chip:focus-visible { outline: 3px solid var(--blue); }
  .okl { color: var(--ok); font-weight: 600; } .err { color: #e5484d; font-weight: 600; } progress { width: 100%; }
</style>
