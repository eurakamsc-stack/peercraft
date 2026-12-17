<script lang="ts">
  import { CURRENCIES, DIGITAL_CATEGORIES, PHYSICAL_CATEGORIES, isPhysical, sameHash, type Api, type FileInfo, type Item, type Product, type Store } from "../lib/api";
  import { connectWallet, injected, isAddress } from "../lib/eth";
  import { fmtSize, imageToDataUrl, readFile } from "../lib/files";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import ImportProducts from "./ImportProducts.svelte";

  let { api, filter = "" }: { api: Api; filter?: string } = $props();

  let store = $state<Item<Store> | null>(null);
  let loaded = $state(false);
  let products: Item<Product>[] = $state([]);
  let shown = $derived(filter.trim() ? products.filter(p => (p.value.title + " " + p.value.description).toLowerCase().includes(filter.trim().toLowerCase())) : products);
  let files: Record<string, FileInfo | null> = $state({});
  let editing = $state(false);
  let s = $state({ name: "", description: "", wallet_address: "", logo: "", currency: "USD", card_link: "", paypal_me: "" });
  let p = $state({ title: "", description: "", price_hot: "", price_fiat: "", category: "templates", cover_image: "" });
  let kind = $state<"digital" | "physical">("physical");
  let ship = $state({ shipping_hot: "0", shipping_fiat: "0", stock: "", ships_to: "", processing_days: "3" });
  let cats = $derived(kind === "physical" ? PHYSICAL_CATEGORIES : DIGITAL_CATEGORIES);
  $effect(() => { if (!(cats as readonly string[]).includes(p.category)) p.category = cats[0]; });
  let pFile: File | null = $state(null);
  let busy = $state(false);
  let msg = $state("");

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
  load();

  function startEdit() {
    s = { currency: "USD", card_link: "", paypal_me: "", ...store!.value };
    if (!s.currency) s.currency = "USD";
    editing = true;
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
    msg = ""; busy = true;
    try {
      const v = {
        ...s, wallet_address: s.wallet_address.trim(), card_link: s.card_link.trim(),
        paypal_me: s.paypal_me.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, ""),
      };
      if (!v.card_link && !v.paypal_me) v.currency = "";
      if (store) {
        const latest = await api.latestStoreRecord(store.hash);
        await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, v);
      } else {
        await api.createStore(v);
      }
      editing = false;
      await load();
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
      const created = await api.createProduct({
        ...p, price_hot: p.price_hot.trim(), price_fiat: takesFiat ? p.price_fiat.trim() : "", ...extra, store_hash: store!.hash,
      });
      if (kind === "digital" && pFile) await api.setFile(created.hash, await readFile(pFile));
      p = { title: "", description: "", price_hot: "", price_fiat: "", category: p.category, cover_image: "" };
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
    (s.wallet_address.trim() !== "" || s.card_link.trim() !== "" || s.paypal_me.trim() !== ""),
  );
  let takesFiat = $derived(!!store && (!!store.value.card_link || !!store.value.paypal_me));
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
    (kind === "digital" ? !!pFile : shipValid),
  );
</script>

