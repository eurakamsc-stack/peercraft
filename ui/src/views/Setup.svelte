<script lang="ts">
  import { SITE as SITE_URL } from "../lib/site";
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
  import { IYZI_LINK, isIyziLink, withIyzi } from "../lib/iyzico";
  import { b64 } from "../lib/api";
  import { addShipProfile, hasPay, removeShipProfile, setup, shipProfiles, stepsDone, stepsReal, type ShipProfile } from "../lib/setup";
  import StripeConnect from "./StripeConnect.svelte";
  import { registerShop } from "../lib/movekey";
  import PolicyTabs from "./PolicyTabs.svelte";
  import Backup from "./Backup.svelte";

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
    if (!store) setup.update(x => ({ ...x, started: true }));
    step = !store ? 0 : !d[1] ? 2 : !d[2] ? 3 : !d[3] ? 4 : 5;
    if (store) { about = store.value.description ?? ""; tagline = store.value.tagline ?? ""; policies = store.value.policies ?? ""; paypal = store.value.paypal_me ?? ""; pickup = store.value.pickup ?? ""; ways = { card: !!store.value.card_link && !isIyziLink(store.value.card_link), paypal: !!paypal, pickup: !!pickup, iyzi: isIyziLink(store.value.card_link) }; }
    loaded = true;
  });

  const steps = ["suS1", "suS1b", "suS2", "suS3", "suS4"] as const;
  let real = $derived(stepsReal(store?.value, $setup));

  // Step 1: the shop.
  let name = $state(""), currency = $state("USD"), place = $state(""), logo = $state(""), banner = $state(""), rulesOk = $state(false);
  try { const d = JSON.parse(localStorage.getItem("peercraft.shopDraft") || "null"); if (d?.s?.name) { name = d.s.name; currency = d.s.currency || "USD"; place = d.s.location ?? ""; logo = d.s.logo ?? ""; banner = d.s.banner ?? ""; } } catch {}
  if ($lang === "tr" && !localStorage.getItem("peercraft.shopDraft")) currency = "TRY";
  // French: Québec sellers get CAD, the others (France, Belgium…) EUR.
  if ($lang === "fr" && !localStorage.getItem("peercraft.shopDraft")) currency = /-CA$/i.test(navigator.language) ? "CAD" : "EUR";
  // Optional "can we write to you?" box on the first screen (web/src/helpme.js). Sent only when the
  // person types an address, ticks the box and presses the button; never blocks the wizard.
  let helpEmail = $state(""), helpOk = $state(false), helpBusy = $state(false), helpNote = $state("");
  let helpSent = $state(localStorage.getItem("peercraft.helpme") || "");
  async function sendHelp() {
    const e = helpEmail.trim();
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[A-Za-z]{2,}$/.test(e)) { helpNote = $t("suHelpBad"); return; }
    if (!helpOk) { helpNote = $t("suHelpTick"); return; }
    helpBusy = true; helpNote = "";
    const ua = navigator.userAgent, os = /Windows/.test(ua) ? "windows" : /Mac OS/.test(ua) ? "mac" : /Linux/.test(ua) ? "linux" : "";
    try {
      const r = await fetch(SITE_URL + "/api/helpme", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: e, lang: $lang, os }) });
      if (r.ok) { helpSent = e; localStorage.setItem("peercraft.helpme", e); } else helpNote = r.status === 400 ? $t("suHelpBad") : $t("suHelpFail");
    } catch { helpNote = $t("suHelpFail"); }
    helpBusy = false;
  }
  async function onLogo(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) logo = await imageToDataUrl(f, 300).catch(() => ""); }
  async function onBanner(e: Event) { const f = (e.target as HTMLInputElement).files?.[0]; if (f) banner = await imageToDataUrl(f, 1600).catch((err: any) => { msg = err?.message ?? ""; return ""; }); }
  async function createShop() {
    msg = "";
    if (!rulesOk) { msg = $t("sfRulesNeed"); return; }
    const v: Store = { name: name.trim().slice(0, 80), description: "", wallet_address: "", logo, currency, card_link: "", paypal_me: "", banner, tagline: "",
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
      // The site learns the new shop's key now (it can need a few minutes to see the shop), so
      // that "how buyers pay" two steps later can already talk to it. Not waited for.
      if (store) registerShop(api, store.hash, 8, 45_000).catch(() => {});
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  // Step 2: the shop's texts (all optional).
  let about = $state(""), tagline = $state(""), policies = $state("");
  async function saveTexts() {
    msg = "";
    const v = { description: about.trim().slice(0, 2000), tagline: tagline.trim().slice(0, 120), policies: policies.trim().slice(0, 5000) };
    const text = publicText(v as unknown as Record<string, unknown>);
    if (childStrict(text)) { msg = $t("sfChild"); return; }
    if (textTopics(text).length && !confirm(fill($t("sfAsk"), $t("sfTopics")))) return;
    busy = true;
    try {
      await writeStore(o => ({ ...o, ...v }));
      setup.update(s => ({ ...s, texts: v.description || v.policies ? undefined : "later" }));
      step = 3;
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }

  // Step 3: getting paid.
  let ways = $state({ card: false, paypal: false, pickup: false, iyzi: false });
  // One card way at a time: Stripe or iyzico.
  $effect(() => { if (ways.iyzi && ways.card) ways.card = false; });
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
      const me = b64(api.me()), iy = ways.iyzi, wasIy = isIyziLink(store?.value.card_link);
      if ((store?.value.paypal_me ?? "") !== pp || (store?.value.pickup ?? "") !== pu || iy !== wasIy)
        await writeStore(o => ({ ...o, paypal_me: pp, pickup: pu,
          ...(iy !== wasIy ? { card_link: iy ? IYZI_LINK : "", more: withIyzi((o as Store).more, iy, me) } : {}) }));
      if (!hasPay(store?.value)) setup.update(s => ({ ...s, pay: "later" })); else setup.update(s => ({ ...s, pay: undefined }));
      step = 4;
    } catch (e: any) { msg = e?.message ?? String(e); }
    finally { busy = false; }
  }
  let payReady = $derived([store?.value.card_link && !isIyziLink(store.value.card_link) && $t("su2Card"), (ways.iyzi || isIyziLink(store?.value.card_link)) && "iyzico", ways.paypal && paypal.trim() && "PayPal", ways.pickup && pickup.trim() && $t("su2Pickup")].filter(Boolean) as string[]);

  // Step 4: shipping.
  let profs = $state<ShipProfile[]>(shipProfiles());
  let how = $state<"" | "digital" | "ship">(shipProfiles().length ? "ship" : $setup.ship === "digital" ? "digital" : "");
  const blank = (): ShipProfile & { free: boolean; was: string } => ({ name: profs.length ? "" : $t("su3Name"), shipping_fiat: "", shipping_hot: "0", ships_to: "", processing_days: "3", free: false, was: "" });
  let ed = $state<(ShipProfile & { free: boolean; was: string }) | null>(null);
  $effect(() => { if (how === "ship" && !profs.length && !ed) ed = blank(); });
  let edOk = $derived(!!ed && !!ed.name.trim() && (ed.free || /^\d+(\.\d{1,2})?$/.test(ed.shipping_fiat.trim().replace(",", "."))) && /^\d{1,2}$/.test(ed.processing_days.trim()));
  function keepProfile() {
    if (!ed || !edOk) return;
    const e = ed;
    if (e.was && e.was !== e.name.trim()) removeShipProfile(e.was);
    addShipProfile({ name: e.name.trim().slice(0, 40), shipping_fiat: e.free ? "0" : e.shipping_fiat.trim().replace(",", "."), shipping_hot: "0",
      ships_to: readCountries(e.ships_to).join(", "), processing_days: e.processing_days.trim() || "3" });
    profs = shipProfiles(); ed = null;
  }
  const editProfile = (pr: ShipProfile) => (ed = { ...pr, free: Number(pr.shipping_fiat || 0) === 0, was: pr.name });
  function dropProfile(name: string) { removeShipProfile(name); profs = shipProfiles(); }
  const fee = (pr: ShipProfile) => (Number(pr.shipping_fiat || 0) ? `${pr.shipping_fiat} ${store?.value.currency ?? ""}` : $t("su3Free"));
  let shipOk = $derived(how === "digital" || (how === "ship" && profs.length > 0 && !ed));
  function saveShip() {
    if (how === "ship") setup.update(s => ({ ...s, ship: undefined }));
    else setup.update(s => ({ ...s, ship: "digital" }));
    step = 5;
  }
  function skip(which: "texts" | "pay" | "ship") { setup.update(s => ({ ...s, [which]: "later" })); step = { texts: 3, pay: 4, ship: 5 }[which]; }
  function leave() { setup.update(s => ({ ...s, closed: true })); go("dash"); }
  function finish(v: Go) { setup.update(s => ({ ...s, finished: real[2] && real[3] })); if (v === "shop") sessionStorage.setItem("peercraft.newListing", "1"); go(v); }

  let left = $derived([!real[1] && $t("suS1b"), !real[2] && $t("suS2"), !real[3] && $t("suS3")].filter(Boolean).join(", "));
  // Where the bar stands: the step shown, out of the three before selling.
  let bar = $derived(step <= 1 ? 0 : step >= 5 ? 100 : Math.round(((step - 1) / 4) * 100));
</script>

{#if loaded}
<section class="su">
  <header class="top">
    <div class="steps" aria-label={fill($t("suStep"), Math.max(1, Math.min(step, 5)), 5)}>
      {#each steps as k, i}
        {@const n = i + 1}
        <div class="st" class:on={step === n || (step === 0 && n === 1)} class:ok={n < 5 && (n === 1 ? real[0] : step > n)}>
          <span class="dot">{#if n < 5 && (n === 1 ? real[0] : step > n)}✓{:else}{n}{/if}</span><span class="lb">{$t(k)}</span>
        </div>
        {#if i < 4}<span class="ln" class:ok={step > n}></span>{/if}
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
      <li><span class="num">2</span><div><b>{$t("su5H")}</b><span class="muted">{$t("su5Tag")} · {$t("su5About")} · {$t("su5Rules")}</span></div></li>
      <li><span class="num">3</span><div><b>{$t("su2H")}</b><span class="muted">{$t("su2Card")} · PayPal · {$t("su2Pickup")}</span></div></li>
      <li><span class="num">4</span><div><b>{$t("su3H")}</b><span class="muted">{$t("su3Price")} · {$t("su3Countries")}</span></div></li>
    </ol>
    <div class="help">
      <div class="hh"><b>{$t("suHelpH")}</b><span class="opt">{$t("suHelpOpt")}</span></div>
      {#if helpSent}<p class="sent">✓ {fill($t("suHelpSent"), helpSent)}</p>
      {:else}
        <p class="muted">{$t("suHelpP")}</p>
        <div class="hrow"><input type="email" bind:value={helpEmail} placeholder="you@example.com" aria-label={$t("suHelpH")} maxlength="120" />
          <button class="ghost" disabled={busy || helpBusy || !helpEmail.trim()} onclick={sendHelp}>{$t("suHelpSend")}</button></div>
        <label class="check"><input type="checkbox" bind:checked={helpOk} /> <span>{$t("suHelpOk")}</span></label>
        {#if helpNote}<p class="hnote">{helpNote}</p>{/if}
      {/if}
    </div>
    <div class="act"><button class="btn" onclick={() => (step = 1)}>{$t("suStart")} →</button></div>
    <!-- A seller whose computer was changed or lost brings the shop back with the recovery key (lib/vault.ts)
         or a backup file; a browser shop moves to the app the same way. -->
    <details class="back"><summary>{$t("rkHaveKey")}</summary><Backup {api} {done} hasShop={false} /></details>

  {:else if step === 1}
    <p class="kick">{fill($t("suStep"), 1, 4)}</p>
    <h1>{$t("su1H")}</h1>
    <p class="lead">{$t("su1P")}</p>
    <div class="cols">
      <div class="form">
        <label>{$t("su1Name")}<input bind:value={name} maxlength="80" placeholder={$t("su1NamePh")} /></label>
        <div class="two">
          <label>{$t("su1Cur")}<select bind:value={currency}>{#each CURRENCIES as c}<option value={c}>{c}</option>{/each}</select></label>
          <label>{$t("su1Where")}<input bind:value={place} maxlength="80" placeholder={$t("su1WherePh")} /></label>
        </div>
        <div class="two">
          <div class="up"><b>{$t("su1Logo")}</b>
            <label class="drop sq">{#if logo}<img src={logo} alt="" />{:else}<span>＋</span><small>{$t("su1Pick")}</small>{/if}<input type="file" accept="image/*" onchange={onLogo} /></label>
            <span class="hint">{$t("su1LogoP")}</span></div>
          <div class="up"><b>{$t("su1Banner")}</b>
            <label class="drop wd">{#if banner}<img src={banner} alt="" />{:else}<span>＋</span><small>{$t("su1Pick")}</small>{/if}<input type="file" accept="image/*" onchange={onBanner} /></label>
            <span class="hint">{$t("su1BannerP")}</span></div>
        </div>
      </div>
      <aside class="prev" aria-label={$t("su1Prev")}>
        <span class="pt">{$t("su1Prev")}</span>
        <div class="pv">
          <div class="pb">{#if banner}<img src={banner} alt="" />{/if}</div>
          <div class="ph">
            <span class="pl">{#if logo}<img src={logo} alt="" />{:else}{(name.trim() || "?").charAt(0).toUpperCase()}{/if}</span>
            <div><b>{name.trim() || $t("su1NamePh")}</b><span class="muted">{place.trim() || "—"}</span></div>
          </div>
          <div class="pg"><i></i><i></i><i></i></div>
        </div>
      </aside>
    </div>
    <label class="check"><input type="checkbox" bind:checked={rulesOk} /> <span>{$t("sfRules")} (<a href={SITE_URL + "/prohibited/"} target="_blank" rel="noopener">{$t("sfRulesLink")}</a>)</span></label>
    {#if msg}<p class="err">{msg}</p>{/if}
    <div class="act">
      <button class="ghost" onclick={() => (step = 0)}>{$t("suBack")}</button>
      <button class="btn" onclick={createShop} disabled={busy || !name.trim()}>{busy ? $t("saving") : $t("suNext")}</button>
    </div>

  {:else if step === 2}
    <p class="kick">{fill($t("suStep"), 2, 4)}</p>
    <h1>{$t("su5H")}</h1>
    <p class="lead">{$t("su5P")}</p>
    <div class="cols">
      <div class="form">
        <label>{$t("su5Tag")}<input bind:value={tagline} maxlength="120" placeholder={$t("taglinePh")} /></label>
        <label>{$t("su5About")}<textarea bind:value={about} rows="7" maxlength="2000" placeholder={$t("su5AboutPh")}></textarea><span class="hint">{$t("su5AboutP")}</span></label>
      </div>
      <div class="form"><b class="fl">{$t("su5Rules")}</b><span class="hint">{$t("su5RulesP")}</span><PolicyTabs bind:value={policies} /></div>
    </div>
    {#if msg}<p class="err">{msg}</p>{/if}
    <div class="act">
      <button class="link" onclick={() => skip("texts")}>{$t("suSkip")}</button>
      <button class="btn" onclick={saveTexts} disabled={busy}>{busy ? $t("saving") : $t("suNext")}</button>
    </div>

  {:else if step === 3}
    <p class="kick">{fill($t("suStep"), 3, 4)}</p>
    <h1>{$t("su2H")}</h1>
    <p class="lead">{$t("su2P")}</p>
    <div class="ways g2">
      <div class="way" class:sel={ways.card}>
        <label class="wh"><input type="checkbox" bind:checked={ways.card} /><span class="ic">💳</span><span><b>{$t("su2Card")}</b><span class="muted">{$t("su2CardP")}</span></span></label>
        {#if ways.card && store}<div class="wb"><StripeConnect {api} storeId={store.key} hasLink={!!store.value.card_link} {cardLink} /></div>{/if}
      </div>
      <div class="way" class:sel={ways.paypal}>
        <label class="wh"><input type="checkbox" bind:checked={ways.paypal} /><span class="ic">🅿️</span><span><b>{$t("su2Paypal")}</b><span class="muted">{$t("su2PaypalP")}</span></span></label>
        {#if ways.paypal}<div class="wb"><input bind:value={paypal} placeholder={$t("su2PaypalPh")} spellcheck="false" aria-label="PayPal.me" /></div>{/if}
      </div>
      <div class="way" class:sel={ways.pickup}>
        <label class="wh"><input type="checkbox" bind:checked={ways.pickup} /><span class="ic">🤝</span><span><b>{$t("su2Pickup")}</b><span class="muted">{$t("su2PickupP")}</span></span></label>
        {#if ways.pickup}<div class="wb"><input bind:value={pickup} maxlength="200" placeholder={$t("su2PickupPh")} aria-label={$t("su2Pickup")} /></div>{/if}
      </div>
      <div class="way" class:sel={ways.iyzi}>
        <label class="wh"><input type="checkbox" bind:checked={ways.iyzi} /><span class="ic">🇹🇷</span><span><b>{$t("su2Iyzi")}</b><span class="muted">{$t("su2IyziP")}</span></span></label>
        {#if ways.iyzi}<div class="wb"><a class="ghost lk" href="https://www.iyzico.com/isim-icin/hesap-olustur" target="_blank" rel="noreferrer">{$t("su2IyziOpen")} ↗</a><p class="hint">{$t("su2IyziLater")}</p></div>{/if}
      </div>
    </div>
    <p class="safe">🔒 {$t("su2Safe")}</p>
    {#if payReady.length}<p class="ready">✓ {fill($t("su2Have"), payReady.join(", "))}</p>{:else}<p class="note">{$t("su2None")}</p>{/if}
    {#if msg}<p class="err">{msg}</p>{/if}
    <div class="act">
      <button class="link" onclick={() => skip("pay")}>{$t("suSkip")}</button>
      <button class="btn" onclick={savePay} disabled={busy || (ways.paypal && !paypal.trim()) || (ways.pickup && !pickup.trim())}>{busy ? $t("saving") : $t("suNext")}</button>
    </div>

  {:else if step === 4}
    <p class="kick">{fill($t("suStep"), 4, 4)}</p>
    <h1>{$t("su3H")}</h1>
    <p class="lead">{$t("su3P")}</p>
    <div class="ways">
      <div class="way" class:sel={how === "ship"}>
        <label class="wh"><input type="radio" name="how" value="ship" bind:group={how} /><span class="ic">📦</span><span><b>{$t("su3Ship")}</b></span></label>
        {#if how === "ship"}
          <div class="wb">
            <div class="profs">
              {#each profs as pr (pr.name)}
                <div class="prof"><div><b>{pr.name}</b><span class="muted">{fee(pr)} · {readCountries(pr.ships_to).map(countryName).join(", ") || $t("su3World")} · {fill($t("su3DaysN"), pr.processing_days || 3)}</span></div>
                  <button class="link" onclick={() => editProfile(pr)}>{$t("edit")}</button><button class="link danger" onclick={() => dropProfile(pr.name)}>{$t("delete")}</button></div>
              {/each}
            </div>
            {#if ed}
              <div class="pform">
                <label class="wide">{$t("su3PName")}<input bind:value={ed.name} maxlength="40" placeholder={$t("su3PNamePh")} /></label>
                <div class="seg wide" role="radiogroup" aria-label={$t("su3Price")}>
                  <button class:on={!ed.free} role="radio" aria-checked={!ed.free} onclick={() => ed && (ed.free = false)}>{$t("su3Paid")}</button>
                  <button class:on={ed.free} role="radio" aria-checked={ed.free} onclick={() => ed && (ed.free = true)}>{$t("su3Free")}</button>
                </div>
                {#if !ed.free}<label>{$t("su3Price")}<span class="money"><input bind:value={ed.shipping_fiat} inputmode="decimal" maxlength="9" placeholder="8.50" /><span>{store?.value.currency ?? ""}</span></span></label>{/if}
                <label>{$t("su3Days")}<input bind:value={ed.processing_days} inputmode="numeric" maxlength="2" /></label>
                <label class="wide">{$t("su3Countries")}<input bind:value={ed.ships_to} placeholder={$t("su3CountriesPh")} spellcheck="false" />
                  <span class="hint">{readCountries(ed.ships_to).map(countryName).join(", ") || $t("su3World")}</span></label>
                <div class="wide prow">{#if profs.length}<button class="link" onclick={() => (ed = null)}>{$t("cancel")}</button>{/if}<button class="btn sm" onclick={keepProfile} disabled={!edOk}>{$t("su3PSave")}</button></div>
              </div>
            {:else}
              <button class="ghost addp" onclick={() => (ed = blank())}>＋ {$t("su3PAdd")}</button>
            {/if}
            <p class="hint">{$t("su3PHow")}</p>
          </div>
        {/if}
      </div>
      <div class="way" class:sel={how === "digital"}>
        <label class="wh"><input type="radio" name="how" value="digital" bind:group={how} /><span class="ic">⬇️</span><span><b>{$t("su3Digital")}</b><span class="muted">{$t("su3DigitalP")}</span></span></label>
      </div>
    </div>
    <div class="act">
      <button class="ghost" onclick={() => (step = 3)}>{$t("suBack")}</button>
      <button class="link" onclick={() => skip("ship")}>{$t("suSkip")}</button>
      <button class="btn" onclick={saveShip} disabled={!shipOk}>{$t("suNext")}</button>
    </div>

  {:else}
    <h1>{$t("su4H")}</h1>
    <p class="lead">{$t("su4P")}</p>
    <ul class="sum">
      <li class:ok={real[0]}><span>{real[0] ? "✓" : "○"}</span>{$t("suS1")}: <b>{store?.value.name}</b></li>
      <li class:ok={real[1]}><span>{real[1] ? "✓" : "○"}</span>{$t("suS1b")}</li>
      <li class:ok={real[2]}><span>{real[2] ? "✓" : "○"}</span>{$t("suS2")}{#if payReady.length}: <b>{payReady.join(", ")}</b>{/if}</li>
      <li class:ok={real[3]}><span>{real[3] ? "✓" : "○"}</span>{$t("suS3")}{#if $setup.ship === "digital"}: <b>{$t("su3Digital")}</b>{:else if profs.length}: <b>{profs.map(pr => `${pr.name} (${fee(pr)})`).join(", ")}</b>{/if}</li>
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
  .su { max-width: 1240px; margin: 8px auto 48px; font-size: 18px; }
  .su :global(input), .su :global(select) { font-size: 18px; padding: 13px 16px; }
  .su label { font-size: 17px; }
  .top { display: flex; align-items: center; gap: 20px; }
  .steps { display: flex; align-items: center; gap: 10px; flex: 1; }
  .st { display: flex; align-items: center; gap: 10px; color: var(--soft); font-weight: 600; font-size: 17px; white-space: nowrap; }
  .st .dot { width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center; border: 2px solid var(--line); background: var(--bg); font-size: 16px; }
  .st.on { color: var(--ink); } .st.on .dot { border-color: var(--ink); background: var(--ink); color: var(--bg); }
  .st.ok .dot { border-color: var(--ok); background: var(--ok); color: #fff; } .st.ok { color: var(--ink); }
  .ln { flex: 1; height: 2px; background: var(--line); min-width: 16px; } .ln.ok { background: var(--ok); }
  .later { white-space: nowrap; font-size: 17px; }
  .bar { height: 8px; border-radius: 8px; background: var(--card); margin: 20px 0 26px; overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand); border-radius: 8px; transition: width .4s ease; }
  .card { border: 1px solid var(--line); border-radius: 24px; padding: 44px 52px; background: var(--bg); display: grid; gap: 20px; }
  .kick { margin: 0; color: var(--brand); font-weight: 700; font-size: 15px; letter-spacing: .03em; text-transform: uppercase; }
  h1 { margin: 0; font-size: clamp(34px, 3.6vw, 48px); }
  .lead { margin: 0; color: var(--soft); font-size: 20px; }
  .plan { list-style: none; padding: 0; margin: 6px 0 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; }
  .plan li { display: grid; gap: 14px; align-content: start; padding: 24px; border-radius: 18px; background: var(--card); }
  .plan li div { display: grid; gap: 6px; } .plan b { font-size: 20px; } .plan .muted { font-size: 16px; }
  .num { width: 44px; height: 44px; border-radius: 50%; background: var(--ink); color: var(--bg); display: grid; place-items: center; font-weight: 700; font-size: 18px; flex: none; }
  .cols { display: grid; grid-template-columns: 1.15fr 1fr; gap: 36px; align-items: start; }
  .form { display: grid; gap: 18px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  .fl { font-weight: 500; font-size: 17px; }
  .su textarea { font-size: 17px; }
  .hint { font-weight: 400; font-size: 14px; color: var(--soft); }
  .up { display: grid; gap: 8px; align-content: start; } .up b { font-weight: 500; font-size: 17px; }
  .drop { position: relative; display: grid; place-items: center; align-content: center; gap: 2px; border: 2px dashed var(--line); border-radius: 16px; background: var(--card); cursor: pointer; overflow: hidden; color: var(--soft); }
  .drop:hover { border-color: var(--ink); }
  .drop span { font-size: 30px; line-height: 1; } .drop small { font-size: 14px; font-weight: 600; }
  .drop input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .drop img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .drop.sq { height: 130px; width: 130px; } .drop.wd { height: 130px; }
  .prev { position: sticky; top: 16px; display: grid; gap: 10px; }
  .pt { font-size: 14px; font-weight: 700; color: var(--soft); text-transform: uppercase; letter-spacing: .03em; }
  .pv { border: 1px solid var(--line); border-radius: 18px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,.06); }
  .pb { height: 150px; background: linear-gradient(120deg, var(--card), var(--hover)); position: relative; }
  .pb img { width: 100%; height: 100%; object-fit: cover; }
  .ph { display: flex; gap: 14px; align-items: flex-end; padding: 0 20px; margin-top: -34px; position: relative; }
  .ph div { display: grid; padding-top: 42px; } .ph b { font-size: 22px; letter-spacing: -.02em; } .ph .muted { font-size: 15px; }
  .pl { width: 84px; height: 84px; border-radius: 18px; border: 4px solid var(--bg); background: var(--ink); color: var(--bg); display: grid; place-items: center; font-size: 34px; font-weight: 700; overflow: hidden; flex: none; }
  .pl img { width: 100%; height: 100%; object-fit: cover; }
  .pg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 20px; }
  .pg i { aspect-ratio: 1; border-radius: 12px; background: var(--card); }
  .help { display: grid; gap: 12px; padding: 24px; border-radius: 18px; border: 1px dashed var(--line); }
  .help .hh { display: flex; gap: 12px; align-items: baseline; flex-wrap: wrap; } .help .hh b { font-size: 20px; }
  .help .opt { font-size: 14px; font-weight: 600; padding: 2px 10px; border-radius: 99px; background: var(--card); color: var(--soft); }
  .help p { margin: 0; } .help .muted { font-size: 16px; }
  .hrow { display: flex; gap: 10px; flex-wrap: wrap; } .hrow input { flex: 1; min-width: 260px; max-width: 520px; } .hrow .ghost { min-height: 48px; padding: 0 20px; }
  .help .check span { font-size: 15px; } .hnote { color: var(--bad); font-size: 15px; } .sent { color: var(--ok); font-weight: 600; font-size: 17px; }
  .check { display: flex; gap: 12px; align-items: flex-start; font-weight: 500; }
  .check input { margin-top: 6px; width: 20px; height: 20px; }
  .ways { display: grid; gap: 14px; } .ways.g2 { grid-template-columns: 1fr 1fr; align-items: start; }
  .way { border: 1.5px solid var(--line); border-radius: 18px; }
  .way.sel { border-color: var(--ink); box-shadow: 0 0 0 1px var(--ink); }
  .wh { display: flex; gap: 14px; align-items: flex-start; padding: 20px 22px; cursor: pointer; font-weight: 400; }
  .wh input { margin-top: 6px; flex: none; width: 20px; height: 20px; }
  .wb { padding-left: 78px; }
  .wh > span:last-child { display: grid; gap: 4px; } .wh b { font-size: 19px; } .wh .muted { font-size: 16px; }
  .ic { font-size: 28px; line-height: 1.1; flex: none; }
  .wb { padding: 0 22px 20px 22px; }
  .wide { grid-column: 1 / -1; }
  .profs { display: grid; gap: 10px; margin-bottom: 12px; }
  .prof { display: flex; gap: 14px; align-items: center; padding: 14px 18px; border-radius: 14px; background: var(--card); }
  .prof div { flex: 1; display: grid; gap: 2px; } .prof .muted { font-size: 15px; }
  .pform { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; padding: 20px; border: 1.5px dashed var(--line); border-radius: 16px; margin-bottom: 12px; }
  .seg { display: inline-flex; width: fit-content; border: 1.5px solid var(--ink); border-radius: 999px; overflow: hidden; }
  .seg button { border: 0; background: transparent; color: var(--ink); padding: 10px 22px; font: inherit; font-size: 16px; font-weight: 600; cursor: pointer; }
  .seg button.on { background: var(--ink); color: var(--bg); }
  .prow { display: flex; justify-content: flex-end; gap: 14px; align-items: center; }
  .btn.sm { min-height: 44px; } .addp { margin-bottom: 10px; } .lk { display: inline-flex; align-items: center; text-decoration: none; }
  .wb .hint { display: block; margin-top: 8px; }
  .money { display: flex; align-items: center; gap: 10px; } .money span { font-weight: 600; color: var(--soft); }
  .ready { margin: 0; color: var(--oktx); background: var(--okbg); padding: 14px 18px; border-radius: 14px; font-weight: 600; }
  .safe { margin: 0; font-size: 16px; color: var(--soft); }
  .note { margin: 0; background: var(--warnbg); padding: 14px 18px; border-radius: 14px; font-size: 16px; }
  .act { display: flex; gap: 14px; justify-content: flex-end; align-items: center; margin-top: 8px; flex-wrap: wrap; }
  .act .btn { min-width: 240px; min-height: 54px; font-size: 17px; } .act .ghost { min-height: 50px; padding: 0 22px; font-size: 16px; }
  .act.col { flex-direction: column; align-items: stretch; max-width: 560px; } .act.col .btn, .act.col .ghost { min-height: 56px; }
  .sum { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; max-width: 760px; }
  .sum li { display: flex; gap: 12px; padding: 16px 18px; border-radius: 14px; background: var(--card); color: var(--soft); }
  .sum li.ok { color: var(--ink); } .sum li span { font-weight: 700; width: 20px; } .sum li.ok span { color: var(--ok); }
  @media (max-width: 1000px) { .cols, .ways.g2, .plan, .pform { grid-template-columns: 1fr; } .prev { position: static; } }
  @media (max-width: 760px) { .lb { display: none; } .two { grid-template-columns: 1fr; } .card { padding: 24px; } .wb { padding-left: 22px; } }
  .back { margin-top: 18px; }
  .back summary { cursor: pointer; font-weight: 700; }
</style>
