<script lang="ts">
  // Shop settings that came with 0.7: automatic offers, buy-more offers and a minimum
  // order (Marketing > Sales and discounts), and custom orders (Settings > Options). Since 0.9 also
  // buy-together sets, and shipping offers and gift wrap (part "ship", Settings > Shipping).
  import { b64, sameHash, type Api, type Bundle, type Item, type OfferKind, type Product, type Store } from "../lib/api";
  import { countryName, readCountries } from "../lib/countries";
  import { t } from "../lib/i18n";

  let { api, part }: { api: Api; part: "offers" | "custom" | "ship" } = $props();
  let store = $state<Item<Store> | null>(null);
  let busy = $state(false);
  let ok = $state("");
  let err = $state("");
  const KINDS: OfferKind[] = ["thanks", "cart", "favorite"];
  const DEF: Record<OfferKind, string> = { thanks: "THANKYOU10", cart: "COMEBACK10", favorite: "LOVED10" };
  let offers = $state<Record<OfferKind, { on: boolean; code: string; percent: string }>>({
    thanks: { on: false, code: DEF.thanks, percent: "10" }, cart: { on: false, code: DEF.cart, percent: "10" }, favorite: { on: false, code: DEF.favorite, percent: "10" },
  });
  let bundles = $state<{ by: "items" | "amount"; value: string; percent: string }[]>([]);
  let minOrder = $state("");
  let custom = $state(false);
  // Sets keep the listings by their first version.
  let sets = $state<{ name: string; picks: string[]; percent: string }[]>([]);
  let products = $state<Item<Product>[]>([]);
  const listed = $derived(products.filter(p => p.value.price_fiat));
  let freeOn = $state(false), freeOver = $state("50"), freeWhere = $state("");
  let ups = $state<{ name: string; price: string; extra: string; where: string }[]>([]);
  let wrapOn = $state(false), wrapPrice = $state("5");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ? ((await api.getStore(mine[0].hash)) ?? mine[0]) : null;
    if (!store) return;
    const v = store.value;
    for (const k of KINDS) { const o = v.offers?.find(x => x.kind === k); offers[k] = o ? { on: true, code: o.code, percent: String(o.percent) } : { on: false, code: DEF[k], percent: "10" }; }
    bundles = (v.bundles ?? []).map(b => (b.min_items ? { by: "items", value: String(b.min_items), percent: String(b.percent) } : { by: "amount", value: b.min_amount, percent: String(b.percent) }));
    minOrder = v.min_order ?? "";
    custom = !!v.custom_orders;
    freeOn = !!v.free_ship_over; freeOver = v.free_ship_over || "50"; freeWhere = (v.free_ship_countries ?? []).join(", ");
    ups = (v.ship_upgrades ?? []).map(u => ({ name: u.name, price: u.price, extra: u.extra, where: (u.countries ?? []).join(", ") }));
    wrapOn = !!v.gift_wrap_price; wrapPrice = v.gift_wrap_price || "5";
    if (part === "offers") {
      products = (await api.productsForStore(store.hash)).sort((a, b) => a.value.title.localeCompare(b.value.title));
      // A deleted listing drops out of its set here; the set is saved without it.
      sets = (v.sets ?? []).map(s => ({ name: s.name, percent: String(s.percent), picks: s.products.map(b64).filter(k => products.some(p => p.key === k)) }));
    }
  }
  load();

  const pctOk = (x: string) => /^\d{1,2}$/.test(x.trim()) && Number(x) >= 1 && Number(x) <= 90;
  const codeOk = (x: string) => /^[A-Z0-9]{3,20}$/.test(x.trim().toUpperCase());
  const amtOk = (x: string) => /^\d+(\.\d{1,2})?$/.test(x.trim()) && Number(x) > 0;
  const freeAmt = (x: string) => /^\d+(\.\d{1,2})?$/.test(x.trim());
  const whereOk = (x: string) => !x.trim() || readCountries(x).length > 0;
  let shipValid = $derived(
    (!freeOn || (amtOk(freeOver) && whereOk(freeWhere))) && (!wrapOn || freeAmt(wrapPrice)) &&
    ups.every(u => u.name.trim() && amtOk(u.price) && (!u.extra.trim() || freeAmt(u.extra)) && whereOk(u.where)) && new Set(ups.map(u => u.name.trim())).size === ups.length);
  let valid = $derived(part === "ship" ? shipValid :
    sets.every(s => pctOk(s.percent) && s.picks.length >= 2) &&
    KINDS.every(k => !offers[k].on || (codeOk(offers[k].code) && pctOk(offers[k].percent))) &&
    new Set(KINDS.filter(k => offers[k].on).map(k => offers[k].code.trim().toUpperCase())).size === KINDS.filter(k => offers[k].on).length &&
    bundles.every(b => pctOk(b.percent) && (b.by === "items" ? /^\d{1,4}$/.test(b.value.trim()) && Number(b.value) >= 2 : amtOk(b.value))) &&
    (minOrder.trim() === "" || amtOk(minOrder)));

  async function save() {
    if (!store) return;
    busy = true; ok = ""; err = "";
    try {
      const latest = await api.latestStoreRecord(store.hash);
      const cur = latest ? ((await api.getStore(store.hash))?.value ?? store.value) : store.value;
      const codes = new Set((cur.discounts ?? []).map(d => d.code));
      const next: Store = { ...cur };
      if (part === "offers") {
        next.offers = KINDS.filter(k => offers[k].on).map(k => ({ kind: k, code: offers[k].code.trim().toUpperCase(), percent: Number(offers[k].percent) }));
        if (next.offers.some(o => codes.has(o.code))) { err = $t("xCodeUsed"); busy = false; return; }
        next.bundles = bundles.map((b): Bundle => (b.by === "items" ? { min_items: Number(b.value), min_amount: "", percent: Number(b.percent) } : { min_items: 0, min_amount: b.value.trim(), percent: Number(b.percent) }));
        next.min_order = minOrder.trim();
        next.sets = sets.map(s => ({ name: s.name.trim(), percent: Number(s.percent), products: s.picks.map(k => products.find(p => p.key === k)!.hash) }));
      } else if (part === "ship") {
        next.free_ship_over = freeOn ? freeOver.trim() : "";
        next.free_ship_countries = freeOn ? readCountries(freeWhere) : [];
        next.ship_upgrades = ups.map(u => ({ name: u.name.trim(), price: u.price.trim(), extra: u.extra.trim(), countries: readCountries(u.where) }));
        next.gift_wrap_price = wrapOn ? wrapPrice.trim() : "";
      } else next.custom_orders = custom;
      await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, next);
      ok = $t("savedShop");
      await load();
    } catch (e: any) { err = e?.message ?? String(e); }
    busy = false;
  }
  const cur = $derived(store?.value.currency || "");