{#if !loaded}
  <p class="muted">…</p>
{:else if !store || editing}
  <div class="panel">
    <h1>{store ? $t("editShop") : $t("openShop")}</h1>
    <label>{$t("shopName")}<input bind:value={s.name} maxlength="80" /></label>
    <label>{$t("shopDesc")}<textarea bind:value={s.description} rows="3" maxlength="2000"></textarea></label>
    <h2 class="sub">{$t("payTo")}</h2>
    <p class="muted small">{$t("payToNote")}</p>
    <label>{$t("cardLink")}<input bind:value={s.card_link} placeholder="https://buy.stripe.com/…" spellcheck="false" /></label>
    <label>{$t("paypalMe")}<input bind:value={s.paypal_me} placeholder="paypal.me/yourname" spellcheck="false" /></label>
    {#if s.card_link.trim() || s.paypal_me.trim()}
      <label>{$t("currency")}<select bind:value={s.currency}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
    {/if}
    <label>{$t("payoutWallet")}<input bind:value={s.wallet_address} placeholder="0x…" spellcheck="false" /></label>
    {#if injected()}<button class="ghost" onclick={useWallet}>{$t("useWallet")}</button>{/if}
    <label>{$t("logo")}<input type="file" accept="image/*" onchange={onLogo} /></label>
    {#if s.logo}<img class="logo" src={s.logo} alt="" />{/if}
    <div class="row">
      <button class="btn" onclick={saveStore} disabled={busy || !storeValid}>{busy ? $t("saving") : store ? $t("save") : $t("create")}</button>
      {#if editing}<button class="ghost" onclick={() => (editing = false)}>{$t("back")}</button>{/if}
    </div>
    {#if msg}<p class="err">{msg}</p>{/if}
  </div>
{:else}
  <div class="head">
    {#if store.value.logo}<img class="logo" src={store.value.logo} alt="" />{/if}
    <div><h1>{store.value.name}</h1><p class="muted">{store.value.description}</p>
      <p class="small muted">{$t("payTo")}:
        {[store.value.card_link ? $t("mCard") : "", store.value.paypal_me ? $t("mPaypal") : "", store.value.wallet_address ? $t("mHot") : ""].filter(Boolean).join(" · ")}
        {#if store.value.currency}({store.value.currency}){/if}</p></div>
    <button class="ghost" onclick={startEdit}>{$t("editShop")}</button>
  </div>

  <div class="cols">
    <div class="panel">
      <h2>{$t("addProduct")}</h2>
      <div class="kind" role="radiogroup">
        <label><input type="radio" bind:group={kind} value="physical" /> {$t("kindPhysical")}</label>
        <label><input type="radio" bind:group={kind} value="digital" /> {$t("kindDigital")}</label>
      </div>
      <label>{$t("title")}<input bind:value={p.title} maxlength="120" /></label>
      <label>{$t("description")}<textarea bind:value={p.description} rows="4" maxlength="5000"></textarea></label>
      <div class="two">
        {#if takesFiat}<label>{$t("priceFiat")} ({store.value.currency})<input bind:value={p.price_fiat} inputmode="decimal" placeholder="25.00" /></label>{/if}
        {#if takesHot}<label>{takesFiat ? $t("priceHotOpt") : $t("price")}<input bind:value={p.price_hot} inputmode="decimal" placeholder="1200" /></label>{/if}
      </div>
      <label>{$t("category")}<select bind:value={p.category}>{#each cats as c}<option value={c}>{$t(c)}</option>{/each}</select></label>
      <label>{$t("cover")}<input type="file" accept="image/*" onchange={onCover} /></label>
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
      <button class="btn" onclick={addProduct} disabled={busy || !productValid}>{busy ? $t("saving") : $t("publish")}</button>
      {#if msg}<p class="err">{msg}</p>{/if}
    </div>
    <div>
      <h2>{$t("yourProducts")}</h2>
      {#if !products.length}<p class="muted">{$t("none")}</p>{/if}
      {#each shown as pr (pr.key)}
        <div class="item">
          <div class="thumb"><Cover src={pr.value.cover_image} category={pr.value.category} title={pr.value.title} /></div>
          <div class="grow">
            <b>{pr.value.title}</b><div>{[pr.value.price_fiat ? `${pr.value.price_fiat} ${store.value.currency}` : "", pr.value.price_hot ? `${pr.value.price_hot} HOT` : ""].filter(Boolean).join(" · ")}</div>
            {#if isPhysical(pr.value)}
              <div class="small muted">{$t("shipFile")}{#if pr.value.stock != null} · {pr.value.stock === 0 ? $t("soldOut") : fill($t("left"), pr.value.stock)}{/if}</div>
            {:else if files[pr.key]}<div class="small ok">{$t("fileAttached")}: {files[pr.key]!.file_name} ({fmtSize(files[pr.key]!.size)})</div>
            {:else}<div class="small err">{$t("noFile")}</div>{/if}
            <div class="row small">
              {#if !isPhysical(pr.value)}<label class="filebtn">{$t("replaceFile")}<input type="file" onchange={e => replaceFile(pr, e)} /></label>{/if}
              <button class="link danger" onclick={() => remove(pr)}>{$t("delete")}</button>
            </div>
          </div>
        </div>
      {/each}
    </div>
  </div>
  <ImportProducts {api} storeHash={store.hash} done={load} />
{/if}

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; border: 1px solid var(--line); border-radius: 18px; padding: 22px; align-content: start; }
  .head { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin-bottom: 22px; }
  .head > div { flex: 1; }
  .logo { width: 84px; height: 84px; border-radius: 50%; object-fit: cover; }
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
