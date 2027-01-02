// Two people running one shop. The shop stays on the owner's computer: only the owner's key can
// change it. A helper uses their own PeerCraft, and the two apps talk in hidden messages (sealed
// like every message). The helper asks ("ship this order", "change this price"); the owner's app
// checks that this person may do it and then does it. So requests wait while it is closed.
//
// A message is MARK + JSON. Bigger contents travel as a locked file (add_order_file), its key in the message.
//   owner  -> helper: { t: "invite", n, shop }   { t: "state", n, h, k }   { t: "bye", n }
//   helper -> owner:  { t: "yes", n }  { t: "no", n }   { t: "do", n, id, a, l, h, k }
// `n` is made new for every invitation, so nothing sent before it (or after a removal) counts.
import { decodeHashFromBase64 } from "@holochain/client";
import { writable } from "svelte/store";
import { b64, isPhysical, item, markShippedAt, orderFiat, isHotOrder, sameHash, shipByDate, type Api, type ChatMessage, type Item, type Order, type Product, type Store } from "./api";
import { myShop } from "./backup";
import { detailsLine, orderDetails } from "./orderdetails";
import { stripePaid } from "./stripeconnect";
import { lateBack, lateState } from "./late";

const MARK = "\u2063pcteam:";
export const isTeam = (text: string) => text.startsWith(MARK);
export const AGENT = /^uhCAk[A-Za-z0-9_-]{48}$/;

export type Action = "ship" | "edit" | "draft";
/** Why a request was turned down; the words are in i18n ("tm_" + why). */
export type Why = "" | "right" | "gone" | "shipped" | "unpaid" | "changed" | "choices" | "bad" | "full" | "failed";
export type Done = { id: string; a: Action; l: string; why: Why; time: number };
/** Kept on the owner's computer. */
export type Helper = { id: string; n: string; name: string; orders: boolean; listings: boolean; on: boolean; sent: string; done: Done[] };
export type TeamOrder = { key: string; title: string; qty: number; choices: string; asked: string; total: string; country: string; time: number; shipBy: number;
  physical: boolean; pickup: boolean; paid: boolean; shipped: boolean; cancelled: boolean; address: string };
export type State = { v: 1; orders: boolean; listings: boolean; list: TeamOrder[]; done: Record<string, Why> };
export type Ship = { order: string; carrier: string; tracking: string; note: string };
export type Fields = { title: string; description: string; price_fiat: string; stock: number | null };
/** `was` holds the values the helper saw: if the owner changed one meanwhile, theirs stays. */
export type Edit = { listing: string; was: Partial<Fields>; now: Partial<Fields> };
export type NewDraft = { kind: "digital" | "physical"; title: string; description: string; price: string; stock: string; photos: string[] };

const KEY = "peercraft.team", MAX_DONE = 300, MAX_ORDERS = 100, MAX_BYTES = 2_900_000;
export const readTeam = (): Helper[] => { try { const x = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(x) ? x : []; } catch { return []; } };
export const team = writable<Helper[]>(typeof localStorage === "undefined" ? [] : readTeam());
function saveTeam(list: Helper[]) { localStorage.setItem(KEY, JSON.stringify(list)); team.set(list); }
/** Changes one helper, reading the list again first: the page and the background check both write it. */
function patch(id: string, n: string, f: (h: Helper) => void) {
  const list = readTeam(), h = list.find(x => x.id === id && x.n === n);
  if (h) { f(h); saveTeam(list); }
}

const code = () => [...crypto.getRandomValues(new Uint8Array(9))].map(b => b.toString(36).padStart(2, "0")).join("");
const say = (api: Api, to: string, m: object) => api.sendMessage(decodeHashFromBase64(to), MARK + JSON.stringify(m));
const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function pack(api: Api, what: object) {
  const data = new TextEncoder().encode(JSON.stringify(what));
  if (data.length > MAX_BYTES) throw new Error("too big");
  const f = await api.putFile(data);
  return { h: b64(f.hash), k: toB64(f.key) };
}
/** null while the file is still on its way. */
async function unpack(api: Api, m: any): Promise<any | null> {
  const f = await api.openOrderFile(decodeHashFromBase64(m.h), fromB64(m.k));
  return f ? JSON.parse(new TextDecoder().decode(f.data)) : null;
}
type Note = ChatMessage & { m: any };
function parse(msgs: ChatMessage[]): Note[] {
  return msgs.flatMap(x => { try { const m = JSON.parse(x.text.slice(MARK.length)); return m && typeof m.n === "string" ? [{ ...x, m }] : []; } catch { return []; } });
}

