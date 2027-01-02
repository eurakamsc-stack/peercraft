<script lang="ts">
  import { tellPaid } from "../lib/paid";
  import Cover from "./Cover.svelte";
  import { focusOf } from "../lib/more";
  import type { Api, Item, Order, OrderMarks, Product, Report, Shipment, Store } from "../lib/api";
  import { b64, boxesOf, isHotOrder, item, methodKey, NO_MARKS, orderCents, orderFiat, sameHash, isPhysical, shipByDate, markShippedAt } from "../lib/api";
  import { checkPayment, orderTotal } from "../lib/eth";
  import PastHistory from "./PastHistory.svelte";
  import { saveBytes, short } from "../lib/files";
  import { detailsLine, openOrderFile, orderDetails, type Details } from "../lib/orderdetails";
  import { parsePers } from "../lib/pers";
  import { fill, t } from "../lib/i18n";
  import { stripePaid, stripeRefund } from "../lib/stripeconnect";
  import { orderAsks, type OrderAsk } from "../lib/orderask";
  import { lateBack, lateState, newDate } from "../lib/late";
  import { isBlockedAgent } from "../lib/block";
  import { isIyziLink } from "../lib/iyzico";
  import IyziPay from "./IyziPay.svelte";
  import { splitGift } from "../lib/gift";
  import { printSlips, type Slip } from "../lib/slip";
  import { loadLook } from "../lib/look";
  import { countryName } from "../lib/countries";
  import { packText, readOwn, skuFor } from "../lib/ownnotes";
  import type { NetSettings } from "../lib/settings";
  import { isFreeOrder } from "../lib/free";

  let { api, net }: { api: Api; net: NetSettings } = $props();

  type Row = {
    order: Item<Order>; product: Product | null; title: string; delivered: boolean; status: string; busy: boolean;
    physical: boolean; paid: boolean; stripe: boolean; free: boolean; shipBy: number; address: string; contact: string; details: Details | null; asks: string[]; reports: Report[]; marks: OrderMarks; parcels: Shipment[]; carrier: string; tracking: string; note: string;
  };
  let rows: Row[] = $state([]);
  // The seller's private notes on the listing (stock code, packed weight and size, where it is kept).
  function ownLine(r: Row) {
    const o = readOwn(b64(r.order.value.product_hash)), sku = skuFor(o, r.order.value.choices ?? []);
    return { text: [sku, packText(o), o.note].filter(Boolean).join(" · ") };
  }
  // Buyers who ask to cancel or return (lib/orderask.ts). Answered once the order is cancelled or refunded.
  let asked = $state<Record<string, OrderAsk>>({});
  const askOf = (r: Row) => (r.marks.cancelled || r.marks.refunded || moneyBack(r) || (asked[r.order.key]?.kind === "cancel" && r.delivered) ? null : asked[r.order.key] ?? null);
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
  let lateRefunded = $state(new Set<string>()), lateDates = $state<Record<string, number>>({});
  let ndPick = $state<Record<string, string>>({}), ndMsg = $state<Record<string, string>>({});
  async function saveNewDate(r: { order: Item<Order> }) {
    const ref = r.order.value.web_ref, day = ndPick[r.order.key];
    if (!shop || !ref || !day) return;
    const when = new Date(day + "T12:00:00").getTime();
    const err = await newDate(shop.key, ref, when);
    if (!err) lateDates = { ...lateDates, [ref]: when };
    ndMsg = { ...ndMsg, [r.order.key]: err ? fill($t("ndErr"), err) : fill($t("ndSaved"), new Date(when).toLocaleDateString()) };
  }
  /** The late-order rule gave this order's money back: it is closed, nothing is left to send. */
  const moneyBack = (r: Row) => !r.delivered && !!r.order.value.web_ref && (lateRefunded.has(r.order.value.web_ref) || lateBack(r.order.value.web_ref));
  /** Writes the usual "refunded" mark on such an order, once, for what was not refunded before:
   *  statements and the buyer's order then show it like any other refund. */
  const noting = new Set<string>();
  async function noteLateRefund(r: Row) {
    if (noting.has(r.order.key)) return;
    noting.add(r.order.key);
    try {
      const marks = await api.orderMarks(r.order.hash);
      const left = orderCents(r.order.value) - marks.refunded;
      if (left > 0 && !marks.cancelled) { await api.markOrder(r.order.hash, "refunded", (left / 100).toFixed(2)); r.marks = await api.orderMarks(r.order.hash); }
      else r.marks = marks;
    } catch { noting.delete(r.order.key); }
  }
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
      const delivered = await api.isDelivered(order.hash).catch(() => false);
      return {
        order, marks: await api.orderMarks(order.hash).catch(() => NO_MARKS),
        // A parcel never changes: only the number of them can.
        parcels: delivered && physical ? await api.parcels(order.hash).catch(() => old?.parcels ?? []) : [],
        product, title: product?.title ?? "…",
        delivered,
        status: old?.status ?? "",
        busy: false,
        physical,
        shipBy: shipByDate(order.time, product?.processing_days ?? 3),
        paid, stripe: stripe || !!old?.stripe, free: isFreeOrder(order.value, product),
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
    if (stores[0]) asked = await orderAsks(api, stores[0], rows).catch(() => asked);
    loaded = true;
    // The late-order rule (lib/late.ts): orders it refunded, and new dates agreed with buyers.
    // Asked for card orders still waiting to be sent (in pages, however many there are).
    const waiting = rows.filter(r => r.stripe && r.physical && !r.delivered && !r.marks.cancelled && r.order.value.web_ref);
    if (waiting.length && stores[0]) {
      const late = await lateState(stores[0].key, waiting.map(r => r.order.value.web_ref!));
      lateRefunded = new Set(late.refunded);
      if (late.ok) lateDates = late.dates;
      for (const r of rows) if (moneyBack(r)) await noteLateRefund(r);
    }
    if (auto) for (const r of rows) if (open(r) && !r.paid && isHotOrder(r.order.value)) await verify(r);
    // Digital files paid on Stripe go out by themselves.
    if (auto) for (const r of rows) if (open(r) && !r.physical && r.stripe) await confirmPaid(r);
    // Free downloads (lib/free.ts) have nothing to check: the file goes out by itself too.
    if (auto) for (const r of rows) if (open(r) && !r.physical && r.free && !r.delivered) await confirmPaid(r);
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
        if (!r.stripe) { handPaid[r.order.key] = 1; saveHand(); void tellPaid(api, r.order.hash, true).catch(() => {}); }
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
  /** What the buyer paid for the whole basket, shipping included: the amount to look for in the
   *  seller's account. (`basket_total` is without shipping; used only when part of the basket isn't here.) */
  const basketPaid = (r: Row) => {
    const o = r.order.value, all = rows.filter(x => x.order.value.basket === o.basket && x.contact === r.contact);
    const here = all.reduce((n, x) => n + (x.physical ? x.order.value.quantity ?? 1 : 1), 0);
    const sum = o.basket && here >= (o.basket_items ?? 0) ? (all.reduce((n, x) => n + orderCents(x.order.value), 0) / 100).toFixed(2) : o.basket_total;
    return `${sum} ${o.currency ?? ""}`;
  };
  /** One iyzico link pays the whole basket: the card orders of this basket that are still open. */
  const iyziGroup = (r: Row) => (r.order.value.basket
    ? rows.filter(x => x.order.value.basket === r.order.value.basket && x.order.value.method === "card" && !x.marks.cancelled).map(x => x.order)
    : [r.order]);
  function undoPaid(r: Row) { delete handPaid[r.order.key]; saveHand(); r.paid = false; void tellPaid(api, r.order.hash, false).catch(() => {}); }

  function amount(o: Order, free = false) {
    if (free) return $t("freeOrder");
    if (!isHotOrder(o)) return `${orderFiat(o)} ${o.currency ?? ""}`;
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
    if (r.busy || moneyBack(r)) return;
    if (!r.carrier.trim() && !r.tracking.trim()) { r.status = $t("needCarrier"); return; }
    r.busy = true;
    try {
      await api.shipOrder(r.order.hash, { carrier: r.carrier.trim(), tracking: r.tracking.trim(), note: r.note.trim() });
      markShippedAt(r.order.key);
      r.delivered = true;
      r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }

  // Cancel, refund and further parcels: which order's small form is open, and what is typed in it.
  let form = $state<{ key: string; kind: "cancel" | "refund" | "parcel"; amount: string; carrier: string; tracking: string; note: string } | null>(null);
  function openForm(r: Row, kind: "cancel" | "refund" | "parcel") {
    const left = Math.max(0, orderCents(r.order.value) - r.marks.refunded);
    form = { key: r.order.key, kind, amount: isHotOrder(r.order.value) ? "" : (left / 100).toFixed(2), carrier: "", tracking: "", note: "" };
    r.status = "";
  }
  async function sendForm(r: Row) {
    if (!form || r.busy) return;
    const f = $state.snapshot(form);
    if (f.kind === "refund" && !(/^\d+([.,]\d{1,2})?$/.test(f.amount.trim()) && Number(f.amount.replace(",", ".")) > 0)) { r.status = $t("cdBadAmount"); return; }
    if (f.kind === "parcel" && !f.carrier.trim() && !f.tracking.trim()) { r.status = $t("needCarrier"); return; }
    r.busy = true;
    try {
      if (f.kind === "parcel") { await api.addParcel(r.order.hash, { carrier: f.carrier.trim(), tracking: f.tracking.trim(), note: f.note.trim() }); r.parcels = await api.parcels(r.order.hash); }
      else await api.markOrder(r.order.hash, f.kind === "cancel" ? "cancelled" : "refunded", f.kind === "cancel" ? "" : f.amount.trim().replace(",", "."));
      r.marks = await api.orderMarks(r.order.hash);
      form = null; r.status = "";
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }
  /** Card orders paid on the shop's Stripe page: the money goes back from the seller's own Stripe
   *  account (web/src/stripeconnect.js refund), then the refund is noted on the order as usual. */
  let rfOk: Record<string, string> = $state({});
  async function refundStripe(r: Row) {
    if (!form || r.busy || !shop || !r.order.value.web_ref) return;
    const f = $state.snapshot(form), amt = f.amount.trim().replace(",", ".");
    if (!(/^\d+(\.\d{1,2})?$/.test(amt) && Number(amt) > 0)) { r.status = $t("cdBadAmount"); return; }
    const left = Math.max(0, orderCents(r.order.value) - r.marks.refunded), cents = Math.round(Number(amt) * 100);
    const cur = r.order.value.currency ?? "";
    if (cents > left) { r.status = fill($t("rfTooMuch"), `${(left / 100).toFixed(2)} ${cur}`); return; }
    if (!confirm(fill($t("rfConfirm"), `${amt} ${cur}`))) return;
    r.busy = true; r.status = "";
    try {
      const res = await stripeRefund(shop.key, r.order.value.web_ref, cents);
      if (!res.ok) { r.status = fill($t("rfFailed"), res.error); r.busy = false; return; }
      await api.markOrder(r.order.hash, "refunded", (cents / 100).toFixed(2));
      r.marks = await api.orderMarks(r.order.hash);
      rfOk[r.order.key] = fill($t("rfDone"), `${amt} ${cur}`) + (res.gift ? " " + fill($t("rfGift"), `${(res.gift / 100).toFixed(2)} ${cur}`) : "");
      form = null;
    } catch (e: any) { r.status = e?.message ?? String(e); }
    r.busy = false;
  }
  async function takeBack(r: Row, event: Uint8Array) {
    if (!confirm($t("evUndoAsk"))) return;
    try { await api.unmarkOrder(event); r.marks = await api.orderMarks(r.order.hash); } catch (e: any) { r.status = e?.message ?? String(e); }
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
  const slip = async (r: Row) => printSlips([await slipOf(r)]);
  async function slipOf(r: Row): Promise<Slip> {
    const o = r.order.value, { address, gift } = splitGift(r.address);
    const all = o.basket ? rows.filter(x => x === r || (x.order.value.basket === o.basket && x.physical && x.contact === r.contact && x.address === r.address)) : [r];
    const look = shop ? await loadLook(shop.key) : null;
    return {
      shop: shop?.value.name ?? "PeerCraft", logo: shop?.value.logo ?? "", title: $t("slTitle"), date: new Date(r.order.time).toLocaleDateString(),
      to: address, toLabel: $t("shipTo"),
      items: all.map(x => ({ name: x.title, qty: `${x.order.value.quantity ?? 1} ×`, price: gift === null ? amount(x.order.value) : "",
        more: [x.order.value.choices?.filter(Boolean).join(" · ") ?? "", detailsLine(x.details)].filter(Boolean) })),
      gift: gift ?? "", giftLabel: "🎁", extra: all.flatMap(x => extras(x.order.value)), thanks: look?.thanks ?? "", site: "peer-craft.com",
    };
  }
  // Several orders at once: picked with the boxes in front of them.
  let picked = $state<string[]>([]);
  let chosen = $derived(rows.filter(r => picked.includes(r.order.key)));
  let toPay = $derived(chosen.filter(r => open(r) && !r.paid && !r.free && !isHotOrder(r.order.value) && r.order.value.method !== "cash" && !viaStripe(r.order.value)));
  let toPrint = $derived(chosen.filter(r => r.physical && splitGift(r.address).address).filter((r, i, l) => !r.order.value.basket || l.findIndex(x => x.order.value.basket === r.order.value.basket && x.address === r.address) === i));
  async function payAll() {
    if (!confirm(fill($t("orPaidAsk"), toPay.length))) return;
    for (const r of [...toPay]) await confirmPaid(r);
  }
  const printAll = async () => printSlips(await Promise.all(toPrint.map(slipOf)));
  /** Write to the buyer of an order made in the app (website buyers are answered by e-mail or from Messages). */
  let writeKey = $state(""), writeText = $state(""), wroteKey = $state("");
  async function write(r: Row) {
    r.status = "";
    try { await api.sendMessage(r.order.author, writeText.trim(), r.order.hash); wroteKey = r.order.key; writeKey = ""; writeText = ""; }
    catch (e: any) { r.status = e?.message ?? String(e); }
  }
  /** What the buyer chose besides the item: faster shipping, gift wrap. */
  const extras = (o: Order) => [o.ship_upgrade ? `🚀 ${o.ship_upgrade}` : "", o.gift_wrap ? `🎀 ${$t("gwT")}` : ""].filter(Boolean);
  const open = (r: Row) => !r.delivered && !r.marks.cancelled && !moneyBack(r);

  // The seller's own steps between "new" and "shipped", like "Packing". Kept on this computer.
  const keep = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? d; } catch { return d; } };
  let stages: string[] = $state(keep("peercraft.orderStages", ["Making", "Packing", "Ready to ship"]));
  let stageOf: { [k: string]: string } = $state(keep("peercraft.orderStageOf", {}));
  $effect(() => { try { localStorage.setItem("peercraft.orderStages", JSON.stringify(stages)); localStorage.setItem("peercraft.orderStageOf", JSON.stringify(stageOf)); } catch {} });
  let stage = $state("all");
  let showF = $state(false); // on a phone the filters open with a button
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
    asks: rows.filter(r => askOf(r)).length,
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
  {#if counts.asks}<p class="askn">↩ {fill($t("owCount"), counts.asks)}</p>{/if}
  <div class="otabs" role="tablist">
    <button role="tab" aria-selected={tab === "new"} class:on={tab === "new"} onclick={() => (tab = "new")}>{$t("oNew")} <span>{rows.filter(open).length}</span></button>
    <button role="tab" aria-selected={tab === "done"} class:on={tab === "done"} onclick={() => (tab = "done")}>{$t("oDone")} <span>{rows.filter(r => !open(r)).length}</span></button>
    <button role="tab" aria-selected={tab === "all"} class:on={tab === "all"} onclick={() => (tab = "all")}>{$t("all")} <span>{rows.length}</span></button>
    <input class="osearch" type="search" bind:value={q} placeholder={$t("oSearch")} aria-label={$t("oSearch")} />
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
{#if rows.length}<button class="ghost ofopen" aria-expanded={showF} onclick={() => (showF = !showF)}>☰ {$t("filters")}</button>{/if}
<div class:ocols={loaded && rows.length > 0}>
<div class="omain">
{#if !loaded}<p class="muted">…</p>
{:else if !hasShop}<div class="empty">{$t("needShop")}</div>
{:else if !rows.length}<div class="empty">{$t("noSales")}</div>
{:else if !shown.length}<div class="empty">{$t("noMatch")}</div>
{:else}
  <div class="bulk">
    <label class="all"><input type="checkbox" checked={shown.length > 0 && shown.every(r => picked.includes(r.order.key))} onchange={e => (picked = e.currentTarget.checked ? shown.map(r => r.order.key) : [])} /> {$t("selectAll") + (chosen.length ? ` (${chosen.length})` : "")}</label>
    <button class="ghost sm" disabled={!toPay.length} onclick={payAll}>{$t("markPaid") + (toPay.length ? ` (${toPay.length})` : "")}</button>
    <button class="ghost sm" disabled={!toPrint.length} onclick={printAll}>{$t("slPrint") + (toPrint.length ? ` (${toPrint.length})` : "")}</button>
  </div>
  <div class="olist">
    {#each groups as g}
    <section class="ogrp">
      {#if g.label}<h3 class="grp" class:late={g.late}>{$t("oShipBy")} {g.label}{#if g.late} · {$t("kLate")}{/if} ({g.rows.length})</h3>{/if}
      {#each g.rows as r (r.order.key)}
        {@const own = ownLine(r)}
        {@const ask = askOf(r)}
        {@const to = splitGift(r.address)}
        <article class="ord" class:sel={picked.includes(r.order.key)}>
          <input type="checkbox" aria-label={r.title} checked={picked.includes(r.order.key)} onchange={() => (picked = picked.includes(r.order.key) ? picked.filter(k => k !== r.order.key) : [...picked, r.order.key])} />
          <div class="opic"><Cover focus={focusOf(r.product)} src={r.product?.cover_image} category={r.product?.category} title={r.title} /></div>
          <div class="owhat"><b>{r.title}</b>{#if own.text}<div class="small">{own.text}</div>{/if}<div class="muted small">{$t("oOrdered")} {new Date(r.order.time).toLocaleDateString()}{#if r.physical && open(r)} · {$t("oShipBy")} {fmtDay(r.shipBy)}{/if}</div>
            {#each r.reports as rep}<div class="small err">⚑ {$t(("r_" + rep.reason) as any)}: {rep.message}</div>{/each}
            {#if ask}<div class="small ask"><b>↩ {$t(ask.kind === "cancel" ? "owSellCancel" : "owSellReturn")}</b> <span class="muted">{new Date(ask.at / 1000).toLocaleDateString()}</span>
              {#if ask.text}<p>“{ask.text}”</p>{/if}<span class="muted">{$t(ask.kind === "cancel" ? "owHowCancel" : "owHowReturn")}</span></div>{/if}
            {#if open(r) && stages.length}
              <select class="stagesel" aria-label={$t("oStage")} value={stageOf[r.order.key] ?? ""} onchange={e => { const v = (e.currentTarget as HTMLSelectElement).value; if (v) stageOf[r.order.key] = v; else delete stageOf[r.order.key]; stageOf = { ...stageOf }; }}>
                <option value="">{$t("oNoStage")}</option>{#each stages as st}<option value={st}>{st}</option>{/each}
              </select>
            {/if}</div>
          <div class="omoney"><b>{amount(r.order.value, r.free)}</b>
            {#if r.physical}<div class="muted small">× {r.order.value.quantity ?? 1}</div>{/if}
            {#if r.order.value.choices?.length}<div class="choice">{r.order.value.choices.join(" · ")}</div>{/if}
            {#if r.details}
              {#each r.order.value.answered ?? [] as yes, i}{#if yes}<div class="choice pers">✎ {#if r.asks[i]}<span class="muted small">{r.asks[i]}:</span> {/if}{r.details.answers[i]}
                {#each r.details.files.filter(f => f.b === i) as f}<button class="link" onclick={() => getFile(r, f)}>⬇ {f.n}</button>{/each}</div>{/if}{/each}
              {#if fileMsg[r.order.key]}<div class="small err">{fileMsg[r.order.key]}</div>{/if}
            {:else if r.order.value.answered?.some(Boolean)}<div class="choice pers">✎ {$t("persLate")}</div>{/if}
            {#each extras(r.order.value) as x}<div class="choice">{x}</div>{/each}
            {#if r.order.value.ship_country}<div class="muted small">→ {countryName(r.order.value.ship_country)}</div>{/if}
          {#if isHotOrder(r.order.value)}
            <div class="small"><code>{short(r.order.value.buyer_wallet)}</code></div>
            <div class="small">HOT · <a href={net.explorer + r.order.value.tx_hash} target="_blank" rel="noreferrer"><code>{short(r.order.value.tx_hash)}</code></a></div>
          {:else}
            <div class="small">{$t("oBuyer")}: {r.free ? $t("freePrice") : r.order.value.pay_note || "—"}
              {#if r.contact}<div><a href={"mailto:" + r.contact}>{r.contact}</a></div>{/if}
              {#if r.order.value.web_ref}<div class="muted">{$t("webOrder")}</div>{/if}</div>
            <div class="small">{$t(methodKey(r.order.value.method) as any)}
              {#if r.order.value.discount_code}<div class="muted small">{r.order.value.discount_code} {r.order.value.discount_percent ? `−${r.order.value.discount_percent}%` : r.order.value.discount_amount ? `−${r.order.value.discount_amount} ${r.order.value.currency}` : $t("freeShipping")}</div>{/if}
              {#if r.order.value.bundle_percent}<div class="muted small">{$t("pBundleT")} −{r.order.value.bundle_percent}%</div>{/if}
              {#if (r.order.value.basket_items ?? 0) > 1}<div class="muted small">{fill($t("basketOf"), r.order.value.basket_items ?? 0, basketPaid(r))}</div>{/if}</div>
          {/if}</div>
          <div class="odo">
            {#if r.marks.cancelled}<b class="unpaid">✕ {$t("evCancelled")}</b>
            {:else if r.delivered}<span class="ok">✓ {r.order.value.method === "cash" ? $t("handedOver") : r.physical ? $t("shipped") : $t("delivered")}</span>
              {#if r.order.value.method !== "cash"}{#each r.parcels as p}<div class="small">📦 {p.carrier} {p.tracking}</div>{/each}{/if}
            {:else if moneyBack(r)}
              <b class="unpaid">↩ {$t("lateRefunded")}</b>
              <div class="small">{$t("lateClosed")}</div>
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
                {#if r.stripe && r.physical && r.order.value.web_ref}
                  {#if lateDates[r.order.value.web_ref]}<div class="small">{fill($t("ndNow"), new Date(lateDates[r.order.value.web_ref]).toLocaleDateString())}</div>{/if}
                  <label class="small muted">{$t("ndLabel")} <input type="date" bind:value={ndPick[r.order.key]} min={new Date(Date.now() + 864e5).toISOString().slice(0, 10)} /></label>
                  <button class="link" disabled={!ndPick[r.order.key]} onclick={() => saveNewDate(r)}>{$t("ndSave")}</button>
                  {#if ndMsg[r.order.key]}<div class="small">{ndMsg[r.order.key]}</div>{/if}
                {/if}
              </div>
            {:else if !isHotOrder(r.order.value)}
              <b class="unpaid">{$t("notPaidYet")}</b>
              <div class="muted small">{$t(viaStripe(r.order.value) ? "stripeTells" : "checkMoney")}</div>
              {#if r.order.value.method === "card" && !viaStripe(r.order.value) && shop && isIyziLink(shop.value.card_link)}<IyziPay {api} order={r.order} orders={iyziGroup(r)} {shop} title={r.title} contact={r.contact} />{/if}
              <button class={viaStripe(r.order.value) ? "link" : "ghost"} disabled={r.busy} onclick={() => markByHand(r)}>{$t("markPaid")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}
            {:else}<button class="ghost" disabled={r.busy} onclick={() => verify(r)}>{$t("check")}</button>
              {#if r.status}<div class="small err">{r.status}</div>{/if}{/if}
            {#each r.marks.events as e}
              <div class="small"><span class="muted">{new Date(e.time).toLocaleDateString()}</span> {e.value.kind === "cancelled" ? $t("evCancelled") : fill($t("evRefunded"), `${e.value.amount} ${isHotOrder(r.order.value) ? "HOT" : r.order.value.currency}`)}
                {#if !(r.stripe && e.value.kind === "refunded")}<button class="link" onclick={() => takeBack(r, e.hash)}>{$t("undoPaid")}</button>{/if}</div>
            {/each}
            {#if rfOk[r.order.key]}<div class="small ok">✓ {rfOk[r.order.key]}</div>{/if}
            {#if isBlockedAgent(b64(r.order.author))}<div class="small muted">🚫 {$t("blkOrder")}</div>{/if}
            <div class="acts2 small">
              {#if !r.order.value.web_ref}<button class="link" onclick={() => { writeKey = writeKey === r.order.key ? "" : r.order.key; writeText = ""; }}>{$t("orWrite")}</button>{/if}
              {#if open(r)}<button class="link" onclick={() => openForm(r, "cancel")}>{$t("evCancel")}</button>{/if}
              {#if !r.free && !moneyBack(r) && (!open(r) || r.stripe)}<button class="link" onclick={() => openForm(r, "refund")}>{$t("evRefund")}</button>{/if}
              {#if r.delivered && r.physical && r.order.value.method !== "cash" && r.parcels.length < 10}<button class="link" onclick={() => openForm(r, "parcel")}>{$t("evParcel")}</button>{/if}
            </div>
            {#if wroteKey === r.order.key}<div class="small ok">✓ {$t("orWrote")}</div>{/if}
            {#if writeKey === r.order.key}<div class="ship formbox"><textarea rows="3" maxlength="2000" placeholder={$t("replyPh")} aria-label={$t("orWrite")} bind:value={writeText}></textarea>
              <button class="btn" disabled={!writeText.trim()} onclick={() => write(r)}>{$t("send")}</button></div>{/if}
            {#if form?.key === r.order.key}
              <div class="ship formbox">
                {#if form.kind === "parcel"}
                  <b>{$t("evParcel")}</b>
                  <input placeholder={$t("carrier")} bind:value={form.carrier} maxlength="100" />
                  <input placeholder={$t("tracking")} bind:value={form.tracking} maxlength="200" />
                  <input placeholder={$t("note")} bind:value={form.note} maxlength="1000" />
                {:else}
                  <b>{$t(form.kind === "cancel" ? "evCancel" : "evRefund")}</b>
                  {#if !(form.kind === "refund" && r.stripe)}<p class="small muted">{$t(form.kind === "cancel" ? "evCancelHow" : "evRefundHow")}</p>{/if}
                  {#if form.kind === "refund"}<label>{$t("evAmount")} ({isHotOrder(r.order.value) ? "HOT" : r.order.value.currency})<input bind:value={form.amount} inputmode="decimal" maxlength="12" /></label>{/if}
                {/if}
                {#if form.kind === "refund" && r.stripe}
                  <p class="small">{$t("rfStripeHow")}</p>
                  <button class="btn" disabled={r.busy} onclick={() => refundStripe(r)}>{$t("rfStripe")}</button>
                  <p class="small muted">{$t("rfByHand")}</p>
                  <button class="ghost" disabled={r.busy} onclick={() => sendForm(r)}>{$t("save")}</button>
                {:else}
                <button class="btn" disabled={r.busy} onclick={() => sendForm(r)}>{$t(form.kind === "cancel" ? "evCancelYes" : "save")}</button>
                {/if}
                <button class="link" onclick={() => (form = null)}>{$t("back")}</button>
                {#if r.status}<div class="small err">{r.status}</div>{/if}
              </div>
            {/if}
          </div>
        </article>
      {/each}
    </section>
    {/each}
  </div>
{/if}
</div>
{#if loaded && rows.length}
  <aside class="oside" class:showF>
    <h2>{$t("filters")}</h2>
    <label class="of">{$t("sortBy")}<select bind:value={order}>
      <option value="ship">{$t("oShipBy")}</option><option value="new">{$t("sortNew")}</option><option value="old">{$t("sortOld")}</option>
      {#if countries.length > 1}<option value="country">{$t("oCountry")}</option>{/if}</select></label>
    <fieldset><legend>{$t("oShipBy")}</legend>{#each [["all", "all"], ["late", "kLate"], ["today", "oToday"], ["tomorrow", "oTomorrow"], ["week", "oWeek"]] as [v, k]}<label><input type="radio" name="owhen" value={v} bind:group={when} /> {$t(k as any)}</label>{/each}</fieldset>
    {#if countries.length}<fieldset><legend>{$t("oCountry")}</legend><label><input type="radio" name="octry" value="" bind:group={country} /> {$t("all")}</label>{#each countries as [c, n]}<label><input type="radio" name="octry" value={c} bind:group={country} /> {n}</label>{/each}</fieldset>{/if}
    <fieldset><legend>{$t("oPayment")}</legend>{#each [["all", "all"], ["card", "mCard"], ["paypal", "mPaypal"], ["cash", "mCash"], ["hot", "mHot"]] as [v, k]}<label><input type="radio" name="ohow" value={v} bind:group={how} /> {$t(k as any)}</label>{/each}</fieldset>
    <label class="of">{$t("oStage")}<select bind:value={stage}>
      <option value="all">{$t("all")}</option><option value="none">{$t("oNoStage")}</option>
      {#each stages as st}<option value={st}>{st} ({rows.filter(r => open(r) && stageOf[r.order.key] === st).length})</option>{/each}</select></label>
    <button class="link" onclick={() => { stagesText = stages.join(", "); editStages = !editStages; }} aria-expanded={editStages}>{$t("oEditStages")}</button>
    <label class="check"><input type="checkbox" bind:checked={auto} /> <span>{$t("autoDeliver")}</span></label>
  </aside>
{/if}
</div>
{#if hasShop}<PastHistory part="sales" />{/if}

<style>
  .ask, .askn { background: #fff1e8; color: #222; border-radius: 10px; padding: 8px 12px; margin: 6px 0; max-width: 420px; }
  .ask p { margin: 4px 0; white-space: pre-wrap; } .ask .muted { color: #555; }
  .giftm { border: 1px solid var(--line); border-radius: 10px; padding: 8px 10px; }
  .formbox { border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-top: 8px; }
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
  .osearch { margin: 0 0 8px auto; max-width: 300px; border-radius: 999px; }
  .ocols { display: grid; grid-template-columns: minmax(0, 1fr) 210px; gap: 32px; align-items: start; }
  .oside h2 { font-size: 18px; margin: 0 0 14px; } .oside { display: grid; gap: 18px; font-size: 15px; } .oside fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 2px; } .oside legend { font-weight: 600; padding: 0 0 4px; }
  .oside fieldset label, .oside .check { display: flex; gap: 8px; align-items: center; min-height: 30px; margin: 0; } .oside input { width: auto; margin: 0; } .oside .of { display: grid; gap: 4px; font-weight: 600; } .oside .link { justify-self: start; }
  .bulk { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 4px 0 12px; } .all { display: flex; gap: 8px; align-items: center; border: 1px solid var(--line); border-radius: 999px; padding: 7px 14px; font-size: 14px; } .all input { width: auto; margin: 0; } .sm { padding: 7px 14px; font-size: 14px; } .sm:disabled { opacity: .4; cursor: default; }
  .ogrp { border: 1px solid var(--line); border-radius: 12px; margin-bottom: 18px; overflow: hidden; }
  .grp { background: var(--card); font-size: 15px; margin: 0; padding: 12px 18px; } .grp.late { color: var(--bad); }
  .ord { display: grid; grid-template-columns: auto 84px minmax(0, 1.3fr) minmax(0, 1fr) minmax(200px, 1fr); gap: 16px; padding: 18px; align-items: start; } .ord + .ord, .grp + .ord { border-top: 1px solid var(--line); } .ord.sel { box-shadow: inset 3px 0 0 var(--ink); }
  .ord > input { width: 18px; height: 18px; margin: 2px 0 0; } .opic { aspect-ratio: 1; border-radius: 8px; overflow: hidden; display: grid; } .opic :global(img), .opic :global(svg) { width: 100%; height: 100%; object-fit: cover; }
  .ofopen { display: none; }
  @media (max-width: 1000px) { .ord { grid-template-columns: auto 72px minmax(0, 1fr); } .omoney, .odo { grid-column: 2 / -1; } }
  @media (max-width: 860px) { .ocols { grid-template-columns: minmax(0, 1fr); } .oside { grid-row: 1; border: 1px solid var(--line); border-radius: 12px; padding: 16px; } .oside:not(.showF) { display: none; } .ofopen { display: inline-block; margin-bottom: 12px; } }
  .ok { color: var(--ok); font-weight: 600; white-space: nowrap; }
  .ship { display: grid; gap: 6px; min-width: 220px; }
  .ship pre { margin: 4px 0 0; white-space: pre-wrap; font: inherit; }
  .choice { font-weight: 700; font-size: 14px; }
</style>
