<script lang="ts">
  // Working in someone else's shop: orders to ship and listings to change. Every step is a
  // request that the owner's app carries out (lib/team.ts).
  import { b64, type Api, type Item, type Product } from "../lib/api";
  import { imageToDataUrl } from "../lib/files";
  import { splitGift } from "../lib/gift";
  import { countryName } from "../lib/countries";
  import { fill, t } from "../lib/i18n";
  import { answer, ask, helping, teamCheck, type Edit, type Fields, type Help, type TeamOrder } from "../lib/team";

  let { api }: { api: Api } = $props();
  let which = $state("");
  let h = $derived($helping.find(x => x.n === which) ?? $helping[0]);
  let tab = $state<"orders" | "listings" | "new">("orders");
  let busy = $state(false), note = $state("");
  $effect(() => { teamCheck(api).catch(() => {}); });

  async function send(f: () => Promise<unknown>) {
    if (busy) return false;
    busy = true; note = "";
    let ok = false;
    try { await f(); ok = true; } catch (e: any) { note = e?.message === "too big" ? $t("hpBig") : e?.message ?? String(e); }
    busy = false;
    return ok;
  }
  const cents = (s: string) => s.trim().replace(",", ".");

  // Orders
  let form: Record<string, { carrier: string; tracking: string; note: string }> = $state({});
  let list = $derived(h?.state?.list ?? []);
  let todo = $derived(list.filter(o => !o.shipped && !o.cancelled && o.physical && !o.pickup).sort((a, b) => a.shipBy - b.shipBy));
  let gone = $derived(list.filter(o => o.shipped));
  $effect(() => { for (const o of todo) form[o.key] ??= { carrier: "", tracking: "", note: "" }; });
  /** What was asked about this order or listing and is not done yet. */
  const pending = (x: Help, label: string, a: string) => x.asked.some(q => q.why === null && q.a === a && q.l === label.slice(0, 100));
  const orderLabel = (o: TeamOrder) => `${o.title.slice(0, 60)} (${new Date(o.time).toLocaleDateString("en-CA")}) ${o.key.slice(-5)}`;
  function ship(o: TeamOrder) {
    const f = $state.snapshot(form[o.key]);
    if (!f.carrier.trim() && !f.tracking.trim()) { note = $t("needCarrier"); return; }
    send(() => ask(api, h!, "ship", orderLabel(o), { order: o.key, ...f }));
  }

  // Listings, read from the network like any visitor would.
  let items = $state<Item<Product>[] | null>(null), q = $state("");
  let editing = $state<Item<Product> | null>(null);
  let e = $state({ title: "", description: "", price: "", stock: "" });
  async function load(x: Help) { items = (await api.productsForStore(x.shop.hash)).sort((a, b) => b.time - a.time); }
  let asked = $derived(h ? h.n + h.asked.filter(x => x.why !== null).length : "");
  $effect(() => { if (asked && h && tab === "listings") load(h).catch(() => {}); });
  let shown = $derived((items ?? []).filter(x => x.value.title.toLowerCase().includes(q.trim().toLowerCase())));
  function open(x: Item<Product>) {
    editing = x; note = "";
    e = { title: x.value.title, description: x.value.description, price: x.value.price_fiat ?? "", stock: x.value.stock == null ? "" : String(x.value.stock) };
  }
  async function change() {
    const x = editing!, v = x.value;
    const was: Fields = { title: v.title, description: v.description, price_fiat: v.price_fiat ?? "", stock: v.stock ?? null };
    const now: Fields = { title: e.title.trim(), description: e.description.trim(), price_fiat: cents(e.price), stock: String(e.stock).trim() === "" ? null : Number(e.stock) };
    if (!now.title || !now.description || (was.price_fiat && !(Number(now.price_fiat) > 0)) || (now.stock !== null && !(Number.isInteger(now.stock) && now.stock >= 0))) { note = $t("tm_bad"); return; }
    const d: Edit = { listing: b64(x.hash), was: {}, now: {} };
    for (const k of Object.keys(was) as (keyof Fields)[]) if (was[k] !== now[k]) { (d.was as any)[k] = was[k]; (d.now as any)[k] = now[k]; }
    if (!Object.keys(d.now).length) { note = $t("hpNoChange"); return; }
    if (await send(() => ask(api, h!, "edit", v.title, d))) editing = null;
  }

  // A new listing for the owner's drafts
  const empty = () => ({ kind: "physical" as "physical" | "digital", title: "", description: "", price: "", stock: "", photos: [] as string[] });
  let n = $state(empty());
  async function pick(ev: Event) {
    const el = ev.currentTarget as HTMLInputElement;
    for (const f of [...(el.files ?? [])].slice(0, 5 - n.photos.length)) { try { n.photos.push(await imageToDataUrl(f)); } catch (x: any) { note = x?.message ?? String(x); } }
    el.value = "";
  }
  async function sendNew() {
    if (!n.title.trim() || (n.price.trim() && !(Number(cents(n.price)) > 0))) { note = $t("tm_bad"); return; }
    const d = $state.snapshot(n);
    if (await send(() => ask(api, h!, "draft", d.title, { ...d, price: cents(d.price), stock: String(d.stock ?? "").trim() }))) n = empty();
  }
