<script lang="ts">
  import { withGift } from "../lib/gift";
  import GiftAsk from "./GiftAsk.svelte";
  // Basket: items grouped by shop. Each shop is paid once (card or PayPal),
  // then one order per item goes to that shop.
  import type { Api, Item, Method, Product, Store } from "../lib/api";
  import { b64, boxesOf, isPhysical, methodKey, methodsFor, offerOf, orderPrice, stockFor } from "../lib/api";
  import { priceFields, quoteFor } from "../lib/quote";
  import PriceBox from "./PriceBox.svelte";
  import { takeFiles, type Waiting } from "../lib/filebox";
  import { ANSWER_MAX } from "../lib/orderdetails";
  import { basketId, cart, dropLater, later, moveToCart, removeLine, removeLines, saveForLater, setQty, waitingSince } from "../lib/cart";
  import { myCountry, rememberCountry, shipCountries } from "../lib/countries";
  import { favItems, toggle } from "../lib/favs";
  import { fill, t } from "../lib/i18n";
  import Cover from "./Cover.svelte";
  import { focusOf, titleOf } from "../lib/more";

  let { api, open, done }: { api: Api; open: (p: Item<Product>) => void; done: () => void } = $props();

  let products: Record<string, Item<Product>> = $state({});
  let stores: Record<string, Item<Store>> = $state({});
  let loaded = $state(false);
  $effect(() => {
    Promise.all([api.allProducts(), api.allStores()]).then(([ps, ss]) => {
      products = Object.fromEntries(ps.map(p => [p.key, p]));
      stores = Object.fromEntries(ss.map(s => [s.key, s]));
      loaded = true;
    }).catch(() => (loaded = true));
  });

  type Line = { i: number; p: Item<Product>; qty: number; choices: string[]; answers: string[]; files: Waiting[]; answered: boolean[]; old: boolean };
  let groups = $derived.by(() => {
    const out = new Map<string, Line[]>();
    $cart.forEach((l, i) => {
      const p = products[l.key]; if (!p) return;
      const k = b64(p.value.store_hash);
      out.set(k, [...(out.get(k) ?? []), { i, p, qty: l.qty, choices: l.choices, ...boxes(p.value, l.answers ?? [], l.files ?? []), old: waitingSince(l) }]);
    });
    return [...out.entries()].map(([k, lines]) => ({ k, store: stores[k] ?? null, lines }));
  });
  function boxes(p: Product, a: string[], files: Waiting[]) {
    const answers = boxesOf(p).map((_, i) => (a[i] ?? "").trim().slice(0, ANSWER_MAX));
    return { answers, files, answered: answers.map((x, i) => !!x || files.some(f => f.box === i)) };
  }
  const unit = (l: Line) => orderPrice(l.p.value, l.choices, l.answered);
  /** The seller changed the options, stopped selling this combination, or now asks a required question. */
  const stale = (l: Line) => !unit(l) || (l.p.value.options ?? []).length !== l.choices.length || (l.p.value.options ?? []).some((o, i) => !o.values.includes(l.choices[i]))
    || boxesOf(l.p.value).some((f, i) => f.required && !l.answered[i]);
  let missing = $derived(loaded ? $cart.filter(l => !products[l.key]).length : 0);

  const physical = (p: Product) => isPhysical(p);
  let country = $state(myCountry());
  /** Countries every physical item in the group ships to. */
  const groupCountries = (ls: Line[]) => {
    const phys = ls.filter(l => physical(l.p.value));
    const sets = phys.map(l => new Set(shipCountries(l.p.value.ships_to).map(c => c.code)));
    return shipCountries().filter(c => sets.every(s => s.has(c.code)));
  };
  function common(store: Item<Store> | null, ls: Line[]): Method[] {
    if (!store) return [];
    return (["card", "paypal", "cash"] as Method[]).filter(m => ls.every(l => methodsFor(store.value, l.p.value).includes(m)));
  }
  function money(v: string, cur?: string) {
    if (!cur) return v;
    try { return Number(v).toLocaleString(undefined, { style: "currency", currency: cur }); } catch { return `${v} ${cur}`; }
  }

  // checkout state per shop
  let active = $state("");
  let method = $state<Method | "">("");
  let address = $state("");
  let gift = $state(false), giftText = $state("");
  let note = $state("");
  let code = $state(""), upgrade = $state(""), wrap = $state(false);
  let busy = $state(false);
  let msg = $state("");
  function start(k: string, ms: Method[]) { active = k; method = ms[0] ?? ""; msg = ""; code = ""; upgrade = ""; wrap = false; }

  async function placeAll(g: { k: string; store: Item<Store> | null; lines: Line[] }) {
    msg = "";
    const pickup = method === "cash";
    const needsAddress = !pickup && g.lines.some(l => physical(l.p.value));
    if (!g.store || !method || (needsAddress && (address.trim().length < 6 || !country)) || (!pickup && !note.trim())) { msg = $t("errors"); return; }
    const q = quoteFor(g.store.value, g.lines, { country, pickup, code, upgrade, wrap });
    if (q.belowMin) { msg = fill($t("minOrderNeed"), `${g.store.value.min_order} ${g.store.value.currency ?? ""}`); return; }
    if (g.lines.some(stale)) { msg = $t("cartStale"); return; }
    busy = true;
    if (q.code && (await api.codeProblem(g.lines[0].p.hash, q.code)) === "used") { msg = $t("cdUsed"); busy = false; return; }
    const basket = basketId();
    if (needsAddress) rememberCountry(country);
    const placed = new Set<number>();
    try {
      for (const [i, l] of g.lines.entries()) {
        const latest = await api.latestProduct(l.p.hash);
        const o = {
          product_hash: latest!.signed_action.hashed.hash, seller: l.p.author, price_hot: "", buyer_wallet: "", tx_hash: "",
          method, price_fiat: unit(l), currency: g.store.value.currency ?? "", pay_note: note.trim().slice(0, 300),
          answered: l.answered,
          ship_country: physical(l.p.value) && !pickup ? country : "", choices: l.choices,
          basket, ...priceFields(q, i, g.lines),
        };
        const phys = physical(l.p.value);
        await api.placeOrder(phys ? { ...o, quantity: l.qty } : o, phys && !pickup ? withGift(address, gift, giftText) : null, { answers: l.answers, files: await takeFiles(l.files) });
        placed.add(l.i);
      }
      removeLines(new Set(g.lines.map(l => l.i)));
      active = ""; note = ""; code = "";
      done();
    } catch (e: any) {
      msg = e?.message ?? String(e);
      // What was already ordered leaves the basket, so trying again does not order it twice.
      removeLines(placed);
    }
    busy = false;
  }
