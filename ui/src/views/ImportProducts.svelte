<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
  import { DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES, type Api, type Item, type Product, type Store } from "../lib/api";
  import { imageToDataUrl } from "../lib/files";
  import { placePhotos } from "../lib/media";
  import { PERS_MAX } from "../lib/pers";
  import { t } from "../lib/i18n";
  import { detectColumns, parseCsv, toDrafts, toFiat, toHot, siteDrafts, type Draft, type Field, type SiteProduct } from "../lib/importer";
  import { b64 } from "../lib/api";
  import { loadAttrs, saveAttrs } from "../lib/attrs";
  import { guessSub } from "../lib/subcats";

  let { api, store, done }: { api: Api; store: Item<Store>; done: () => void } = $props();

  let header: string[] = $state([]);
  let rows: string[][] = $state([]);
  let cols = $state({} as Record<Field, number>);
  let drafts: Draft[] = $state([]);
  let kind: "physical" | "digital" = $state("physical");
  let conv = $state("");      // 1 CSV currency = ? shop currency (only when they differ)
  let rate = $state("");      // optional: 1 CSV currency = ? HOT
  let shipping = $state("0");
  let days = $state("3");
  // Not in Etsy's file: the shipping profile and personalisation are asked here once for all rows.
  type ShipProfile = { name: string; shipping_fiat: string; shipping_hot: string; ships_to: string; processing_days: string };
  const readLS = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || "") ?? d; } catch { return d; } };
  const profiles: ShipProfile[] = (() => { const all = [...readLS<ShipProfile[]>("peercraft.shipProfiles", []), ...readLS<ShipProfile[]>("peercraft.profiles", [])]; return all.filter((x, i) => x && x.name && all.findIndex(y => y.name === x.name) === i); })();
  let profName = $state("");
  let prof = $derived(profiles.find(x => x.name === profName) ?? null);
  $effect(() => { if (prof) { shipping = prof.shipping_fiat || "0"; days = prof.processing_days || "0"; } });
  let persPrompt = $state("");
  let persCount = $derived(drafts.filter(d => d.include && d.pers).length);
  let busy = $state(false);
  let progress = $state(0);
  let msg = $state("");
  let report = $state("");

  const FIELDS: Field[] = ["title", "description", "price", "currency", "quantity", "image", "tags"];

  async function onFile(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    msg = ""; report = ""; note = ""; site = [];
    const all = parseCsv(await f.text());
    if (all.length < 2) { msg = $t("impEmpty"); return; }
    header = all[0];
    rows = all;
    cols = detectColumns(header);
    if (cols.title < 0) cols.title = 0;
    rebuild();
    if (!drafts.length) msg = $t("impNoRows");
  }

  function rebuild() {
    drafts = site.length ? siteDrafts(site, kind, (store.value.currency || "USD").toUpperCase()) : toDrafts(rows, cols, kind);
  }

  // The seller's own website: Shopify and WooCommerce give all products at once, other sites page by page.
  let site: SiteProduct[] = $state.raw([]);
  let address = $state(""), reading = $state(""), note = $state<"" | "etsy" | "market" | "none">("");
  async function fromSite() {
    const url = /^https?:/i.test(address.trim()) ? address.trim() : "https://" + address.trim();
    note = ""; msg = report = ""; header = []; rows = []; site = []; drafts = [];
    if (/\/\/([a-z0-9-]+\.)*etsy\.(com|me)([/?#]|$)/i.test(url)) { note = "etsy"; return; }
    const ask = async (path: string, more: object) => {
      const r = await fetch(`${SITE_URL}/api/link${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ store: b64(store.hash), ...more }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "unreadable");
      return j;
    };
    reading = $t("isReading");
    try {
      const j = await ask("/shop", { url });
      const list: SiteProduct[] = j.products ?? [];
      const links: string[] = j.links ?? [];
      for (let i = 0; i < links.length; i += 4) {
        reading = `${$t("isReading")} ${i} / ${links.length}`;
        list.push(...(await Promise.all(links.slice(i, i + 4).map(l => ask("", { url: l, photos: false }).catch(() => null)))).filter(Boolean));
      }
      if (list.length) { site = list; rebuild(); } else note = "none";
    } catch (e: any) { note = e?.message === "etsy" || e?.message === "market" ? e.message : "none"; }
    reading = "";
  }

  let currency = $derived(drafts[0]?.currency ?? "USD");
  let shopCur = $derived((store.value.currency || currency).toUpperCase());
  let same = $derived(shopCur === currency);
  let convNum = $derived(same ? 1 : Number(conv.replace(",", ".")));
  let rateNum = $derived(Number(rate.replace(",", ".")));
  let fiat = (d: Draft) => (convNum > 0 ? toFiat(d.price, convNum) : "");
  let hot = (d: Draft) => (rate.trim() ? toHot(d.price, rateNum) : "");
  let shipOk = $derived(/^\d+([.,]\d{1,2})?$/.test(shipping.trim() || "0"));
  let chosen = $derived(drafts.filter(d => d.include && (fiat(d) || hot(d))));

  /** Try to bring the listing photo along; some shops' image servers refuse, then we skip it. */
  async function cover(url: string) {
    if (!url) return "";
    // Relay first: a direct cross-origin fetch to a marketplace CDN usually fails and can hang for
    // a long time, stalling the whole import. peer-craft.com's relay is reliable, so go there first,
    // direct only as a fallback, and cap each attempt so nothing ever hangs.
    for (const u of [site.length ? `${SITE_URL}/api/link/img?store=${encodeURIComponent(b64(store.hash))}&u=${encodeURIComponent(url)}` : `${SITE_URL}/img?u=${encodeURIComponent(url)}`, url]) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 15000);
        let res: Response;
        try { res = await fetch(u, { signal: ctrl.signal }); } finally { clearTimeout(timer); }
        if (!res.ok) continue;
        const blob = await res.blob();
        if (!blob.type.startsWith("image/")) continue;
        return await imageToDataUrl(new File([blob], "cover", { type: blob.type }));
      } catch {}
    }
    return "";
  }

  const same_ = (a: string) => a.normalize("NFC").trim().toLowerCase();

  async function run() {
    busy = true; progress = 0; msg = "";
    let ok = 0, noImage = 0, updated = 0, failed = 0, firstError = "";
    const ship = (shipping.trim() || "0").replace(",", ".");
    // Listings already in the shop (same title): fill in what they miss (photos, tags) instead of
    // adding twice. Earlier imports may have added the same listing more than once: fill every copy.
    const existing = new Map<string, Item<Product>[]>();
    for (const p of await api.productsForStore(store.hash).catch(() => [] as Item<Product>[])) {
      const k = same_(p.value.title);
      existing.set(k, [...(existing.get(k) ?? []), p]);
    }
    const shipsTo = prof ? prof.ships_to.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2) : [];
    const prompt = (persPrompt.trim() || $t("impPersPh")).slice(0, PERS_MAX);
    const profileOf = readLS<Record<string, string>>("peercraft.shipProfileOf", {});
    const storeId = b64(store.hash);
    /** Materials go to the listing's details (kept on the website), only if not filled yet. */
    const addMaterials = async (key: string, m: string) => {
      if (!m) return;
      const a = await loadAttrs(key, storeId);
      if (!a.material) await saveAttrs(storeId, key, { ...a, material: m });
    };
    for (const d of chosen) {
      try {
        const copies = existing.get(same_(d.title));
        if (copies) {
          // Download the photos once per row, only when some copy needs them.
          let coverImg: string | undefined, extra: string[] | undefined;
          for (const have of copies) {
            const v = { ...have.value };
            let changed = false;
            if (!v.cover_image && d.image) { coverImg ??= await cover(d.image); v.cover_image = coverImg; changed ||= !!coverImg; }
            if (!(v.images?.length) && d.images.length) {
              extra ??= (await Promise.all(d.images.map(cover))).filter(Boolean);
              if (extra.length) { Object.assign(v, await placePhotos(api, [v.cover_image || extra[0], ...(v.cover_image ? extra : extra.slice(1))])); changed = true; }
            }
            if (!(v.tags?.length) && d.tags.length) { v.tags = [...d.tags]; changed = true; }
            if ((!v.category || v.category === "other") && d.category !== "other") { v.category = d.category; changed = true; }
            if (!(v.options?.length) && d.options.length) { v.options = d.options.map(o => ({ ...o, values: [...o.values] })); v.option_prices = []; v.option_stock = []; v.price_on = []; v.stock_on = []; changed = true; }
            if (!v.personalization && d.pers) { v.personalization = prompt; v.personalization_required = false; changed = true; }
            if (prof && v.kind === "physical") {
              const next = { ships_to: shipsTo, processing_days: Math.min(90, Math.max(0, Number(prof.processing_days) || 0)), shipping_fiat: v.price_fiat ? (prof.shipping_fiat.trim() || "0") : v.shipping_fiat };
              if (JSON.stringify([v.ships_to ?? [], v.processing_days ?? 0, v.shipping_fiat ?? ""]) !== JSON.stringify([next.ships_to, next.processing_days, next.shipping_fiat])) { Object.assign(v, next); changed = true; }
              profileOf[have.key] = prof.name;
            }
            if (changed) {
              const latest = await api.latestProduct(have.hash);
              await api.updateProduct(have.hash, latest?.signed_action.hashed.hash ?? have.hash, v);
              updated++;
            }
            await addMaterials(have.key, d.materials);
          }
          progress++;
          continue;
        }
        const img = await cover(d.image);
        if (d.image && !img) noImage++;
        const images = (await Promise.all(d.images.map(cover))).filter(Boolean);
        const price_fiat = fiat(d), price_hot = hot(d);
        const sub = guessSub(d.category, d.title, d.tags);
        const made = await api.createProduct({
          store_hash: store.hash, title: d.title, description: d.description,
          price_hot, price_fiat, category: d.category, ...(await placePhotos(api, [img, ...images].filter(Boolean))),
          tags: [...d.tags.slice(0, sub ? 12 : 13), ...(sub ? ["sub:" + sub] : [])],
          options: d.options.map(o => ({ ...o, values: [...o.values] })),
          personalization: d.pers ? prompt : "", personalization_required: false,
          ...(kind === "physical"
            ? { kind: "physical", stock: d.quantity, ships_to: shipsTo, processing_days: Math.min(90, Math.max(0, Number(days) || 0)),
                shipping_fiat: price_fiat ? ship : "", shipping_hot: price_hot ? "0" : "" }
            : { kind: "digital", stock: null, ships_to: [], processing_days: 0, shipping_fiat: "", shipping_hot: "" }),
        });
        if (made) { await addMaterials(made.key, d.materials); if (prof && kind === "physical") profileOf[made.key] = prof.name; }
        ok++;
      } catch (e: any) { failed++; firstError ||= `${d.title}: ${e?.message ?? String(e)}`; }
      progress++;
    }
    try { localStorage.setItem("peercraft.shipProfileOf", JSON.stringify(profileOf)); } catch {}
    busy = false;
    report = $t(kind === "physical" ? "impDonePhys" : "impDone").replace("{n}", String(ok)) + (updated ? " " + $t("impUpdated").replace("{n}", String(updated)) : "") + (noImage ? " " + $t("impNoImg").replace("{n}", String(noImage)) : "");
    if (failed) msg = $t("impFailed").replace("{n}", String(failed)) + " " + firstError;
    done();
  }
</script>

<div class="imp">
  <h2>{$t("impTitle")}</h2>
  <div class="ways">
    <div><b>{$t("impWayFile")}</b><p class="muted small">{$t("impHelp")}</p>
      <label>{$t("impFile")}<input type="file" accept=".csv,.tsv,.txt,text/csv" onchange={onFile} disabled={!!reading} /></label></div>
    <form onsubmit={e => { e.preventDefault(); fromSite(); }}><b>{$t("impWaySite")}</b><p class="muted small">{$t("impSiteHelp")}</p>
      <label>{$t("impSiteAddr")}<input bind:value={address} placeholder="www.example.com" inputmode="url" maxlength="300" disabled={!!reading} oninput={() => (note = "")} /></label>
      <button class="btn sm" disabled={!!reading || !/\w\.\w/.test(address)}>{reading || $t("impSiteGo")}</button></form>
  </div>
  {#if note}<p class="warn" role="alert">{$t(note === "etsy" ? "impSiteEtsy" : note === "market" ? "impSiteMarket" : "impSiteNone")}</p>{/if}
  <p class="muted small">{$t("impAgain")}</p>

  {#if site.length}<p class="ok">✓ {$t("impSiteFound").replace("{n}", String(drafts.length))}</p>{/if}
  {#if header.length || site.length}
    {#if !site.length}<details open={!drafts.length}>
      <summary>{$t("impColumns")}</summary>
      <div class="map">
        {#each FIELDS as f}
          <label>{$t(("col_" + f) as any)}
            <select bind:value={cols[f]} onchange={rebuild}>
              <option value={-1}>—</option>
              {#each header as h, i}<option value={i}>{h}</option>{/each}
            </select>
          </label>
        {/each}
      </div>
    </details>{/if}

    <div class="kinds" role="radiogroup" aria-label={$t("impKind")}>
      <label><input type="radio" bind:group={kind} value="physical" onchange={rebuild} /> {$t("impPhys")}</label>
      <label><input type="radio" bind:group={kind} value="digital" onchange={rebuild} /> {$t("impDig")}</label>
    </div>
    {#if !same}
      <label class="rate">1 {currency} = <input bind:value={conv} inputmode="decimal" placeholder="?" /> {shopCur}</label>
      <p class="small muted">{$t("impConv").replace("{a}", currency).replace("{b}", shopCur)}</p>
    {/if}
    {#if kind === "physical"}
      {#if profiles.length}
        <label>{$t("impProfile")}
          <select bind:value={profName}><option value="">{$t("impNoProfile")}</option>{#each profiles as sp}<option value={sp.name}>{sp.name}</option>{/each}</select>
        </label>
      {/if}
      <div class="row2">
        <label>{$t("shippingFiat")} ({shopCur})<input bind:value={shipping} inputmode="decimal" placeholder="0" /></label>
        <label>{$t("processing")}<input bind:value={days} inputmode="numeric" placeholder="3" /></label>
      </div>
      <p class="small muted">{$t("impShipHelp")}</p>
    {/if}
    <div class="pers">
      <b>{$t("impPersT")}</b>
      <p class="small muted">{$t("impPersHelp").replace("{n}", String(persCount))}</p>
      <label>{$t("impPersAsk")}<input bind:value={persPrompt} maxlength="200" placeholder={$t("impPersPh")} /></label>
    </div>
    <details>
      <summary>{$t("impHotOpt")}</summary>
      <label class="rate">1 {currency} = <input bind:value={rate} inputmode="decimal" placeholder="?" /> HOT</label>
      <p class="small muted">{$t("impRate")}</p>
    </details>

    <div class="scroll"><table>
      <thead><tr><th></th><th>{$t("title")}</th><th>{$t("impPersCol")}</th><th>{$t("category")}</th><th>{currency}</th><th>{shopCur}</th>{#if kind === "physical"}<th>{$t("stockCol")}</th>{/if}{#if rate.trim()}<th>HOT</th>{/if}</tr></thead>
      <tbody>
        {#each drafts as d}
          <tr class:off={!d.include}>
            <td><input type="checkbox" bind:checked={d.include} aria-label={d.title} /></td>
            <td>{d.title}{#if d.options.length}<div class="small muted">{d.options.map(o => `${o.name}: ${o.values.length}`).join(" · ")}</div>{/if}</td>
            <td class="c"><input type="checkbox" bind:checked={d.pers} aria-label={$t("impPersCol")} /></td>
            <td><select bind:value={d.category}>{#each kind === "physical" ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES as c}<option value={c}>{$t(c)}</option>{/each}</select></td>
            <td>{Number.isFinite(d.price) ? d.price : "?"}</td>
            <td>{fiat(d) || "—"}</td>
            {#if kind === "physical"}<td>{d.quantity ?? "—"}</td>{/if}
            {#if rate.trim()}<td>{hot(d) || "—"}</td>{/if}
          </tr>
        {/each}
      </tbody>
    </table></div>

    {#if !same && !(convNum > 0) && !rate.trim()}<p class="warn">{$t("impNeedRate").replace(/\{a\}/g, currency).replace(/\{b\}/g, shopCur)}</p>{/if}
    <button class="btn" onclick={run} disabled={busy || !chosen.length || !shipOk}>
      {busy ? `${progress} / ${chosen.length}` : $t("impGo").replace("{n}", String(chosen.length))}
    </button>
  {/if}
  {#if report}<p class="ok">{report}</p>{/if}
  {#if msg}<p class="err">{msg}</p>{/if}
</div>

<style>
  .warn { background: var(--warnbg); border-radius: 10px; padding: 10px 14px; font-weight: 600; }
  .imp { display: grid; gap: 12px; border: 1px solid var(--line); border-radius: 18px; padding: 22px; margin-top: 28px; }
  .ways { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px; }
  .ways > * { border: 1px solid var(--line); border-radius: 14px; padding: 16px; display: grid; gap: 10px; align-content: start; justify-items: start; } .ways p { margin: 0; } .ways label { width: 100%; }
  .map { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; margin-top: 10px; }
  .rate { display: flex; align-items: center; gap: 8px; font-weight: 600; }
  .rate input { width: 120px; }
  .pers { display: grid; gap: 6px; border: 1px solid var(--line, #ddd); border-radius: 12px; padding: 12px 14px; }
  .pers input { width: 100%; }
  td.c { text-align: center; }
  .kinds { display: flex; gap: 22px; flex-wrap: wrap; font-weight: 600; }
  .kinds label { display: flex; align-items: center; gap: 8px; }
  .row2 { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
  .scroll { overflow-x: auto; max-height: 420px; overflow-y: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  tr.off { opacity: .45; }
  td select { padding: 4px 6px; }
  .ok { color: var(--ok); font-weight: 600; }
</style>
