<script lang="ts">
  import type { Api, Item, Order, Product, Report, Store } from "../lib/api";
  import { b64, boxesOf, fiatTotal, isHotOrder, item, methodKey, sameHash, isPhysical, shipByDate, markShippedAt } from "../lib/api";
  import { checkPayment, orderTotal } from "../lib/eth";
  import { saveBytes, short } from "../lib/files";
  import { detailsLine, openOrderFile, orderDetails, type Details } from "../lib/orderdetails";
  import { parsePers } from "../lib/pers";
  import { fill, t } from "../lib/i18n";
  import { stripePaid } from "../lib/stripeconnect";
  import { splitGift } from "../lib/gift";
  import { printSlip } from "../lib/slip";
  import { loadLook } from "../lib/look";
  import { countryName } from "../lib/countries";
  import { packText, readOwn, skuFor } from "../lib/ownnotes";
  import type { NetSettings } from "../lib/settings";

  let { api, net }: { api: Api; net: NetSettings } = $props();

  type Row = {
    order: Item<Order>; title: string; delivered: boolean; status: string; busy: boolean;
    physical: boolean; paid: boolean; stripe: boolean; shipBy: number; address: string; contact: string; details: Details | null; asks: string[]; reports: Report[]; carrier: string; tracking: string; note: string;
  };
  let rows: Row[] = $state([]);
  // The seller's private notes on the listing (stock code, packed weight and size, where it is kept).
  function ownLine(r: Row) {
    const o = readOwn(b64(r.order.value.product_hash)), sku = skuFor(o, r.order.value.choices ?? []);
    return { text: [sku, packText(o), o.note].filter(Boolean).join(" · ") };
  }
  let loaded = $state(false);
  let hasShop = $state(false);
  let shop = $state<Item<Store> | null>(null);
  let wallet = $state("");
  let auto = $state((() => { try { return localStorage.getItem("peercraft.auto") !== "0"; } catch { return true; } })());
  $effect(() => { try { localStorage.setItem("peercraft.auto", auto ? "1" : "0"); } catch {} });

  // Orders the seller marked as paid by hand (kept on this computer).
  let handPaid: Record<string, 1> = (() => { try { return JSON.parse(localStorage.getItem("peercraft.paidOrders") ?? "{}"); } catch { return {}; } })();
  const saveHand = () => { try { localStorage.setItem("peercraft.paidOrders", JSON.stringify(handPaid)); } catch {} };
  /** Paid on the shop's Stripe page: Stripe confirms these, the seller has nothing to check. */
  const viaStripe = (o: Order) => o.method === "card" && !!o.web_ref && o.pay_note === "Stripe";

  async function load() {
    const stores = (await api.allStores()).filter((s: Item<Store>) => sameHash(s.author, api.me()));
    wallet = stores[0]?.value.wallet_address ?? "";
    hasShop = stores.length > 0;
    shop = stores[0] ?? null;
    const sales = (await api.mySales()).sort((a, b) => b.time - a.time);
    const reports = await api.reportsAboutMe().catch(() => [] as Item<Report>[]);
    const prev = Object.fromEntries(rows.map(r => [r.order.key, r]));
    const ask = sales.map(s => s.value).filter(viaStripe).map(o => o.web_ref!);
    const known = ask.length && stores[0] ? await stripePaid(stores[0].key, ask) : null;
    const confirmed = new Set(known?.paid ?? []);
    rows = await Promise.all(sales.map(async order => {
      const rec = await api.latestProduct(order.value.product_hash).catch(() => null);
      const product = rec ? item<Product>(rec).value : null;
      const old = prev[order.key];
      const stripe = !!order.value.web_ref && confirmed.has(order.value.web_ref);
      const paid = old?.paid || stripe || !!handPaid[order.key];
      const physical = isPhysical(product) || !!order.value.ship_to;
      return {
        order,
        title: product?.title ?? "…",
        delivered: await api.isDelivered(order.hash).catch(() => false),
        status: old?.status ?? "",
        busy: false,
        physical,
        shipBy: shipByDate(order.time, product?.processing_days ?? 3),
        paid, stripe: stripe || !!old?.stripe,
        reports: reports.filter(x => sameHash(x.value.order_hash, order.hash)).map(x => x.value),
        address: old?.address || (paid && physical ? (await api.readShipTo(order.hash).catch(() => null)) ?? "" : ""),
        contact: old?.contact ?? (order.value.contact ? (await api.readContact(order.hash).catch(() => null)) ?? "" : ""),
        details: await orderDetails(api, order),
        asks: product ? boxesOf(product).map(f => parsePers(f.prompt).text) : [],
        carrier: old?.carrier ?? "",
        tracking: old?.tracking ?? "",
        note: old?.note ?? "",
      };
    }));
    loaded = true;
    if (auto) for (const r of rows) if (!r.delivered && !r.paid && isHotOrder(r.order.value)) await verify(r);
    // Digital files paid on Stripe go out by themselves.
    if (auto) for (const r of rows) if (!r.delivered && !r.physical && r.stripe) await confirmPaid(r);
  }

  /** The same transaction may only pay for one order. */
  function firstUse(r: Row) {
    const tx = r.order.value.tx_hash.toLowerCase();
    const same = rows.filter(x => x.order.value.tx_hash.toLowerCase() === tx).sort((a, b) => a.order.time - b.order.time);
    return same[0].order.key === r.order.key;
  }

  async function verify(r: Row) {
    if (r.busy || r.delivered || r.paid || !wallet) return;
    if (!firstUse(r)) { r.status = $t("dupTx"); return; }
    r.busy = true;
    try {
      const o = r.order.value;
      const due = r.physical ? orderTotal(o.price_hot, o.quantity ?? 1, o.shipping_hot ?? "") : o.price_hot;
      const res = await checkPayment(net, o.tx_hash, o.buyer_wallet, wallet, due);
      if (res.ok && r.physical) {
        r.paid = true;
        r.status = "";
        r.address = (await api.readShipTo(r.order.hash).catch(() => null)) ?? "";
      } else if (res.ok) {
        await api.deliver(r.order.hash);
        markShippedAt(r.order.key);
        r.delivered = true;
        r.status = "";
      } else r.status = res.pending ? $t("pending") : res.reason;
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  /** Card and PayPal: the seller checks their own account, then confirms here. */
  async function confirmPaid(r: Row) {
    if (r.busy) return;
    r.busy = true;
    try {
      if (r.physical) {
        r.paid = true;
        if (!r.stripe) { handPaid[r.order.key] = 1; saveHand(); }
        r.address = (await api.readShipTo(r.order.hash).catch(() => null)) ?? "";
      } else {
        await api.deliver(r.order.hash);
        markShippedAt(r.order.key);
        r.delivered = true;
      }
      r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  let fileMsg: Record<string, string> = $state({});
  async function getFile(r: Row, f: Details["files"][number]) {
    fileMsg[r.order.key] = "";
    const data = await openOrderFile(api, f).catch(() => null);
    if (data) saveBytes(f.n, f.m || "application/octet-stream", data); else fileMsg[r.order.key] = $t("orderFileLate");
  }
  function markByHand(r: Row) { if (!viaStripe(r.order.value) || confirm($t("sureByHand"))) confirmPaid(r); }
  function undoPaid(r: Row) { delete handPaid[r.order.key]; saveHand(); r.paid = false; }

  function amount(o: Order) {
    if (!isHotOrder(o)) return `${fiatTotal(o.price_fiat ?? "", o.quantity || 1, o.shipping_fiat ?? "", o.discount_percent || o.bundle_percent || 0, o.sale_percent ?? 0)} ${o.currency ?? ""}`;
    return (o.ship_to ? orderTotal(o.price_hot, o.quantity ?? 1, o.shipping_hot ?? "") : o.price_hot) + " HOT";
  }

  /** Pickup orders: the buyer came, paid and took the item. */
  async function handedOver(r: Row) {
    if (r.busy) return;
    r.busy = true;
    try {
      await api.shipOrder(r.order.hash, { carrier: "Pickup", tracking: "", note: $t("handedOverNote") });
      markShippedAt(r.order.key);
      r.delivered = true;
      r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  async function ship(r: Row) {
    if (r.busy) return;
    if (!r.carrier.trim() && !r.tracking.trim()) { r.status = $t("carrier"); return; }
    r.busy = true;
    try {
      await api.shipOrder(r.order.hash, { carrier: r.carrier.trim(), tracking: r.tracking.trim(), note: r.note.trim() });
      markShippedAt(r.order.key);
      r.delivered = true;
      r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const DAY = 86400000;
  let tab = $state<"new" | "done" | "all">("new");
  let when = $state<"all" | "late" | "today" | "tomorrow" | "week">("all");
  let how = $state<"all" | "hot" | "card" | "paypal" | "cash">("all");
  let q = $state("");
  let country = $state("");
  let order = $state<"ship" | "new" | "old" | "country">("ship");
  let countries = $derived([...new Set(rows.map(r => r.order.value.ship_country ?? "").filter(Boolean))].map(c => [c, countryName(c)]).sort((a, b) => a[1].localeCompare(b[1])));

  let copiedKey = $state("");
  async function copyAddress(r: Row) {
    await navigator.clipboard.writeText(splitGift(r.address).address);
    copiedKey = r.order.key; setTimeout(() => (copiedKey = ""), 1500);
  }
  /** One slip for the parcel: everything the buyer took in the same basket. A gift shows no prices. */
  async function slip(r: Row) {
    const o = r.order.value, { address, gift } = splitGift(r.address);
    const all = o.basket ? rows.filter(x => x === r || (x.order.value.basket === o.basket && x.physical && x.contact === r.contact && x.address === r.address)) : [r];
    const look = shop ? await loadLook(shop.key) : null;
    printSlip({
      shop: shop?.value.name ?? "PeerCraft", logo: shop?.value.logo ?? "", title: $t("slTitle"), date: new Date(r.order.time).toLocaleDateString(),
      to: address, toLabel: $t("shipTo"),
      items: all.map(x => ({ name: x.title, qty: `${x.order.value.quantity ?? 1} ×`, price: gift === null ? amount(x.order.value) : "",
        more: [x.order.value.choices?.filter(Boolean).join(" · ") ?? "", detailsLine(x.details)].filter(Boolean) })),
      gift: gift ?? "", giftLabel: "🎁", thanks: look?.thanks ?? "", site: "peer-craft.com",
    });
  }
  const open = (r: Row) => !r.delivered;

  // The seller's own steps between "new" and "shipped", like "Packing". Kept on this computer.
  const keep = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };
  let stages: string[] = $state(keep("peercraft.orderStages", ["Making", "Packing", "Ready to ship"]));
  let stageOf: { [k: string]: string } = $state(keep("peercraft.orderStageOf", {}));
  $effect(() => { try { localStorage.setItem("peercraft.orderStages", JSON.stringify(stages)); localStorage.setItem("peercraft.orderStageOf", JSON.stringify(stageOf)); } catch {} });
  let stage = $state("all");
  let editStages = $state(false);
  let stagesText = $state("");
  function saveStages() {
    stages = [...new Set(stagesText.split(",").map(x => x.trim()).filter(Boolean))].slice(0, 10);
    if (stage !== "all" && stage !== "none" && !stages.includes(stage)) stage = "all";
    editStages = false;
  }
  function whenOf(r: Row): "late" | "today" | "tomorrow" | "week" | "later" {
    const today = dayStart(Date.now()), d = dayStart(r.shipBy);
    if (d < today) return "late";
    if (d === today) return "today";
    if (d === today + DAY) return "tomorrow";
    return d <= today + 7 * DAY ? "week" : "later";
  }
  let counts = $derived({
    late: rows.filter(r => open(r) && r.physical && whenOf(r) === "late").length,
    today: rows.filter(r => open(r) && r.physical && whenOf(r) === "today").length,
    reports: rows.filter(r => r.reports.length && open(r)).length,
    toCheck: rows.filter(r => open(r) && !r.paid && r.order.value.method !== "cash").length,
  });
  let shown = $derived(rows.filter(r =>
    (tab === "all" || (tab === "new") === open(r)) &&
    (when === "all" || (r.physical && open(r) && (when === "week" ? ["late", "today", "tomorrow", "week"].includes(whenOf(r)) : whenOf(r) === when))) &&
    (how === "all" || (how === "hot" ? isHotOrder(r.order.value) : r.order.value.method === how)) &&
    (!country || r.order.value.ship_country === country) &&
    (stage === "all" || (stage === "none" ? !stageOf[r.order.key] : stageOf[r.order.key] === stage)) &&
    (!q.trim() || [r.title, r.order.value.pay_note ?? "", r.contact, r.order.value.discount_code ?? "", (r.order.value.choices ?? []).join(" "), detailsLine(r.details)].join(" ").toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => order === "country" ? (a.order.value.ship_country ?? "").localeCompare(b.order.value.ship_country ?? "") || a.shipBy - b.shipBy
      : order === "old" ? a.order.time - b.order.time : order === "ship" && tab === "new" ? a.shipBy - b.shipBy : b.order.time - a.order.time));
  /** Group open orders by ship-by day, like a to-do list. */
  let groups = $derived.by(() => {
    const out: { label: string; late: boolean; rows: Row[] }[] = [];
    for (const r of shown) {
      const label = tab === "new" && order === "ship" && r.physical ? fmtDay(r.shipBy) : "";
      const g = out.at(-1);
      if (g && g.label === label) g.rows.push(r); else out.push({ label, late: tab === "new" && r.physical && whenOf(r) === "late", rows: [r] });
    }
    return out;
  });
  const fmtDay = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  load();
  const timer = setInterval(load, 30000);
  $effect(() => () => clearInterval(timer));
</script>

<h1>{$t("sales")}</h1>
{#if loaded && rows.length}
  <div class="kpis">
    <button class:hot={counts.late > 0} onclick={() => { tab = "new"; when = "late"; }}><b>{counts.late}</b>{$t("kLate")}</button>
    <button onclick={() => { tab = "new"; when = "today"; }}><b>{counts.today}</b>{$t("kToday")}</button>
    <button onclick={() => { tab = "new"; when = "all"; how = "all"; }}><b>{counts.toCheck}</b>{$t("kToCheck")}</button>
    <button class:hot={counts.reports > 0} onclick={() => { tab = "new"; when = "all"; }}><b>{counts.reports}</b>{$t("kReports")}</button>
  </div>
  <div class="otabs" role="tablist">
    <button role="tab" aria-selected={tab === "new"} class:on={tab === "new"} onclick={() => (tab = "new")}>{$t("oNew")} <span>{rows.filter(open).length}</span></button>
    <button role="tab" aria-selected={tab === "done"} class:on={tab === "done"} onclick={() => (tab = "done")}>{$t("oDone")} <span>{rows.filter(r => !open(r)).length}</span></button>
    <button role="tab" aria-selected={tab === "all"} class:on={tab === "all"} onclick={() => (tab = "all")}>{$t("all")} <span>{rows.length}</span></button>
    <input class="osearch" type="search" bind:value={q} placeholder={$t("oSearch")} aria-label={$t("oSearch")} />
  </div>
  <div class="ofilters">
    <label>{$t("oShipBy")}<select bind:value={when}>
      <option value="all">{$t("all")}</option><option value="late">{$t("kLate")}</option><option value="today">{$t("oToday")}</option>
      <option value="tomorrow">{$t("oTomorrow")}</option><option value="week">{$t("oWeek")}</option></select></label>
    <label>{$t("oPayment")}<select bind:value={how}>
      <option value="all">{$t("all")}</option><option value="card">{$t("mCard")}</option><option value="paypal">{$t("mPaypal")}</option>
      <option value="cash">{$t("mCash")}</option><option value="hot">{$t("mHot")}</option></select></label>
    <label>{$t("oStage")}<select bind:value={stage}>
      <option value="all">{$t("all")}</option><option value="none">{$t("oNoStage")}</option>
      {#each stages as st}<option value={st}>{st} ({rows.filter(r => open(r) && stageOf[r.order.key] === st).length})</option>{/each}</select></label>
    {#if countries.length}<label>{$t("oCountry")}<select bind:value={country}>
      <option value="">{$t("all")}</option>{#each countries as [c, n]}<option value={c}>{n}</option>{/each}</select></label>{/if}
    <label>{$t("sortBy")}<select bind:value={order}>
      <option value="ship">{$t("oShipBy")}</option><option value="new">{$t("sortNew")}</option><option value="old">{$t("sortOld")}</option>
      {#if countries.length > 1}<option value="country">{$t("oCountry")}</option>{/if}</select></label>
    <button class="ghost" onclick={() => { stagesText = stages.join(", "); editStages = !editStages; }} aria-expanded={editStages}>{$t("oEditStages")}</button>
    <label class="check"><input type="checkbox" bind:checked={auto} /> {$t("autoDeliver")}</label>
  </div>
  {#if editStages}
    <div class="stagebox">
      <label>{$t("oStagesLabel")}<input bind:value={stagesText} placeholder="Making, Packing, Ready to ship" /></label>
      <button class="btn" onclick={saveStages}>{$t("save")}</button>
    </div>
  {/if}
{:else}
  <label class="check"><input type="checkbox" bind:checked={auto} /> {$t("autoDeliver")}</label>
{/if}
{#if !loaded}<p class="muted">…</p>
{:else if !hasShop}<div class="empty">{$t("needShop")}</div>
{:else if !rows.length}<div class="empty">{$t("noSales")}</div>
{:else if !shown.length}<div class="empty">{$t("noMatch")}</div>
{:else}
  <div class="scroll"><table>
    <thead><tr><th>{$t("title")}</th><th>{$t("total")}</th><th>{$t("oBuyer")}</th><th>{$t("oPayment")}</th><th></th></tr></thead>
    {#each groups as g}
    <tbody>
      {#if g.label}<tr class="grp" class:late={g.late}><th colspan="5">{$t("oShipBy")} {g.label}{#if g.late} · {$t("kLate")}{/if} ({g.rows.length})</th></tr>{/if}
      {#each g.rows as r (r.order.key)}
        {@const own = ownLine(r)}
        {@const to = splitGift(r.address)}
        <tr>
          <td>{r.title}{#if own.text}<div class="small">{own.text}</div>{/if}<div class="muted small">{$t("oOrdered")} {new Date(r.order.time).toLocaleDateString()}{#if r.physical && open(r)} · {$t("oShipBy")} {fmtDay(r.shipBy)}{/if}</div>
            {#each r.reports as rep}<div class="small err">⚑ {$t(("r_" + rep.reason) as any)}: {rep.message}</div>{/each}
            {#if open(r) && stages.length}
              <select class="stagesel" aria-label={$t("oStage")} value={stageOf[r.order.key] ?? ""} onchange={e => { const v = (e.currentTarget as HTMLSelectElement).value; if (v) stageOf[r.order.key] = v; else delete stageOf[r.order.key]; stageOf = { ...stageOf }; }}>
                <option value="">{$t("oNoStage")}</option>{#each stages as st}<option value={st}>{st}</option>{/each}
              </select>
            {/if}</td>
          <td>{amount(r.order.value)}
            {#if r.physical}<div class="muted small">× {r.order.value.quantity ?? 1}</div>{/if}
            {#if r.order.value.choices?.length}<div class="choice">{r.order.value.choices.join(" · ")}</div>{/if}
            {#if r.details}
              {#each r.order.value.answered ?? [] as yes, i}{#if yes}<div class="choice pers">✎ {#if r.asks[i]}<span class="muted small">{r.asks[i]}:</span> {/if}{r.details.answers[i]}
                {#each r.details.files.filter(f => f.b === i) as f}<button class="link" onclick={() => getFile(r, f)}>⬇ {f.n}</button>{/each}</div>{/if}{/each}
              {#if fileMsg[r.order.key]}<div class="small err">{fileMsg[r.order.key]}</div>{/if}
            {:else if r.order.value.answered?.some(Boolean)}<div class="choice pers">✎ {$t("persLate")}</div>{/if}
            {#if r.order.value.ship_country}<div class="muted small">→ {r.order.value.ship_country}</div>{/if}</td>
          {#if isHotOrder(r.order.value)}
            <td><code>{short(r.order.value.buyer_wallet)}</code></td>
            <td>HOT · <a href={net.explorer + r.order.value.tx_hash} target="_blank" rel="noreferrer"><code>{short(r.order.value.tx_hash)}</code></a></td>
          {:else}
            <td class="small">{r.order.value.pay_note || "—"}
              {#if r.contact}<div><a href={"mailto:" + r.contact}>{r.contact}</a></div>{/if}
              {#if r.order.value.web_ref}<div class="muted">{$t("webOrder")}</div>{/if}</td>
            <td>{$t(methodKey(r.order.value.method) as any)}
              {#if r.order.value.discount_code}<div class="muted small">{r.order.value.discount_code} −{r.order.value.discount_percent}%</div>{/if}
              {#if r.order.value.bundle_percent}<div class="muted small">{$t("pBundleT")} −{r.order.value.bundle_percent}%</div>{/if}
              {#if (r.order.value.basket_items ?? 0) > 1}<div class="muted small">{fill($t("basketOf"), r.order.value.basket_items ?? 0, `${r.order.value.basket_total} ${r.order.value.currency ?? ""}`)}</div>{/if}</td>
          {/if}
          <td>
            {#if r.delivered}<span class="ok">✓ {r.order.value.method === "cash" ? $t("handedOver") : r.physical ? $t("shipped") : $t("delivered")}</span>
            {:else if r.order.value.method === "cash"}
              <div class="muted small">{$t("pickupOrder")}</div>
              <button class="btn" disabled={r.busy} onclick={() => handedOver(r)}>{$t("markHandedOver")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}
            {:else if r.paid}
              <div class="ship">
                <span class="ok">✓ {$t(r.stripe ? "paidStripe" : "paidShip")}</span>
                {#if !r.stripe && !isHotOrder(r.order.value)}<div class="muted small">{$t("markedByYou")} <button class="link" onclick={() => undoPaid(r)}>{$t("undoPaid")}</button></div>{/if}
                <div class="small"><b>{$t("shipTo")}</b><pre>{to.address || "…"}</pre></div>
                {#if to.gift !== null}<div class="small giftm"><b>🎁 {$t("giftT")}</b>{#if to.gift}<pre>{to.gift}</pre>{/if}</div>{/if}
                {#if to.address}<div class="acts2"><button class="link" onclick={() => copyAddress(r)}>{copiedKey === r.order.key ? $t("copied") : $t("slCopy")}</button>
                  <button class="link" onclick={() => slip(r)}>{$t("slPrint")}</button></div>{/if}
                <input placeholder={$t("carrier")} bind:value={r.carrier} maxlength="100" />
                <input placeholder={$t("tracking")} bind:value={r.tracking} maxlength="200" />
                <input placeholder={$t("note")} bind:value={r.note} maxlength="1000" />
                <button class="btn" disabled={r.busy} onclick={() => ship(r)}>{$t("markShipped")}</button>
                {#if r.status}<div class="small err">{r.status}</div>{/if}
              </div>
            {:else if !isHotOrder(r.order.value)}
              <b class="unpaid">{$t("notPaidYet")}</b>
              <div class="muted small">{$t(viaStripe(r.order.value) ? "stripeTells" : "checkMoney")}</div>
              <button class={viaStripe(r.order.value) ? "link" : "ghost"} disabled={r.busy} onclick={() => markByHand(r)}>{$t("markPaid")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}
            {:else}<button class="ghost" disabled={r.busy} onclick={() => verify(r)}>{$t("check")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}{/if}
          </td>
        </tr>
      {/each}
    </tbody>
    {/each}
  </table></div>
{/if}

<style>
  .giftm { border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; }
  .acts2 { display: flex; gap: 14px; flex-wrap: wrap; }
  .unpaid { color: var(--bad); }
  .pers { white-space: pre-wrap; }
  .stagesel { width: auto; margin-top: 6px; padding: 4px 8px; font-size: 13px; }
  .stagebox { display: flex; gap: 10px; align-items: end; margin-bottom: 16px; flex-wrap: wrap; }
  .stagebox label { display: grid; gap: 4px; flex: 1; min-width: 260px; font-weight: 600; }
  .check { display: flex; gap: 8px; align-items: center; margin-bottom: 16px; }
  .check input { width: auto; margin: 0; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 6px 0 20px; }
  .kpis button { all: unset; cursor: pointer; border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; display: grid; gap: 2px; }
  .kpis button:focus-visible { outline: 3px solid var(--blue); }
  .kpis b { font-size: 28px; }
  .kpis .hot { border-color: var(--bad); color: var(--bad); }
  .otabs { display: flex; gap: 22px; align-items: center; flex-wrap: wrap; border-bottom: 1px solid var(--line); margin-bottom: 14px; }
  .otabs button { all: unset; cursor: pointer; padding: 10px 0; border-bottom: 2px solid transparent; }
  .otabs button.on { border-bottom-color: var(--ink); font-weight: 700; }
  .otabs span { color: var(--soft); font-weight: 400; }
  .osearch { margin-left: auto; max-width: 300px; border-radius: 999px; }
  .ofilters { display: flex; gap: 16px; flex-wrap: wrap; align-items: end; margin-bottom: 10px; }
  .ofilters label { display: grid; gap: 4px; font-size: 14px; }
  .ofilters .check { display: flex; margin: 0; }
  .grp th { background: var(--card); font-size: 14px; }
  .grp.late th { color: var(--bad); }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  .ok { color: var(--ok); font-weight: 600; white-space: nowrap; }
  .scroll { overflow-x: auto; }
  .ship { display: grid; gap: 6px; min-width: 220px; }
  .ship pre { margin: 4px 0 0; white-space: pre-wrap; font: inherit; }
  .choice { font-weight: 700; font-size: 14px; }
</style>