</script>

<h1>{$t("cart")}</h1>
{#if !loaded}<p class="muted">…</p>
{:else if !groups.length}
  <div class="empty">{$t("cartEmpty")}</div>
{:else}
  <p class="muted">{fill($t("cartCount"), $cart.length)}</p>
  {#each groups as g (g.k)}
    {@const ms = common(g.store, g.lines)}
    {@const cur = g.store?.value.currency}
    {@const here = active === g.k}
    {@const pickup = here && method === "cash"}
    {@const cartOffer = g.lines.some(l => l.old) ? offerOf(g.store?.value, "cart") : null}
    {@const q = g.store ? quoteFor(g.store.value, g.lines, here ? { country, pickup, code, upgrade, wrap } : { country }) : null}
    {@const total = q?.total ?? "0"}
    {@const sets = (g.store?.value.sets ?? []).filter(s => s.products.some(x => q?.products.includes(b64(x))) && !s.products.every(x => q?.products.includes(b64(x))))}
    <section class="shop">
      <h2>{g.store?.value.name ?? "…"}</h2>
      <div class="cols">
        <div class="lines">
          {#each g.lines as l (l.i)}
            <div class="line">
              <button class="th" onclick={() => open(l.p)} aria-label={l.p.value.title}><Cover focus={focusOf(l.p.value)} src={l.p.value.cover_image} category={l.p.value.category} title={l.p.value.title} /></button>
              <div class="info">
                <button class="ttl" onclick={() => open(l.p)}>{$titleOf(l.p.value)}</button>
                {#if l.choices.length}<p class="muted small">{(l.p.value.options ?? []).map((o, j) => `${o.name}: ${l.choices[j]}`).join(" · ")}</p>{/if}
                {#if l.answered.some(Boolean)}<p class="muted small">{$t("persTitle")}: {[...l.answers.filter(Boolean), ...l.files.map(f => f.name)].join(" · ")}</p>{/if}
                {#if stale(l)}<p class="err small">{$t("cartStale")}</p>{/if}
                <div class="row">
                  {#if physical(l.p.value)}
                    <label class="q">{$t("quantity")}
                      <select value={l.qty} onchange={e => setQty(l.i, Number((e.target as HTMLSelectElement).value))}>
                        {#each Array.from({ length: Math.min(99, stockFor(l.p.value, l.choices) ?? 99) }, (_, n) => n + 1) as n}<option value={n}>{n}</option>{/each}
                      </select></label>
                  {/if}
                  </div>
                <div class="acts">
                  <button onclick={() => saveForLater(l.i)}>{$t("saveLater")}</button>
                  {#if !$favItems.includes(l.p.key)}<button onclick={() => toggle(favItems, l.p.key)}>{$t("fav")}</button>{/if}
                  <button onclick={() => removeLine(l.i)}>{$t("remove")}</button>
                </div>
              </div>
              <b class="amt">{money(q?.lines[g.lines.indexOf(l)].itemsNow ?? "0", cur)}</b>
            </div>
          {/each}
        </div>
        <aside class="pay">
          <div class="sum"><span>{$t("total")}</span><b>{money(total, cur)}</b></div>
          <p class="muted small">{$t("cartShipNote")}</p>
          {#if q?.sale}<p class="small ok">{fill($t("salePct"), q.sale)}</p>{/if}
          {#if q?.bundle && !here}<p class="small ok">✓ {fill($t("bundleApplied"), q.bundle)}</p>{/if}
          {#each sets as s}<p class="small muted">🧺 {fill($t("setHint"), s.products.filter(x => !q?.products.includes(b64(x))).map(x => products[b64(x)]?.value.title).filter(Boolean).join(" + ") || s.name, s.percent)}</p>{/each}
          {#if cartOffer && !here}<p class="offer">🎁 {fill($t("offerCart"), cartOffer.percent)} <code>{cartOffer.code}</code></p>{/if}
          {#if q?.belowMin && !here}<p class="small err">{fill($t("minOrderNeed"), `${g.store?.value.min_order} ${cur ?? ""}`)}</p>{/if}
          {#if g.store?.value.vacation}
            <p class="note"><b>{$t("vacationBadge")}</b>{#if g.store.value.vacation_note}<br />{g.store.value.vacation_note}{/if}</p>
          {:else if !ms.length}
            <p class="note">{$t("cartNoCommon")}</p>
          {:else if active !== g.k}
            <button class="btn wide" onclick={() => start(g.k, ms)}>{$t("brGo")}</button>
          {:else}
            {#if ms.length > 1}
              <div class="methods" role="radiogroup" aria-label={$t("payWith")}>
                {#each ms as m}<button role="radio" aria-checked={method === m} class:on={method === m} onclick={() => (method = m)}>{$t(methodKey(m) as any)}</button>{/each}
              </div>
            {/if}
            {#if !pickup && g.lines.some(l => physical(l.p.value))}
              <label>{$t("shipCountryQ")}<select bind:value={country}><option value="">{$t("choose")}</option>{#each groupCountries(g.lines) as c}<option value={c.code}>{c.name}</option>{/each}</select></label>
            {/if}
            {#if cartOffer && !code.trim()}<button class="link" onclick={() => (code = cartOffer.code)}>🎁 {fill($t("offerCart"), cartOffer.percent)}</button>{/if}
            {#if q && g.store}<PriceBox store={g.store.value} {q} {country} physical={g.lines.some(l => physical(l.p.value))} shipped={!pickup && g.lines.some(l => physical(l.p.value))} bind:code bind:upgrade bind:wrap />{/if}
            {#if pickup}
              <p>{fill($t("pickupStep"), g.store?.value.pickup ?? "")}</p>
              <p class="small warn">🤝 {$t("protCash")}</p>
              <label>{$t("pickupNote")}<input bind:value={note} maxlength="300" /></label>
              <button class="btn wide" onclick={() => placeAll(g)} disabled={busy}>{busy ? $t("saving") : $t("placeOrder")}</button>
            {:else}
              {#if g.lines.some(l => physical(l.p.value))}
                <label>{$t("address")}<textarea rows="4" bind:value={address} maxlength="1500"></textarea></label>
                <p class="muted small">🔒 {$t("addressNote")}</p>
                <GiftAsk bind:gift bind:message={giftText} />
              {/if}
              <p>{method === "card" ? $t("cardStep") : $t("paypalStep")}</p>
              <a class="btn" target="_blank" rel="noreferrer"
                href={method === "card" ? g.store!.value.card_link : `https://paypal.me/${g.store!.value.paypal_me}/${total}${cur}`}>
                {method === "card" ? $t("openCard") : $t("openPaypal")} ({money(total, cur)}) ↗</a>
              <label>{$t("payNote")}<input bind:value={note} maxlength="300" /></label>
              <button class="btn wide" onclick={() => placeAll(g)} disabled={busy}>{busy ? $t("saving") : $t("iPaid")}</button>
            {/if}
            {#if msg}<p class="err">{msg}</p>{/if}
          {/if}
        </aside>
      </div>
    </section>
  {/each}
{/if}
{#if missing}<p class="muted small">{fill($t("cartGone"), missing)}</p>{/if}
{#if loaded && $later.some(l => products[l.key])}
  <section class="later">
    <h2>{fill($t("savedLater"), $later.filter(l => products[l.key]).length)}</h2>
    <div class="lgrid">
      {#each $later as l, i}
        {@const p = products[l.key]}
        {#if p}
          <div class="lcard">
            <button class="th big" onclick={() => open(p)} aria-label={p.value.title}><Cover focus={focusOf(p.value)} src={p.value.cover_image} category={p.value.category} title={p.value.title} /></button>
            <button class="ttl" onclick={() => open(p)}>{$titleOf(p.value)}</button>
            <p class="muted small">{stores[b64(p.value.store_hash)]?.value.name ?? ""}</p>
            <div class="row">
              <button class="ghost sm" onclick={() => moveToCart(i)}>{$t("moveToCart")}</button>
              <button class="link" onclick={() => dropLater(i)}>{$t("remove")}</button>
            </div>
          </div>
        {/if}
      {/each}
    </div>
  </section>
{/if}

<style>
  h1 { font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-weight: 400; font-size: 34px; letter-spacing: -.01em; margin: 0 0 4px; }
  .shop { border-top: 1px solid var(--line); padding: 22px 0 30px; margin: 14px 0 0; max-width: 1330px; }
  .shop h2 { margin: 0 0 14px; font-size: 20px; }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 400px); gap: clamp(24px, 4vw, 60px); }
  @media (max-width: 860px) { .cols { grid-template-columns: 1fr; } }
  .line { display: grid; grid-template-columns: clamp(96px, 14vw, 180px) minmax(0, 1fr) auto; gap: 16px; padding: 12px 0; border-bottom: 1px solid var(--line); align-items: start; }
  .line:last-child { border-bottom: 0; }
  .th { all: unset; cursor: pointer; width: 100%; aspect-ratio: 5 / 4; border-radius: 8px; overflow: hidden; background: var(--card); display: grid; }
  .th :global(img), .th :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .ttl { all: unset; cursor: pointer; }
  .acts { display: flex; flex-wrap: wrap; margin: 4px 0 0 -12px; } .acts button { border: 0; background: none; color: inherit; font: inherit; font-size: 14px; font-weight: 600; padding: 9px 12px; border-radius: 999px; cursor: pointer; } .acts button:hover { background: var(--card); }
  .ttl:hover { text-decoration: underline; }
  .info p { margin: 4px 0; }
  .row { display: flex; gap: 16px; align-items: center; margin-top: 8px; flex-wrap: wrap; }
  .q { display: grid; gap: 4px; font-size: 14px; }
  .q select { width: 90px; }
  .amt { font-size: 17px; }
  .pay { align-self: start; border: 1px solid var(--line); border-radius: 12px; padding: 20px; display: grid; gap: 10px; align-content: start; }
  .sum { display: flex; justify-content: space-between; font-size: 18px; }
  .wide { width: 100%; }
  a.btn { text-decoration: none; }
  .methods { display: flex; gap: 8px; }
  .methods button { border: 1.5px solid var(--line); background: var(--bg); border-radius: 999px; padding: 8px 16px; font-weight: 600; cursor: pointer; }
  .methods button.on { border-color: var(--ink); background: var(--ink); color: var(--bg); }
  .note { background: var(--card); padding: 10px; border-radius: 10px; margin: 0; }
  .offer { background: #fff1e8; color: #222; border-radius: 10px; padding: 8px 10px; margin: 0; font-size: 14px; }
  textarea { width: 100%; }
  .later { margin: 28px 0; max-width: 1200px; }
  .later h2 { font-size: 20px; margin: 0 0 12px; }
  .lgrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 18px; }
  .lcard { display: grid; gap: 6px; align-content: start; }
  .lcard p { margin: 0; }
  .th.big { width: 100%; height: auto; aspect-ratio: 1; }
  .sm { padding: 6px 12px; font-size: 14px; }
</style>