// ---------- the owner's side ----------
export async function addHelper(api: Api, id: string, name: string, orders: boolean, listings: boolean) {
  const shop = await myShop(api);
  if (!shop) throw new Error("no shop");
  const n = code();
  await say(api, id, { t: "invite", n, shop: b64(shop.hash) });
  saveTeam([...readTeam().filter(x => x.id !== id), { id, n, name, orders, listings, on: false, sent: "", done: [] }]);
}
export function setRights(h: Helper, orders: boolean, listings: boolean) { patch(h.id, h.n, x => { x.orders = orders; x.listings = listings; }); }
export async function dropHelper(api: Api, h: Helper) {
  saveTeam(readTeam().filter(x => x.id !== h.id));
  await say(api, h.id, { t: "bye", n: h.n });
}

/** Orders Stripe has confirmed, remembered while the site can't be reached. */
const paidRefs = new Set<string>();
const addresses = new Map<string, string>();
type Sales = { orders: Item<Order>[]; paid: (o: Item<Order>) => boolean };
/** null when we can't tell yet which orders are paid. */
async function sales(api: Api, shop: Item<Store>): Promise<Sales | null> {
  const orders = (await api.mySales()).sort((a, b) => b.time - a.time);
  const refs = orders.map(o => o.value.web_ref).filter((x): x is string => !!x && !paidRefs.has(x));
  if (refs.length) {
    const got = await stripePaid(b64(shop.hash), refs);
    if (!got) return null;
    got.paid.forEach(r => paidRefs.add(r));
  }
  let hand: Record<string, 1> = {};
  try { hand = JSON.parse(localStorage.getItem("peercraft.paidOrders") ?? "{}"); } catch {}
  return { orders, paid: o => !!hand[o.key] || paidRefs.has(o.value.web_ref ?? "") };
}
/** `back`: the late-order rule gave the money back; such an order is closed (shown like a cancelled
 *  one, without its address). */
async function teamOrder(api: Api, o: Item<Order>, paid: boolean, back = false): Promise<TeamOrder> {
  if (back) paid = false;
  const v = o.value, rec = await api.latestProduct(v.product_hash).catch(() => null), pr = rec ? item<Product>(rec).value : null;
  const physical = isPhysical(pr) || !!v.ship_to, pickup = v.method === "cash";
  // Only paid orders show where they go, as on the owner's own Orders page.
  if (paid && physical && !pickup && !addresses.has(o.key)) {
    const a = await api.readShipTo(o.hash).catch(() => null);
    if (a) addresses.set(o.key, a);
  }
  return { key: o.key, title: pr?.title ?? "…", qty: v.quantity ?? 1, choices: (v.choices ?? []).filter(Boolean).join(" · "), asked: detailsLine(await orderDetails(api, o)),
    total: isHotOrder(v) ? `${v.price_hot} HOT` : `${orderFiat(v)} ${v.currency ?? ""}`, country: v.ship_country ?? "", time: o.time, shipBy: shipByDate(o.time, pr?.processing_days ?? 3),
    physical, pickup, paid, shipped: await api.isDelivered(o.hash).catch(() => false), cancelled: back || (await api.orderMarks(o.hash)).cancelled, address: paid ? addresses.get(o.key) ?? "" : "" };
}

