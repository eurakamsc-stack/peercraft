<script lang="ts">
  // First-run setup: shop, getting paid, shipping, then the first listing (lib/setup.ts).
  // Shown on the dashboard while the seller has no shop, and from the dashboard card until the
  // three steps are done. Each step saves at once, so leaving half-way loses nothing.
  import { CURRENCIES, item, sameHash, type Api, type Item, type Store } from "../lib/api";
  import { fill, lang, t } from "../lib/i18n";
  import { imageToDataUrl } from "../lib/files";
  import { childStrict, publicText, textTopics } from "../lib/safety";
  import { takenBy } from "../lib/shopname";
  import { countryName, readCountries } from "../lib/countries";
  import { sitePayLink, isSitePayLink } from "../lib/stripeconnect";
  import { addShipProfile, hasPay, setup, shipProfiles, stepsDone, stepsReal } from "../lib/setup";
  import StripeConnect from "./StripeConnect.svelte";

  type Go = "shop" | "import" | "fin-pay" | "dash";
  let { api, go, done = () => {} }: { api: Api; go: (v: Go) => void; done?: () => void } = $props();

  let store = $state<Item<Store> | null>(null);
  let step = $state(0);
  let loaded = $state(false);
  let busy = $state(false);
  let msg = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ? ((await api.getStore(mine[0].hash)) ?? mine[0]) : null;
  }
  load().then(() => {
    const d = stepsDone(store?.value, $setup);
    step = !store ? 0 : !d[1] ? 2 : !d[2] ? 3 : 4;
    if (store) { paypal = store.value.paypal_me ?? ""; pickup = store.value.pickup ?? ""; ways = { card: !!store.value.card_link, paypal: !!paypal, pickup: !!pickup, tr: false }; }
    loaded = true;
  });

  const steps = ["suS1", "suS2", "suS3", "suS4"] as const;
  let real = $derived(stepsReal(store?.value, $setup));

  // Step 1: the shop.
  let name = $state(""), currency = $state("USD"), place = $state(""), logo = $state(""), rulesOk = $state(false);
  try { const d = JSON.parse(localStorage.getItem("peercraft.shopDraft") || "null"); if (d?.s?.name) { name = d.s.name; currency = d.s.currency || "USD"; place = d.s.location ?? ""; logo = d.s.logo ?? ""; } } catch {}
  if ($lang === "tr" && !localStorage.getItem("peercraft.shopDraft")) currency = "TRY";
  async function onLogo(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) logo = await imageToDataUrl(f, 300).catch(() => ""); }
  async function createShop() {
    msg = "";
    if (!rulesOk) { msg = $t("sfRulesNeed"); return; }
    const v: Store = { name: name.trim().slice(0, 80), description: "", wallet_address: "", logo, currency, card_link: "", paypal_me: "", banner: "", tagline: "",
      location: place.trim().slice(0, 80), announcement: "", policies: "", sections: [], pickup: "", discounts: [], sale_percent: 0, sale_until: 0, sale_from: 0,
      sale_countries: [], vacation: false, vacation_note: "" };
    const text = publicText(v as unknown as Record<string, unknown>);
    if (childStrict(text)) { msg = $t("sfChild"); return; }
    if (textTopics(text).length && !confirm(fill($t("sfAsk"), $t("sfTopics")))) return;
    busy = true;
    try {
      const other = await takenBy(api, v.name);
      if (other) { msg = fill($t("nameTaken"), other.value.name); return; }
      await api.createStore(v);
      try { localStorage.removeItem("peercraft.shopDraft"); } catch {}
      await load(); done(); step = 2;
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  // Step 2: getting paid.
  let ways = $state({ card: false, paypal: false, pickup: false, tr: false });
  let paypal = $state(""), pickup = $state("");
  async function writeStore(change: (old: Store) => Store) {
    if (!store) return;
    const latest = await api.latestStoreRecord(store.hash), old = (latest ? item<Store>(latest)?.value : null) ?? store.value;
    const v = change({ ...old, currency: old.currency || "USD" });
    await api.updateStore(store.hash, latest?.signed_action.hashed.hash ?? store.hash, v);
    store = { ...store, value: v };
  }
  async function cardLink(on: boolean) {
    if (!store) return;
    const key = store.key;
    await writeStore(o => ({ ...o, card_link: on ? o.card_link || sitePayLink(key) : isSitePayLink(o.card_link) ? "" : o.card_link }));
  }
  async function savePay() {
    msg = ""; busy = true;
    try {
      const pp = ways.paypal ? paypal.trim().replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/.*$/, "") : "";
      const pu = ways.pickup ? pickup.trim().slice(0, 200) : "";
      if ((store?.value.paypal_me ?? "") !== pp || (store?.value.pickup ?? "") !== pu) await writeStore(o => ({ ...o, paypal_me: pp, pickup: pu }));
      if (!hasPay(store?.value)) setup.update(s => ({ ...s, pay: "later" })); else setup.update(s => ({ ...s, pay: undefined }));
      step = 3;
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }
  let payReady = $derived([store?.value.card_link && $t("su2Card"), ways.paypal && paypal.trim() && "PayPal", ways.pickup && pickup.trim() && $t("su2Pickup")].filter(Boolean) as string[]);

  // Step 3: shipping.
  const had = shipProfiles()[0];
  let how = $state<"" | "digital" | "ship">(had ? "ship" : $setup.ship === "digital" ? "digital" : "");
  let price = $state(had?.shipping_fiat ?? ""), free = $state(had ? Number(had.shipping_fiat || 0) === 0 : false);
  let countries = $state(had?.ships_to ?? ""), days = $state(had?.processing_days ?? "3");
  let shipOk = $derived(how === "digital" || (how === "ship" && (free || /^\d+(\.\d{1,2})?$/.test(price.trim())) && /^\d{1,2}$/.test(days.trim())));
  function saveShip() {
    if (how === "ship") {
      addShipProfile({ name: had?.name ?? $t("su3Name"), shipping_fiat: free ? "0" : price.trim(), shipping_hot: "0",
        ships_to: readCountries(countries).join(", "), processing_days: days.trim() || "3" });
      setup.update(s => ({ ...s, ship: undefined }));
    } else setup.update(s => ({ ...s, ship: "digital" }));
    step = 4;
  }
  function skip(which: "pay" | "ship") { setup.update(s => ({ ...s, [which]: which === "pay" ? "later" : "later" })); step = which === "pay" ? 3 : 4; }
  function leave() { setup.update(s => ({ ...s, closed: true })); go("dash"); }
  function finish(v: Go) { setup.update(s => ({ ...s, finished: real[1] && real[2] })); if (v === "shop") sessionStorage.setItem("peercraft.newListing", "1"); go(v); }

  let left = $derived([!real[1] && $t("suS2"), !real[2] && $t("suS3")].filter(Boolean).join(", "));
  // Where the bar stands: the step shown, out of the three before selling.
  let bar = $derived(step <= 1 ? 0 : step >= 4 ? 100 : Math.round(((step - 1) / 3) * 100));
</script>

{#if loaded}
<section class="su">
  <header class="top">
    <div class="steps" aria-label={fill($t("suStep"), Math.max(1, Math.min(step, 4)), 4)}>
      {#each steps as k, i}
        {@const n = i + 1}
        <div class="st" class:on={step === n || (step === 0 && n === 1)} class:ok={n < 4 && (n === 1 ? real[0] : step > n)}>
          <span class="dot">{#if n < 4 && (n === 1 ? real[0] : step > n)}✓{:else}{n}{/if}</span><span class="lb">{$t(k)}</span>
        </div>
        {#if i < 3}<span class="ln" class:ok={step > n}></span>{/if}
      {/each}
    </div>
    {#if store}<button class="link later" onclick={leave}>{$t("suLater")}</button>{/if}
  </header>
  <div class="bar" aria-hidden="true"><span style={`width:${bar}%`}></span></div>

  <div class="card">
  {#if step === 0}
    <p class="kick">{$t("suMins")}</p>
    <h1>{$t("suTitle")}</h1>
    <p class="lead">{$t("suIntro")}</p>
    <ol class="plan">
      <li><span class="num">1</span><div><b>{$t("su1H")}</b><span class="muted">{$t("su1Name")} · {$t("su1Cur")} · {$t("su1Logo")}</span></div></li>
      <li><span class="num">2</span><div><b>{$t("su2H")}</b><span class="muted">{$t("su2Card")} · PayPal · {$t("su2Pickup")}</span></div></li>
      <li><span class="num">3</span><div><b>{$t("su3H")}</b><span class="muted">{$t("su3Price")} · {$t("su3Countries")}</span></div></li>
    </ol>
    <div class="act"><button class="btn" onclick={() => (step = 1)}>{$t("suStart")} →</button></div>

  {:else if step === 1}
    <p class="kick">{fill($t("suStep"), 1, 3)}</p>
    <h1>{$t("su1H")}</h1>
    <p class="lead">{$t("su1P")}</p>
    <label>{$t("su1Name")}<input bind:value={name} maxlength="80" placeholder={$t("su1NamePh")} /></label>
    <div class="two">
      <label>{$t("su1Cur")}<select bind:value={currency}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select><span class="hint">{$t("su1CurP")}</span></label>
      <label>{$t("su1Where")}<input bind:value={place} maxlength="80" placeholder="Terrebonne, Québec" /></label>
    </div>
    <div class="logo">
      <span class="lbox">{#if logo}<img src={logo} alt="" />{:else}{(name.trim() || "?").charAt(0).toUpperCase()}{/if}</span>
      <label>{$t("su1Logo")}<input type="file" accept="image/*" onchange={onLogo} /><span class="hint">{$t("su1LogoP")}</span></label>
    </div>
    <label class="check"><input type="checkbox" bind:checked={rulesOk} /> <span>{$t("sfRules")} (<a href="https://peer-craft.com/prohibited/" target="_blank" rel="noopener">{$t("sfRulesLink")}</a>)</span></label>
    {#if msg}<p class="err">{msg}</p>{/if}
    <div class="act">
      <button class="ghost" onclick={() => (step = 0)}>{$t("suBack")}</button>
      <button class="btn" onclick={createShop} disabled={busy || !name.trim()}>{busy ? $t("saving") : $t("suNext")}</button>
    </div>

  {:else if step === 2}
    <p class="kick">{fill($t("suStep"), 2, 3)}</p>
    <h1>{$t("su2H")}</h1>
    <p class="lead">{$t("su2P")}</p>
    <div class="ways">
      <div class="way" class:sel={ways.card}>
        <label class="wh"><input type="checkbox" bind:checked={ways.card} /><span class="ic">💳</span><span><b>{$t("su2Card")}</b><span class="muted">{$t("su2CardP")}</span></span></label>
        {#if ways.card && store}<div class="wb"><StripeConnect storeId={store.key} hasLink={!!store.value.card_link} {cardLink} /></div>{/if}
      </div>
      <div class="way" class:sel={ways.paypal}>
        <label class="wh"><input type="checkbox" bind:checked={ways.paypal} /><span class="ic">🅿️</span><span><b>{$t("su2Paypal")}</b><span class="muted">{$t("su2PaypalP")}</span></span></label>
        {#if ways.paypal}<div class="wb"><input bind:value={paypal} placeholder={$t("su2PaypalPh")} spellcheck="false" aria-label="PayPal.me" /></div>{/if}
      </div>
      <div class="way" class:sel={ways.pickup}>
        <label class="wh"><input type="checkbox" bind:checked={ways.pickup} /><span class="ic">🤝</span><span><b>{$t("su2Pickup")}</b><span class="muted">{$t("su2PickupP")}</span></span></label>
        {#if ways.pickup}<div class="wb"><input bind:value={pickup} maxlength="200" placeholder={$t("su2PickupPh")} aria-label={$t("su2Pickup")} /></div>{/if}
      </div>
      <div class="way" class:sel={ways.tr}>
        <label class="wh"><input type="checkbox" bind:checked={ways.tr} /><span class="ic">🇹🇷</span><span><b>{$t("su2Tr")}</b><span class="muted">{$t("su2TrP")}</span></span></label>
        {#if ways.tr}<div class="wb"><button class="ghost" onclick={() => { setup.update(s => ({ ...s, closed: true })); go("fin-pay"); }}>{$t("su2TrGo")} →</button></div>{/if}
      </div>
    </div>
    <p class="safe">🔒 {$t("su2Safe")}</p>
    {#if payReady.length}<p class="ready">✓ {fill($t("su2Have"), payReady.join(", "))}</p>{:else}<p class="note">{$t("su2None")}</p>{/if}
    {#if msg}<p class="err">{msg}</p>{/if}
    <div class="act">
      <button class="link" onclick={() => skip("pay")}>{$t("suSkip")}</button>
      <button class="btn" onclick={savePay} disabled={busy || (ways.paypal && !paypal.trim()) || (ways.pickup && !pickup.trim())}>{busy ? $t("saving") : $t("suNext")}</button>
    </div>

  {:else if step === 3}
    <p class="kick">{fill($t("suStep"), 3, 3)}</p>
    <h1>{$t("su3H")}</h1>
    <p class="lead">{$t("su3P")}</p>
    <div class="ways">
      <div class="way" class:sel={how === "ship"}>
        <label class="wh"><input type="radio" name="how" value="ship" bind:group={how} /><span class="ic">📦</span><span><b>{$t("su3Ship")}</b></span></label>
        {#if how === "ship"}
          <div class="wb grid">
            <label>{$t("su3Price")}<span class="money"><input bind:value={price} inputmode="decimal" maxlength="9" placeholder="8.50" disabled={free} /><span>{store?.value.currency ?? ""}</span></span></label>
            <label>{$t("su3Days")}<input bind:value={days} inputmode="numeric" maxlength="2" /></label>
            <label class="check wide"><input type="checkbox" bind:checked={free} /> <span>{$t("su3Free")}</span></label>
            <label class="wide">{$t("su3Countries")}<input bind:value={countries} placeholder={$t("su3CountriesPh")} spellcheck="false" />
              <span class="hint">{readCountries(countries).map(countryName).join(", ") || $t("su3World")}</span></label>
          </div>
        {/if}
      </div>
      <div class="way" class:sel={how === "digital"}>
        <label class="wh"><input type="radio" name="how" value="digital" bind:group={how} /><span class="ic">⬇️</span><span><b>{$t("su3Digital")}</b><span class="muted">{$t("su3DigitalP")}</span></span></label>
      </div>
    </div>
    <div class="act">
      <button class="ghost" onclick={() => (step = 2)}>{$t("suBack")}</button>
      <button class="link" onclick={() => skip("ship")}>{$t("suSkip")}</button>
      <button class="btn" onclick={saveShip} disabled={!shipOk}>{$t("suNext")}</button>
    </div>

  {:else}
    <div class="party" aria-hidden="true">🎉</div>
    <h1>{$t("su4H")}</h1>
    <p class="lead">{$t("su4P")}</p>
    <ul class="sum">
      <li class:ok={real[0]}><span>{real[0] ? "✓" : "○"}</span>{$t("suS1")}: <b>{store?.value.name}</b></li>
      <li class:ok={real[1]}><span>{real[1] ? "✓" : "○"}</span>{$t("suS2")}{#if payReady.length}: <b>{payReady.join(", ")}</b>{/if}</li>
      <li class:ok={real[2]}><span>{real[2] ? "✓" : "○"}</span>{$t("suS3")}{#if $setup.ship === "digital"}: <b>{$t("su3Digital")}</b>{:else if shipProfiles()[0]}: <b>{Number(shipProfiles()[0].shipping_fiat || 0) ? `${shipProfiles()[0].shipping_fiat} ${store?.value.currency ?? ""}` : $t("su3Free")}</b>{/if}</li>
    </ul>
    {#if left}<p class="note">{fill($t("su4Left"), left)}</p>{/if}
    <div class="act col">
      <button class="btn" onclick={() => finish("shop")}>＋ {$t("su4Add")}</button>
      <button class="ghost" onclick={() => finish("import")}>{$t("su4Import")}</button>
      <button class="link" onclick={() => finish("dash")}>{$t("su4Dash")}</button>
    </div>
  {/if}
  </div>
</section>
{/if}

<style>
  .su { max-width: 760px; margin: 8px auto 40px; }
  .top { display: flex; align-items: center; gap: 16px; }
  .steps { display: flex; align-items: center; gap: 8px; flex: 1; }
  .st { display: flex; align-items: center; gap: 8px; color: var(--soft); font-weight: 600; font-size: 14px; white-space: nowrap; }
  .st .dot { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; border: 2px solid var(--line); background: var(--bg); font-size: 14px; }
  .st.on { color: var(--ink); } .st.on .dot { border-color: var(--ink); background: var(--ink); color: var(--bg); }
  .st.ok .dot { border-color: var(--ok); background: var(--ok); color: #fff; } .st.ok { color: var(--ink); }
  .ln { flex: 1; height: 2px; background: var(--line); min-width: 16px; } .ln.ok { background: var(--ok); }
  .later { white-space: nowrap; }
  .bar { height: 6px; border-radius: 6px; background: var(--card); margin: 16px 0 22px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand); border-radius: 6px; transition: width .4s ease; }
  .card { border: 1px solid var(--line); border-radius: 20px; padding: 32px 36px; background: var(--bg); display: grid; gap: 16px; }
  .kick { margin: 0; color: var(--brand); font-weight: 700; font-size: 14px; letter-spacing: .02em; text-transform: uppercase; }
  h1 { margin: 0; }
  .lead { margin: 0; color: var(--soft); font-size: 17px; }
  .plan { list-style: none; padding: 0; margin: 4px 0 0; display: grid; gap: 10px; }
  .plan li { display: flex; gap: 14px; align-items: center; padding: 14px 16px; border-radius: 14px; background: var(--card); }
  .plan li div { display: grid; } .plan .muted { font-size: 14px; }
  .num { width: 34px; height: 34px; border-radius: 50%; background: var(--ink); color: var(--bg); display: grid; place-items: center; font-weight: 700; flex: none; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .hint { font-weight: 400; font-size: 13px; color: var(--soft); }
  .logo { display: flex; gap: 16px; align-items: center; }
  .lbox { width: 72px; height: 72px; border-radius: 16px; background: var(--card); display: grid; place-items: center; font-size: 30px; font-weight: 700; flex: none; overflow: hidden; }
  .lbox img { width: 100%; height: 100%; object-fit: cover; }
  .logo label { flex: 1; }
  .check { display: flex; gap: 10px; align-items: flex-start; font-weight: 500; }
  .check input { margin-top: 5px; }
  .ways { display: grid; gap: 10px; }
  .way { border: 1.5px solid var(--line); border-radius: 14px; }
  .way.sel { border-color: var(--ink); }
  .wh { display: flex; gap: 12px; align-items: flex-start; padding: 14px 16px; cursor: pointer; font-weight: 400; }
  .wh input { margin-top: 6px; flex: none; width: auto; }
  .wh > span:last-child { display: grid; gap: 2px; } .wh .muted { font-size: 14px; }
  .ic { font-size: 22px; line-height: 1.2; flex: none; }
  .wb { padding: 0 16px 16px 66px; }
  .wb.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .wide { grid-column: 1 / -1; }
  .money { display: flex; align-items: center; gap: 8px; } .money span { font-weight: 600; color: var(--soft); }
  .ready { margin: 0; color: var(--oktx); background: var(--okbg); padding: 10px 14px; border-radius: 12px; font-weight: 600; }
  .safe { margin: 0; font-size: 14px; color: var(--soft); }
  .note { margin: 0; background: var(--warnbg); padding: 10px 14px; border-radius: 12px; font-size: 15px; }
  .act { display: flex; gap: 12px; justify-content: flex-end; align-items: center; margin-top: 6px; flex-wrap: wrap; }
  .act .btn { min-width: 200px; }
  .act.col { flex-direction: column; align-items: stretch; } .act.col .btn, .act.col .ghost { min-height: 50px; }
  .party { font-size: 48px; line-height: 1; }
  .sum { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .sum li { display: flex; gap: 10px; padding: 12px 14px; border-radius: 12px; background: var(--card); color: var(--soft); }
  .sum li.ok { color: var(--ink); } .sum li span { font-weight: 700; width: 18px; } .sum li.ok span { color: var(--ok); }
  @media (max-width: 760px) { .lb { display: none; } .two, .wb.grid { grid-template-columns: 1fr; } .card { padding: 22px; } .wb { padding-left: 16px; } }
</style>
