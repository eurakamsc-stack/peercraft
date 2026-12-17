<script lang="ts">
  import { CURRENCIES, DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES, isPhysical, sameHash, type Api, type FileInfo, type Item, type Product, type Store } from "../lib/api";
  import { connectWallet, injected, isAddress } from "../lib/eth";
  import { fmtSize, imageToDataUrl, readFile } from "../lib/files";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import ImportProducts from "./ImportProducts.svelte";
  import ShopPreview from "./ShopPreview.svelte";

  let { api, filter = "", mode = "listings", editShop = () => {}, saved = () => {} }: { api: Api; filter?: string; mode?: "listings" | "edit"; editShop?: () => void; saved?: () => void } = $props();

  let store = $state<Item<Store> | null>(null);
  let loaded = $state(false);
  let products: Item<Product>[] = $state([]);
  let shown = $derived(filter.trim() ? products.filter(p => (p.value.title + " " + p.value.description).toLowerCase().includes(filter.trim().toLowerCase())) : products);
  let files: Record<string, FileInfo | null> = $state({});
  let editing = $state(false);
  const emptyStore = { name: "", description: "", wallet_address: "", logo: "", currency: "USD", card_link: "", paypal_me: "",
    banner: "", tagline: "", location: "", announcement: "", policies: "", sections: [] as string[],
    pickup: "", discounts: [] as { code: string; percent: number }[] };
  let s = $state({ ...emptyStore });
  let sectionsText = $state("");
  /** Discount codes as typed. */
  let discs = $state<{ code: string; percent: string }[]>([]);
  const cleanDiscounts = () => {
    const seen = new Set<string>();
    return discs
      .map(d => ({ code: d.code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20), percent: Math.round(Number(d.percent)) }))
      .filter(d => d.code.length >= 3 && d.percent >= 1 && d.percent <= 90 && !seen.has(d.code) && seen.add(d.code))
      .slice(0, 10);
  };
  const emptyProduct = () => ({ title: "", description: "", price_hot: "", price_fiat: "", category: "templates", cover_image: "",
    images: [] as string[], section: "", featured: false });
  let p = $state(emptyProduct());
  /** Options as typed: name + comma-separated choices. */
  let opts = $state([{ name: "", values: "" }, { name: "", values: "" }]);
  /** The product being edited (original hash), or null when adding. */
  let editingProduct = $state<Item<Product> | null>(null);
  let kind = $state<"digital" | "physical">("physical");
  let ship = $state({ shipping_hot: "0", shipping_fiat: "0", stock: "", ships_to: "", processing_days: "3" });
  let cats = $derived(kind === "physical" ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES);
  $effect(() => { if (!(cats as readonly string[]).includes(p.category)) p.category = cats[0]; });
  let pFile: File | null = $state(null);
  let busy = $state(false);
  let msg = $state("");
  let okMsg = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me()));
    store = mine.sort((a, b) => a.time - b.time)[0] ?? null;
    if (store) {
      const latest = await api.getStore(store.hash);
      if (latest) store = latest;
      products = (await api.productsForStore(store.hash)).sort((a, b) => b.time - a.time);
      for (const pr of products) files[pr.key] = await api.fileInfo(pr.hash).catch(() => null);
    }
    loaded = true;
  }
  load().then(() => { if (mode === "edit" && store) startEdit(); });

  function startEdit() {
    s = { ...emptyStore, ...store!.value } as typeof s;
    if (!s.currency) s.currency = "USD";
    sectionsText = (s.sections ?? []).join("\n");
    discs = (s.discounts ?? []).map(d => ({ code: d.code, percent: String(d.percent) }));
    editing = true;
  }

  function cleanOptions() {
    return opts
      .map(o => ({ name: o.name.trim().slice(0, 40), values: [...new Set(o.values.split(",").map(v => v.trim().slice(0, 40)).filter(Boolean))].slice(0, 30) }))
      .filter(o => o.name && o.values.length);
  }

  function editProduct(pr: Item<Product>) {
    const v = pr.value;
    editingProduct = pr;
    kind = isPhysical(v) ? "physical" : "digital";
    p = { title: v.title, description: v.description, price_hot: v.price_hot, price_fiat: v.price_fiat ?? "", category: v.category,
      cover_image: v.cover_image, images: [...(v.images ?? [])], section: v.section ?? "", featured: !!v.featured };
    ship = { shipping_hot: v.shipping_hot || "0", shipping_fiat: v.shipping_fiat || "0", stock: v.stock == null ? "" : String(v.stock),
      ships_to: (v.ships_to ?? []).join(", "), processing_days: String(v.processing_days ?? 3) };
    opts = [0, 1].map(i => ({ name: v.options?.[i]?.name ?? "", values: (v.options?.[i]?.values ?? []).join(", ") }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    editingProduct = null;
    p = { ...emptyProduct(), category: p.category };
    opts = [{ name: "", values: "" }, { name: "", values: "" }];
  }

  async function onPhotos(e: Event) {
    const list = [...((e.target as HTMLInputElement).files ?? [])];
    for (const f of list) {
      if (p.images.length >= 4) break;
      const d = await imageToDataUrl(f).catch(err => { msg = err.message; return ""; });
      if (d) p.images = [...p.images, d];
    }
    (e.target as HTMLInputElement).value = "";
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
  async function onCover(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) p.cover_image = await imageToDataUrl(f).catch(err => { msg = err.message; return ""; });
  }

  async function saveStore() {
    msg = ""; okMsg = ""; busy = true;
    try {
      const v = {
        ...s, wallet_address: s.wallet_address.trim(), card_link: s.card_link.trim(),
        tagline: s.tagline.trim(), location: s.location.trim(),
        sections: [...new Set(sectionsText.split("\n").map(x => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 20),
        paypal_me: s.paypal_me.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
        pickup: s.pickup.trim().slice(0, 200),
        discounts: cleanDiscounts(),
      };
      if (!v.card_link && !v.paypal_me && !v.pickup) v.currency = "";
      if (store) {
        const latest = await api.latestStoreRecord(store.hash);
        await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, v);
      } else {
        await api.createStore(v);
      }
      const first = !store;
      editing = false;
      await load();
      if (mode === "edit" && !first) startEdit();
      okMsg = $t("savedShop");
      if (first || mode === "edit") saved();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function addProduct() {
    msg = ""; busy = true;
    try {
      const extra = kind === "physical"
        ? {
            kind: "physical",
            shipping_hot: ship.shipping_hot.trim() === "" ? "0" : ship.shipping_hot.trim(),
            stock: ship.stock.trim() === "" ? null : Number(ship.stock),
            ships_to: ship.ships_to.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2),
            processing_days: Math.min(90, Math.max(0, Number(ship.processing_days) || 0)),
            shipping_fiat: p.price_fiat.trim() ? (ship.shipping_fiat.trim() === "" ? "0" : ship.shipping_fiat.trim()) : "",
          }
        : { kind: "digital", shipping_hot: "", shipping_fiat: "", stock: null, ships_to: [], processing_days: 0 };
      if (!p.price_hot.trim()) extra.shipping_hot = "";
      const sections = store!.value.sections ?? [];
      const value: Product = {
        ...p, section: sections.includes(p.section) ? p.section : "", options: cleanOptions(),
        price_hot: p.price_hot.trim(), price_fiat: takesFiat ? p.price_fiat.trim() : "", ...extra, store_hash: store!.hash,
      };
      if (editingProduct) {
        const latest = await api.latestProduct(editingProduct.hash);
        await api.updateProduct(editingProduct.hash, latest?.signed_action.hashed.hash ?? editingProduct.hash, value);
        if (kind === "digital" && pFile) await api.setFile(editingProduct.hash, await readFile(pFile));
      } else {
        const created = await api.createProduct(value);
        if (kind === "digital" && pFile) await api.setFile(created.hash, await readFile(pFile));
      }
      cancelEdit();
      pFile = null;
      await load();
    } catch (e: any) { msg = e?.message ?? String(e); }
    busy = false;
  }

  async function replaceFile(pr: Item<Product>, e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    try { files[pr.key] = await api.setFile(pr.hash, await readFile(f)); } catch (err: any) { msg = err.message; }
  }

  async function remove(pr: Item<Product>) {
    try { await api.deleteProduct(pr.hash); await load(); } catch (e: any) { msg = e.message; }
  }

  const linkOk = (v: string) => /^https:\/\/\S{3,290}$/.test(v.trim());
  const ppOk = (v: string) => /^[A-Za-z0-9]{1,20}$/.test(v.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""));
  let storeValid = $derived(
    s.name.trim().length > 0 &&
    (s.wallet_address.trim() === "" || isAddress(s.wallet_address.trim())) &&
    (s.card_link.trim() === "" || linkOk(s.card_link)) &&
    (s.paypal_me.trim() === "" || ppOk(s.paypal_me)) &&
    (s.wallet_address.trim() !== "" || s.card_link.trim() !== "" || s.paypal_me.trim() !== "" || s.pickup.trim() !== ""),
  );
  let storeMissing = $derived(
    !s.name.trim() ? $t("needName")
    : !(s.wallet_address.trim() || s.card_link.trim() || s.paypal_me.trim() || s.pickup.trim()) ? $t("needPayWay")
    : !storeValid ? $t("checkRed") : "");
  let takesFiat = $derived(!!store && (!!store.value.card_link || !!store.value.paypal_me || !!store.value.pickup));
  let takesHot = $derived(!!store && !!store.value.wallet_address);
  const amountOk = (v: string) => /^\d+(\.\d+)?$/.test(v.trim());
  const fiatOk = (v: string) => /^\d+(\.\d{1,2})?$/.test(v.trim()) && Number(v) > 0;
  let shipValid = $derived(
    (!takesHot || amountOk(ship.shipping_hot || "0")) && (!takesFiat || /^\d+(\.\d{1,2})?$/.test(ship.shipping_fiat.trim() || "0")) && (ship.stock.trim() === "" || /^\d+$/.test(ship.stock.trim())) && /^\d*$/.test(ship.processing_days.trim()),
  );
  let productValid = $derived(
    p.title.trim().length > 0 &&
    (p.price_hot.trim() === "" || (amountOk(p.price_hot) && Number(p.price_hot) > 0)) &&
    (p.price_fiat.trim() === "" || fiatOk(p.price_fiat)) &&
    ((takesHot && p.price_hot.trim() !== "") || (takesFiat && p.price_fiat.trim() !== "")) &&
    (kind === "digital" ? !!pFile || !!editingProduct : shipValid),
  );
</script>

{#if !loaded}
  <p class="muted">…</p>
{:else if !store || editing || mode === "edit"}
  <div class="editcols">
  <div class="panel">
    <h1>{store ? $t("editShop") : $t("openShop")}</h1>
    <label>{$t("shopName")}<input bind:value={s.name} maxlength="80" /></label>
    <label>{$t("shopDesc")}<textarea bind:value={s.description} rows="3" maxlength="2000"></textarea></label>
    <h2 class="sub">{$t("payTo")}</h2>
    <p class="muted small">{$t("payToNote")}</p>
    <label>{$t("cardLink")}<input bind:value={s.card_link} placeholder="https://buy.stripe.com/…" spellcheck="false" /></label>
    <label>{$t("paypalMe")}<input bind:value={s.paypal_me} placeholder="paypal.me/yourname" spellcheck="false" /></label>
    <label>{$t("pickupPlace")}<input bind:value={s.pickup} maxlength="200" placeholder={$t("pickupPh")} /></label>
    <p class="muted small">{$t("pickupHelp")}</p>
    {#if s.card_link.trim() || s.paypal_me.trim() || s.pickup.trim()}
      <label>{$t("currency")}<select bind:value={s.currency}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
    {/if}
    <label>{$t("payoutWallet")}<input bind:value={s.wallet_address} placeholder="0x…" spellcheck="false" /></label>
    {#if injected()}<button class="ghost" onclick={useWallet}>{$t("useWallet")}</button>{/if}
    <h2 class="sub">{$t("shopPage")}</h2>
    <label>{$t("logo")}<input type="file" accept="image/*" onchange={onLogo} /></label>
    {#if s.logo}<img class="logo" src={s.logo} alt="" />{/if}
    <label>{$t("banner")}<input type="file" accept="image/*" onchange={onBanner} /></label>
    <p class="muted small">{$t("bannerHelp")}</p>
    {#if s.banner}<img class="bannerprev" src={s.banner} alt="" /><button class="link danger" onclick={() => (s.banner = "")}>{$t("delete")}</button>{/if}
    <label>{$t("tagline")}<input bind:value={s.tagline} maxlength="120" placeholder={$t("taglinePh")} /></label>
    <label>{$t("location")}<input bind:value={s.location} maxlength="80" placeholder="Terrebonne, Québec" /></label>
    <label>{$t("sections")}<textarea bind:value={sectionsText} rows="4" placeholder={$t("sectionsPh")}></textarea></label>
    <p class="muted small">{$t("sectionsHelp")}</p>
    <h2 class="sub">{$t("discountCodes")}</h2>
    <p class="muted small">{$t("discountHelp")}</p>
    {#each discs as d, i}
      <div class="row disc">
        <input aria-label={$t("discountCode")} bind:value={d.code} maxlength="20" placeholder="WELCOME10" spellcheck="false" style="text-transform:uppercase" />
        <input aria-label={$t("percentOff")} bind:value={d.percent} inputmode="numeric" maxlength="2" placeholder="10" /><span>% {$t("off")}</span>
        <button class="link danger" onclick={() => discs.splice(i, 1)}>{$t("remove")}</button>
      </div>
    {/each}
    {#if discs.length < 10}<button class="ghost" onclick={() => discs.push({ code: "", percent: "10" })}>+ {$t("addCode")}</button>{/if}
    <label>{$t("announcement")}<textarea bind:value={s.announcement} rows="2" maxlength="2000"></textarea></label>
    <label>{$t("policies")}<textarea bind:value={s.policies} rows="4" maxlength="5000" placeholder={$t("policiesPh")}></textarea></label>
    <div class="row savebar">
      {#if storeMissing}<span class="small muted miss">{storeMissing}</span>{/if}
      <button class="btn" onclick={saveStore} disabled={busy || !storeValid}>{busy ? $t("saving") : store ? $t("save") : $t("create")}</button>
      {#if okMsg}<span class="okm">✓ {okMsg}</span>{/if}
    </div>
    {#if msg}<p class="err">{msg}</p>{/if}
  </div>
  <ShopPreview {s} sections={[...new Set(sectionsText.split("\n").map(x => x.trim()).filter(Boolean))].slice(0, 20)} {products} />
  </div>
{:else}
  <div class="head">
    {#if store.value.logo}<img class="logo" src={store.value.logo} alt="" />{/if}
    <div><h1>{store.value.name}</h1><p class="muted">{store.value.description}</p>
      <p class="small muted">{$t("payTo")}:
        {[store.value.card_link ? $t("mCard") : "", store.value.paypal_me ? $t("mPaypal") : "", store.value.pickup ? $t("mCash") : "", store.value.wallet_address ? $t("mHot") : ""].filter(Boolean).join(" · ")}
        {#if store.value.currency}({store.value.currency}){/if}</p></div>
    <button class="ghost" onclick={editShop}>✎ {$t("editShop")}</button>
  </div>

  <div class="cols">
    <div class="panel">
      <h2>{editingProduct ? $t("editProduct") : $t("addProduct")}</h2>
      {#if !editingProduct}
        <div class="kind" role="radiogroup">
          <label><input type="radio" bind:group={kind} value="physical" /> {$t("kindPhysical")}</label>
          <label><input type="radio" bind:group={kind} value="digital" /> {$t("kindDigital")}</label>
        </div>
      {/if}
      <label>{$t("title")}<input bind:value={p.title} maxlength="120" /></label>
      <label>{$t("description")}<textarea bind:value={p.description} rows="4" maxlength="5000"></textarea></label>
      <div class="two">
        {#if takesFiat}<label>{$t("priceFiat")} ({store.value.currency})<input bind:value={p.price_fiat} inputmode="decimal" placeholder="25.00" /></label>{/if}
        {#if takesHot}<label>{takesFiat ? $t("priceHotOpt") : $t("price")}<input bind:value={p.price_hot} inputmode="decimal" placeholder="1200" /></label>{/if}
      </div>
      <label>{$t("category")}<select bind:value={p.category}>{#each cats as c}<option value={c}>{$t(c)}</option>{/each}</select></label>
      {#if store.value.sections?.length}
        <label>{$t("section")}<select bind:value={p.section}><option value="">—</option>{#each store.value.sections as sec}<option value={sec}>{sec}</option>{/each}</select></label>
      {/if}
      <label>{$t("cover")}<input type="file" accept="image/*" onchange={onCover} /></label>
      {#if p.cover_image}<img class="pthumb" src={p.cover_image} alt="" />{/if}
      <label>{$t("morePhotos")} ({p.images.length}/4)<input type="file" accept="image/*" multiple onchange={onPhotos} disabled={p.images.length >= 4} /></label>
      {#if p.images.length}
        <div class="photos">
          {#each p.images as img, i}
            <div class="ph"><img src={img} alt="" /><button class="x" aria-label={$t("delete")} onclick={() => (p.images = p.images.filter((_, j) => j !== i))}>×</button></div>
          {/each}
        </div>
      {/if}
      <fieldset class="opts">
        <legend>{$t("options")}</legend>
        <p class="muted small">{$t("optionsHelp")}</p>
        {#each opts as o, i}
          <div class="two">
            <input bind:value={o.name} maxlength="40" placeholder={i === 0 ? $t("optNamePh1") : $t("optNamePh2")} aria-label={$t("optName")} />
            <input bind:value={o.values} placeholder={i === 0 ? "40 cm, 45 cm, 50 cm" : $t("optValsPh2")} aria-label={$t("optValues")} />
          </div>
        {/each}
      </fieldset>
      <label class="check"><input type="checkbox" bind:checked={p.featured} /> {$t("featuredLabel")}</label>
      {#if kind === "digital"}
        <label>{$t("file")}<input type="file" onchange={e => (pFile = (e.target as HTMLInputElement).files?.[0] ?? null)} /></label>
      {:else}
        <div class="two">
          {#if takesFiat}<label>{$t("shippingFiat")}<input bind:value={ship.shipping_fiat} inputmode="decimal" placeholder="0" /></label>{/if}
          {#if takesHot}<label>{$t("shipping")}<input bind:value={ship.shipping_hot} inputmode="decimal" placeholder="0" /></label>{/if}
          <label>{$t("stock")}<input bind:value={ship.stock} inputmode="numeric" placeholder="10" /></label>
        </div>
        <label>{$t("shipsTo")}<input bind:value={ship.ships_to} placeholder="TR, DE, US" /></label>
        <label>{$t("processing")}<input bind:value={ship.processing_days} inputmode="numeric" placeholder="3" /></label>
      {/if}
      <div class="row">
        <button class="btn" onclick={addProduct} disabled={busy || !productValid}>{busy ? $t("saving") : editingProduct ? $t("save") : $t("publish")}</button>
        {#if editingProduct}<button class="ghost" onclick={cancelEdit}>{$t("back")}</button>{/if}
      </div>
      {#if msg}<p class="err">{msg}</p>{/if}
    </div>
    <div>
      <h2>{$t("yourProducts")}</h2>
      {#if !products.length}<p class="muted">{$t("none")}</p>{/if}
      {#each shown as pr (pr.key)}
        <div class="item">
          <div class="thumb"><Cover src={pr.value.cover_image} category={pr.value.category} title={pr.value.title} /></div>
          <div class="grow">
            <b>{#if pr.value.featured}★ {/if}{pr.value.title}</b>{#if pr.value.section}<span class="small muted">{pr.value.section}</span>{/if}<div>{[pr.value.price_fiat ? `${pr.value.price_fiat} ${store.value.currency}` : "", pr.value.price_hot ? `${pr.value.price_hot} HOT` : ""].filter(Boolean).join(" · ")}</div>
            {#if isPhysical(pr.value)}
              <div class="small muted">{$t("shipFile")}{#if pr.value.stock != null} · {pr.value.stock === 0 ? $t("soldOut") : fill($t("left"), pr.value.stock)}{/if}</div>
            {:else if files[pr.key]}<div class="small ok">{$t("fileAttached")}: {files[pr.key]!.file_name} ({fmtSize(files[pr.key]!.size)})</div>
            {:else}<div class="small err">{$t("noFile")}</div>{/if}
            <div class="row small">
              <button class="link" onclick={() => editProduct(pr)}>{$t("edit")}</button>
              {#if !isPhysical(pr.value)}<label class="filebtn">{$t("replaceFile")}<input type="file" onchange={e => replaceFile(pr, e)} /></label>{/if}
              <button class="link danger" onclick={() => remove(pr)}>{$t("delete")}</button>
            </div>
          </div>
        </div>
      {/each}
    </div>
  </div>
  <ImportProducts {api} {store} done={load} />
{/if}

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; border: 1px solid var(--line); border-radius: 18px; padding: 22px; align-content: start; }
  .savebar { position: sticky; bottom: 0; background: var(--bg, #fff); padding: 12px 0 4px; border-top: 1px solid var(--line); z-index: 2; }
  .okm { color: #2f7d5b; font-weight: 600; }
  .miss { flex-basis: 100%; }
  .editcols { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 28px; align-items: start; }
  @media (max-width: 960px) { .editcols { grid-template-columns: 1fr; } }
  .disc { align-items: center; gap: 8px; } .disc input:first-child { flex: 1; } .disc input:nth-child(2) { width: 64px; }
  .head { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin-bottom: 22px; }
  .head > div { flex: 1; }
  .logo { width: 84px; height: 84px; border-radius: 50%; object-fit: cover; }
  .bannerprev { width: 100%; aspect-ratio: 4 / 1; object-fit: cover; border-radius: 12px; }
  .pthumb { width: 96px; height: 96px; object-fit: cover; border-radius: 10px; }
  .photos { display: flex; gap: 8px; flex-wrap: wrap; }
  .ph { position: relative; }
  .ph img { width: 72px; height: 72px; object-fit: cover; border-radius: 10px; display: block; }
  .ph .x { position: absolute; top: -6px; right: -6px; width: 22px; height: 22px; border-radius: 50%; border: 0; background: #111; color: #fff; cursor: pointer; line-height: 1; }
  .opts { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px 12px; display: grid; gap: 8px; }
  .opts legend { font-weight: 600; padding: 0 4px; }
  .check { display: flex; gap: 8px; align-items: center; font-weight: 600; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 28px; }
  @media (max-width: 860px) { .cols { grid-template-columns: 1fr; } }
  .kind { display: flex; gap: 18px; flex-wrap: wrap; }
  .kind label { display: flex; gap: 6px; align-items: center; font-weight: 600; }
  .sub { font-size: 18px; margin: 8px 0 0; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .item { display: flex; gap: 14px; padding: 12px 0; border-bottom: 1px solid var(--line); }
  .thumb { width: 76px; flex: none; border-radius: 10px; overflow: hidden; }
  .grow { flex: 1; display: grid; gap: 2px; }
  .row { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
  .filebtn { color: var(--blue); cursor: pointer; font-weight: 600; }
  .filebtn input { display: none; }
  .ok { color: #2f7d5b; }
  code { overflow-wrap: anywhere; }
</style>