/** Does what a helper asked, or says why not; null = try again at the next check. */
async function carryOut(api: Api, shop: Item<Store>, h: Helper, a: Action, x: any): Promise<Why | null> {
  if (!(a === "ship" ? h.orders : h.listings)) return "right";
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  if (a === "ship") {
    const all = await sales(api, shop);
    if (!all) return null;
    const o = all.orders.find(y => y.key === x.order);
    if (!o || (await api.orderMarks(o.hash)).cancelled) return "gone";
    if (await api.isDelivered(o.hash)) return "shipped";
    if (!all.paid(o)) return "unpaid";
    // Not for an order whose money already went back by the late-order rule. Asked fresh each
    // time; when the site can't be reached, the request waits.
    const ref = o.value.web_ref;
    if (lateBack(ref)) return "gone";
    if (ref && paidRefs.has(ref)) {
      const late = await lateState(b64(shop.hash), [ref]);
      if (late.refunded.includes(ref)) return "gone";
      if (!late.ok) return null;
    }
    const s = { carrier: text(x.carrier, 100), tracking: text(x.tracking, 200), note: text(x.note, 1000) };
    if (!s.carrier && !s.tracking) return "bad";
    await api.shipOrder(o.hash, s);
    markShippedAt(o.key);
    return "";
  }
  if (a === "edit") {
    const pr = (await api.productsForStore(shop.hash)).find(y => b64(y.hash) === x.listing);
    if (!pr) return "gone";
    const v = pr.value, now = x.now ?? {}, was = x.was ?? {}, next = { ...v };
    if (("price_fiat" in now && v.option_prices?.length) || ("stock" in now && v.option_stock?.length)) return "choices";
    for (const k of ["title", "description", "price_fiat", "stock"] as const) {
      if (!(k in now) || (v[k] ?? null) === now[k]) continue;
      if ((v[k] ?? null) !== (was[k] ?? null)) return "changed";
      if (k === "stock") { if (now.stock !== null && !(Number.isInteger(now.stock) && now.stock >= 0)) return "bad"; next.stock = now.stock; }
      else if (k === "price_fiat") { if (!/^\d{1,7}(\.\d{1,2})?$/.test(now.price_fiat) || !(Number(now.price_fiat) > 0)) return "bad"; next.price_fiat = now.price_fiat; }
      else { const s = text(now[k], k === "title" ? 140 : 5000); if (!s) return "bad"; next[k] = s; }
    }
    const latest = await api.latestProduct(pr.hash);
    await api.updateProduct(pr.hash, latest?.signed_action.hashed.hash ?? pr.hash, next);
    return "";
  }
  if (a === "draft") {
    const photos = (Array.isArray(x.photos) ? x.photos : []).filter((s: unknown) => typeof s === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(s)).slice(0, 5);
    const title = text(x.title, 140);
    if (!title) return "bad";
    let drafts: any[] = [];
    try { drafts = JSON.parse(localStorage.getItem("peercraft.drafts") || "[]"); } catch {}
    const d = { id: `d${Date.now()}`, kind: x.kind === "digital" ? "digital" : "physical", saved: Date.now(),
      p: { title, description: text(x.description, 5000), price_fiat: text(x.price, 12), cover_image: photos[0] ?? "", images: photos.slice(1) },
      ship: { shipping_hot: "0", shipping_fiat: "0", stock: text(x.stock, 7), ships_to: "", processing_days: "3" }, opts: [] };
    try { localStorage.setItem("peercraft.drafts", JSON.stringify([d, ...drafts])); } catch { return "full"; }
    window.dispatchEvent(new Event("pc-drafts"));
    return "";
  }
  return "bad";
}