</script>

{#if !h}<h1>{$t("nHelping")}</h1>
{:else}
  <h1>{h.on ? fill($t("hpTitle"), h.shop.value.name) : fill($t("tmInvite"), h.shop.value.name)}</h1>
  {#if $helping.length > 1}<label class="pick">{$t("nHelping")}<select value={h.n} onchange={x => { which = x.currentTarget.value; items = editing = null; }}>{#each $helping as x}<option value={x.n}>{x.shop.value.name}</option>{/each}</select></label>{/if}
  {#if !h.on}
    <div class="row"><button class="btn" disabled={busy} onclick={() => send(() => answer(api, h!, true))}>{$t("tmYes")}</button>
      <button class="ghost" disabled={busy} onclick={() => send(() => answer(api, h!, false))}>{$t("tmNo")}</button></div>
  {:else if !h.state}<p class="muted">{$t("hpFirst")}</p>
  {:else if !h.state.orders && !h.state.listings}<p class="muted">{$t("hpNothing")}</p>
  {:else}
    {@const now = tab === "orders" && !h.state.orders ? "listings" : tab !== "orders" && !h.state.listings ? "orders" : tab}
    <p class="muted">{$t("hpOpen")}</p>
    <div class="tabs" role="tablist">
      {#if h.state.orders}<button role="tab" aria-selected={now === "orders"} class:on={now === "orders"} onclick={() => { tab = "orders"; note = ""; }}>{$t("ordersNav")} ({todo.length})</button>{/if}
      {#if h.state.listings}<button role="tab" aria-selected={now === "listings"} class:on={now === "listings"} onclick={() => { tab = "listings"; note = ""; }}>{$t("listings")}</button>
        <button role="tab" aria-selected={now === "new"} class:on={now === "new"} onclick={() => { tab = "new"; note = ""; }}>{$t("hpNew")}</button>{/if}
    </div>
    {#if note}<p class="err" role="alert">{note}</p>{/if}
    {#if now === "orders"}
      {#if !todo.length}<p class="muted">{$t("hpNoOrders")}</p>{/if}
      {#each todo as o (o.key)}
        {@const to = splitGift(o.address)}
        <article class="one">
          <div><b>{o.qty} × {o.title}</b>{#if o.choices}<div>{o.choices}</div>{/if}{#if o.asked}<div>✎ {o.asked}</div>{/if}
            <div class="muted small">{o.total} · {$t("oOrdered")} {new Date(o.time).toLocaleDateString()} · {$t("oShipBy")} {new Date(o.shipBy).toLocaleDateString()}</div></div>
          {#if !o.paid}<b class="err">{$t("hpPaidNo")}</b>
          {:else}
            <div><b class="small">{$t("shipTo")}</b><pre>{to.address || "…"}</pre>{#if o.country}<div class="small muted">{countryName(o.country)}</div>{/if}
              {#if to.gift !== null}<div>🎁 {$t("giftT")}{to.gift ? ": " + to.gift : ""}</div>{/if}</div>
            {#if pending(h, orderLabel(o), "ship")}<p class="muted">⏳ {$t("hpWait")}</p>
            {:else if form[o.key]}
              <div class="row"><input placeholder={$t("carrier")} aria-label={$t("carrier")} bind:value={form[o.key].carrier} maxlength="100" />
                <input placeholder={$t("tracking")} aria-label={$t("tracking")} bind:value={form[o.key].tracking} maxlength="200" />
                <input placeholder={$t("note")} aria-label={$t("note")} bind:value={form[o.key].note} maxlength="1000" />
                <button class="btn" disabled={busy} onclick={() => ship(o)}>{$t("markShipped")}</button></div>{/if}
          {/if}
        </article>
      {/each}
      {#if gone.length}<details><summary>{fill($t("hpShipDone"), gone.length)}</summary><ul>{#each gone as o}<li>{new Date(o.time).toLocaleDateString()} · {o.qty} × {o.title}</li>{/each}</ul></details>{/if}
    {:else if now === "listings"}
      {#if editing}
        {@const v = editing.value}
        <form class="one" onsubmit={x => { x.preventDefault(); change(); }}>
          <label>{$t("title")}<input bind:value={e.title} maxlength="140" /></label>
          <label>{$t("description")}<textarea bind:value={e.description} rows="8" maxlength="5000"></textarea></label>
          {#if v.option_prices?.length}<p class="muted small">{$t("hpChoicePrice")}</p>
          {:else}<label>{$t("hpPrice")} ({h.shop.value.currency || "USD"})<input bind:value={e.price} inputmode="decimal" maxlength="10" /></label>{/if}
          {#if v.kind === "physical"}{#if v.option_stock?.length}<p class="muted small">{$t("hpChoiceStock")}</p>
          {:else}<label>{$t("stock")}<input bind:value={e.stock} inputmode="numeric" maxlength="7" /></label>{/if}{/if}
          <div class="row"><button class="btn" disabled={busy}>{$t("hpSend")}</button><button type="button" class="ghost" onclick={() => { editing = null; note = ""; }}>{$t("back")}</button></div>
        </form>
      {:else}
        <input type="search" bind:value={q} placeholder={$t("search")} aria-label={$t("searchListings")} />
        {#if !items}<p class="muted">…</p>{/if}
        {#each shown.slice(0, 200) as x (x.key)}
          <div class="li">{#if x.value.cover_image}<img src={x.value.cover_image} alt="" loading="lazy" />{/if}
            <span class="tt">{x.value.title}<span class="muted small">{x.value.price_fiat ? `${x.value.price_fiat} ${h.shop.value.currency || "USD"}` : ""}{x.value.stock != null ? ` · ${$t("hpInStock")}: ${x.value.stock}` : ""}</span></span>
            {#if pending(h, x.value.title, "edit")}<span class="muted small">⏳ {$t("hpWait")}</span>{:else}<button class="ghost" onclick={() => open(x)}>{$t("hpEdit")}</button>{/if}</div>
        {/each}
      {/if}
    {:else}
      <form class="one" onsubmit={x => { x.preventDefault(); sendNew(); }}>
        <p class="muted">{$t("hpNewHow")}</p>
        <div class="row">{#each n.photos as ph, i}<span class="ph"><img src={ph} alt="" /><button type="button" aria-label={$t("tmRemove")} onclick={() => n.photos.splice(i, 1)}>×</button></span>{/each}</div>
        {#if n.photos.length < 5}<label>{$t("hpPhotos")}<input type="file" accept="image/*" multiple onchange={pick} /></label>{/if}
        <label>{$t("title")}<input bind:value={n.title} maxlength="140" /></label>
        <label>{$t("description")}<textarea bind:value={n.description} rows="6" maxlength="5000"></textarea></label>
        <div class="row"><label>{$t("hpPrice")} ({h.shop.value.currency || "USD"})<input bind:value={n.price} inputmode="decimal" maxlength="10" /></label>
          <label>{$t("stock")}<input bind:value={n.stock} inputmode="numeric" maxlength="7" /></label></div>
        <button class="btn" disabled={busy}>{$t("hpSend")}</button>
      </form>
    {/if}
    {#if h.asked.length}<h2>{$t("hpAsked")}</h2>
      <ul>{#each h.asked.slice(0, 30) as a}<li><span class="muted">{new Date(a.time).toLocaleString()}</span> {$t(`ta_${a.a}` as any)}: {a.l}
        <span class={a.why ? "err" : a.why === "" ? "ok" : "muted"}>{a.why === null ? "⏳ " + $t("hpWait") : a.why ? $t(`tm_${a.why}` as any) : "✓ " + $t("tmDone")}</span></li>{/each}</ul>{/if}
  {/if}
{/if}

<style>
  .one { border: 1px solid var(--line); border-radius: 14px; padding: 16px; display: grid; gap: 12px; margin: 14px 0; }
  .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; } .row input { flex: 1; min-width: 160px; }
  .row label { flex: 1; min-width: 140px; }
  pre { margin: 4px 0; font: inherit; white-space: pre-wrap; }
  .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--line); flex-wrap: wrap; margin: 16px 0; }
  .tabs button { all: unset; cursor: pointer; padding: 10px 2px; font-weight: 600; color: var(--soft); border-bottom: 3px solid transparent; }
  .tabs button.on { color: var(--ink); border-color: var(--ink); } .tabs button:focus-visible { outline: 3px solid var(--blue); }
  .li { display: flex; gap: 14px; align-items: center; border-bottom: 1px solid var(--line); padding: 10px 0; } .li img { width: 56px; height: 56px; object-fit: cover; border-radius: 10px; }
  .tt { flex: 1; min-width: 0; display: grid; } .ph { position: relative; } .ph img { width: 84px; height: 84px; object-fit: cover; border-radius: 10px; }
  .ph button { position: absolute; top: 4px; right: 4px; border: 0; border-radius: 50%; width: 26px; height: 26px; background: #000c; color: #fff; cursor: pointer; font-size: 16px; line-height: 1; }
  .pick { display: flex; gap: 10px; align-items: center; } ul { padding-left: 18px; display: grid; gap: 4px; } .one > .btn { justify-self: start; }
</style>