</script>

{#if store}
  {#if part === "offers"}
    <section id="pc-offers">
      <h2>{$t("xAutoTitle")}</h2>
      <p class="muted">{$t("xAutoP")}</p>
      {#each KINDS as k}
        <div class="row">
          <label class="check"><input type="checkbox" bind:checked={offers[k].on} /> <b>{$t(k === "thanks" ? "pThanksT" : k === "cart" ? "pCartT" : "pFavT")}</b></label>
          {#if offers[k].on}
            <label>{$t("xCode")}<input bind:value={offers[k].code} maxlength="20" oninput={() => (offers[k].code = offers[k].code.toUpperCase())} /></label>
            <label class="pct">{$t("xPercent")}<input bind:value={offers[k].percent} inputmode="numeric" maxlength="2" /></label>
          {/if}
          <p class="muted small">{$t(k === "thanks" ? "xThanksHow" : k === "cart" ? "xCartHow" : "xFavHow")}</p>
        </div>
      {/each}
    </section>
    <section id="pc-bundles">
      <h2>{$t("pBundleT")}</h2>
      <p class="muted">{$t("xBundleP")}</p>
      {#each bundles as b, i}
        <div class="brow">
          <select bind:value={b.by} aria-label={$t("pBundleT")}><option value="items">{$t("xByItems")}</option><option value="amount">{$t("xByAmount")} ({cur})</option></select>
          <input bind:value={b.value} inputmode="decimal" placeholder={b.by === "items" ? "3" : "100"} aria-label={$t("xMinimum")} />
          <span>→</span>
          <input class="pctin" bind:value={b.percent} inputmode="numeric" maxlength="2" placeholder="10" aria-label={$t("xPercent")} /><span>% {$t("xOff")}</span>
          <button class="link danger" onclick={() => (bundles = bundles.filter((_, j) => j !== i))}>{$t("delete")}</button>
        </div>
      {/each}
      {#if bundles.length < 5}<button class="link" onclick={() => (bundles = [...bundles, { by: "items", value: "3", percent: "10" }])}>＋ {$t("xAddBundle")}</button>{/if}
    </section>
    <section id="pc-sets">
      <h2>{$t("setT")}</h2>
      <p class="muted">{$t("setP")}</p>
      {#each sets as s, i}
        <div class="box">
          <div class="brow">
            <input class="wide" bind:value={s.name} maxlength="80" placeholder={$t("setNamePh")} aria-label={$t("setName")} />
            <input class="pctin" bind:value={s.percent} inputmode="numeric" maxlength="2" aria-label={$t("xPercent")} /><span>% {$t("xOff")}</span>
            <button class="link danger" onclick={() => (sets = sets.filter((_, j) => j !== i))}>{$t("delete")}</button>
          </div>
          <div class="picks">
            {#each s.picks as k}<span class="chip">{products.find(p => p.key === k)?.value.title} <button aria-label={$t("remove")} onclick={() => (s.picks = s.picks.filter(x => x !== k))}>×</button></span>{/each}
            {#if s.picks.length < 5}
              <select value="" aria-label={$t("setAdd")} onchange={e => { const el = e.target as HTMLSelectElement; if (el.value) s.picks = [...s.picks, el.value]; el.value = ""; }}>
                <option value="">+ {$t("setAdd")}</option>
                {#each listed.filter(p => !s.picks.includes(p.key)) as p}<option value={p.key}>{p.value.title}</option>{/each}
              </select>
            {/if}
          </div>
          {#if s.picks.length < 2}<p class="muted small">{$t("setTwo")}</p>{/if}
        </div>
      {/each}
      {#if sets.length < 10}<button class="link" onclick={() => (sets = [...sets, { name: "", picks: [], percent: "10" }])}>＋ {$t("setNew")}</button>{/if}
    </section>
    <section id="pc-min">
      <h2>{$t("pMinT")}</h2>
      <p class="muted">{$t("xMinP")}</p>
      <label class="half">{$t("xMinimum")} ({cur})<input bind:value={minOrder} inputmode="decimal" placeholder={$t("xNone")} /></label>
    </section>
  {:else if part === "ship"}
    <section>
      <h2>{$t("fsT")}</h2>
      <label class="check"><input type="checkbox" bind:checked={freeOn} /> {$t("fsOn")}</label>
      {#if freeOn}<div class="grid">
        <label>{$t("xMinimum")} ({cur})<input bind:value={freeOver} inputmode="decimal" placeholder="50" /></label>
        <label>{$t("onlyWhere")}<input bind:value={freeWhere} placeholder={$t("saleWherePh")} spellcheck="false" /></label></div>
        {#if freeWhere.trim()}<p class="small muted">{readCountries(freeWhere).map(countryName).join(", ") || $t("saleWhereBad")}</p>{/if}
        <p class="muted small">{$t("fsHelp")}</p>{/if}
    </section>
    <section>
      <h2>{$t("suT")}</h2>
      <p class="muted">{$t("suP")}</p>
      {#each ups as u, i}
        <div class="box"><div class="grid">
          <label>{$t("suName")}<input bind:value={u.name} maxlength="60" placeholder={$t("suNamePh")} /></label>
          <label>{$t("suPrice")} ({cur})<input bind:value={u.price} inputmode="decimal" placeholder="12" /></label>
          <label>{$t("suExtra")} ({cur})<input bind:value={u.extra} inputmode="decimal" placeholder="0" /></label>
          <label>{$t("onlyWhere")}<input bind:value={u.where} placeholder={$t("saleWherePh")} spellcheck="false" /></label></div>
          {#if u.where.trim()}<p class="small muted">{readCountries(u.where).map(countryName).join(", ") || $t("saleWhereBad")}</p>{/if}
          <button class="link danger" onclick={() => (ups = ups.filter((_, j) => j !== i))}>{$t("delete")}</button></div>
      {/each}
      {#if ups.length < 5}<button class="link" onclick={() => (ups = [...ups, { name: "", price: "", extra: "", where: "" }])}>＋ {$t("suNew")}</button>{/if}
    </section>
    <section>
      <h2>🎀 {$t("gwT")}</h2>
      <label class="check"><input type="checkbox" bind:checked={wrapOn} /> {$t("gwOn")}</label>
      {#if wrapOn}<label class="half">{$t("gwPrice")} ({cur})<input bind:value={wrapPrice} inputmode="decimal" placeholder="5" /></label>
        <p class="muted small">{$t("gwHelp")}</p>{/if}
    </section>
  {:else}
    <label class="check big"><input type="checkbox" bind:checked={custom} /> {$t("xCustomOn")}</label>
    <p class="muted small">{$t("xCustomHow")}</p>
  {/if}
  <div class="bar">
    <button class="btn" disabled={busy || !valid} onclick={save}>{$t("save")}</button>
    {#if !valid}<span class="small err">{$t("xCheck")}</span>{/if}
    {#if ok}<span class="okm">✓ {ok}</span>{/if}
    {#if err}<span class="err">{err}</span>{/if}
  </div>
{/if}

<style>
  section { margin: 28px 0; max-width: 1000px; }
  .row { display: grid; grid-template-columns: 260px 200px 110px; gap: 6px 14px; align-items: end; padding: 14px 0; border-bottom: 1px solid var(--line); }
  .row p { grid-column: 1 / -1; margin: 0; }
  .brow { display: flex; gap: 10px; align-items: center; margin: 8px 0; flex-wrap: wrap; }
  .brow select { width: auto; }
  .brow input { width: 110px; }
  .brow .pctin { width: 64px; }
  .half { max-width: 260px; display: block; }
  .bar { display: flex; gap: 14px; align-items: center; margin: 10px 0 30px; }
  .big { font-size: 17px; }
  .check { display: flex; gap: 8px; align-items: center; }
  .check input { width: auto; margin: 0; }
  .box { border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; margin: 10px 0; display: grid; gap: 10px; justify-items: start; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; width: 100%; align-items: end; }
  .brow .wide { width: 280px; }
  .picks { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .picks select { width: 240px; }
  .chip { background: var(--card); border-radius: 999px; padding: 6px 12px; font-size: 14px; }
  .chip button { all: unset; cursor: pointer; padding: 0 4px; font-weight: 700; }
  .err { color: var(--danger, #b3261e); }
</style>