async function ownerCheck(api: Api, notes: Note[]) {
  if (!readTeam().length) return;
  const shop = await myShop(api);
  if (!shop) return;
  for (const { id, n } of readTeam()) {
    const from = notes.filter(x => x.m.n === n && b64(x.from) === id);
    const left = from.some(x => x.m.t === "no"), on = !left && from.some(x => x.m.t === "yes");
    patch(id, n, h => { h.on = on; });
    if (!on) continue;
    for (const { m, time } of from.filter(x => x.m.t === "do")) {
      const h = readTeam().find(x => x.id === id && x.n === n);
      if (!h || typeof m.id !== "string" || h.done.some(d => d.id === m.id)) continue;
      let why: Why | null;
      try { const x = await unpack(api, m); why = x && await carryOut(api, shop, h, m.a, x); } catch { why = "failed"; }
      if (why === null) continue;
      const row: Done = { id: m.id.slice(0, 40), a: m.a, l: String(m.l ?? "").slice(0, 100), why, time: Math.round(time / 1000) };
      patch(id, n, y => { y.done = [...y.done, row].slice(-MAX_DONE); });
    }
    const h = readTeam().find(x => x.id === id && x.n === n);
    if (!h) continue;
    let list: TeamOrder[] = [];
    if (h.orders) {
      const all = await sales(api, shop);
      if (!all) continue;
      const shown = all.orders.slice(0, MAX_ORDERS);
      // Orders the late-order rule refunded are not offered for shipping (asked every few minutes).
      const late = await lateState(b64(shop.hash), shown.filter(o => all.paid(o)).map(o => o.value.web_ref ?? ""), 5 * 60_000);
      for (const o of shown) list.push(await teamOrder(api, o, all.paid(o), lateBack(o.value.web_ref) || late.refunded.includes(o.value.web_ref ?? "")));
    }
    const state: State = { v: 1, orders: h.orders, listings: h.listings, list, done: Object.fromEntries(h.done.map(d => [d.id, d.why])) };
    const print = toB64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(state)))));
    if (print === h.sent) continue;
    await say(api, id, { t: "state", n, ...(await pack(api, state)) });
    patch(id, n, x => { x.sent = print; });
  }
}

// ---------- the helper's side ----------
export type Asked = { id: string; a: Action; l: string; time: number; why: Why | null };
/** A shop this person helps (or is asked to). All of it is read from the messages: nothing is kept here. */
export type Help = { owner: string; n: string; shop: Item<Store>; on: boolean; state: State | null; asked: Asked[] };
export const helping = writable<Help[]>([]);
/** The last state read, by invitation. */
const states = new Map<string, { h: string; state: State }>();

async function helperCheck(api: Api, notes: Note[]) {
  const me = api.me(), out: Help[] = [];
  for (const inv of notes.filter(x => x.m.t === "invite" && !sameHash(x.from, me)).slice(-20)) {
    const owner = b64(inv.from), n = inv.m.n;
    const mine = notes.filter(x => x.m.n === n && sameHash(x.from, me)), theirs = notes.filter(x => x.m.n === n && b64(x.from) === owner);
    if (theirs.some(x => x.m.t === "bye") || mine.some(x => x.m.t === "no")) continue;
    // The shop must really belong to the person who asks.
    const rec = await api.getStore(decodeHashFromBase64(inv.m.shop)).catch(() => null);
    if (!rec || b64(rec.author) !== owner) continue;
    let state: State | null = null;
    // The newest one that has arrived.
    for (const s of theirs.filter(x => x.m.t === "state").slice(-3).reverse()) {
      const had = states.get(n);
      state = had && had.h === s.m.h ? had.state : (await unpack(api, s.m).catch(() => null));
      if (state) { states.set(n, { h: s.m.h, state }); break; }
    }
    const done = state?.done ?? {};
    out.push({ owner, n, shop: rec, on: mine.some(x => x.m.t === "yes"), state,
      asked: mine.filter(x => x.m.t === "do").map(x => ({ id: x.m.id, a: x.m.a, l: String(x.m.l ?? ""), time: Math.round(x.time / 1000), why: x.m.id in done ? done[x.m.id] : null })).reverse() });
  }
  // A shop that asked twice shows once, the newest.
  helping.set([...new Map(out.map(x => [x.owner, x])).values()]);
}
export async function answer(api: Api, h: Help, yes: boolean) { await say(api, h.owner, { t: yes ? "yes" : "no", n: h.n }); await teamCheck(api); }
export async function ask(api: Api, h: Help, a: Action, label: string, what: Ship | Edit | NewDraft) {
  await say(api, h.owner, { t: "do", n: h.n, id: code(), a, l: label.slice(0, 100), ...(await pack(api, what)) });
  await teamCheck(api);
}

let running: Promise<void> | null = null, again = false;
/** Called with every check for new messages, and after each step on the pages. */
export function teamCheck(api: Api): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      const notes = parse(await api.teamMessages());
      await ownerCheck(api, notes).catch(e => console.warn("team", e));
      await helperCheck(api, notes);
    } while (again);
  })().finally(() => { running = null; });
  return running;
}
