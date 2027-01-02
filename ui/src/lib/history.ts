// Orders, messages and reviews kept between big versions (desktop app only).
//
// A big version starts a new network. The shop and its listings are written again there by the
// seller's app (carry.ts), but orders and reviews can't be: the buyer signed them, and their private
// parts (address, contact, personalization, messages) are locked with this version's keys, which the
// next version doesn't have. So this version keeps, on this computer only, a readable copy of its own
// side of every order (as seller and as buyer), every message, and every review, with the original
// signed records (desktop/pc-history.ts keeps it, locked with the system's key). Later versions:
// - show these as "from the previous version" in Orders, Sales and Messages (PastHistory.svelte);
// - can publish the reviews of the seller's shop again on the new network, where the rules check the
//   buyer's original signature, so that no one can make up a review. To show that the seller of the
//   old shop and the new one are the same person, this version leaves a "carry key" note on the old
//   network, signed with the seller's old key: { key: <ed25519 public key> }. Only this computer has
//   the secret part (in the copy); the next version signs its own new key with it.
import { fromB64 as toBytes, toB64 as toText } from "./bytes";
import { SITE as SITE_URL } from "./site";
import { decode, encode } from "@msgpack/msgpack";
import nacl from "tweetnacl";
import type { ActionHash, Record } from "@holochain/client";
import { b64, item, sameHash, SHIPMENT_MIME, type Api, type Item, type Order, type Product, type Review, type Shipment, type Store } from "./api";
import { myShop } from "./backup";
import { webThreads } from "./webinbox";
import { decodeHashFromBase64 } from "@holochain/client";
import { detailsLine, orderDetails } from "./orderdetails";

type Bridge = {
  save: (text: string) => Promise<boolean>;
  /** False where the system has no key store: then the copy leaves private details out. */
  lockable: () => Promise<boolean>;
  list: () => Promise<{ version: string; now: boolean; size: number }[]>;
  get: (version: string) => Promise<string | null>;
  remove: (version: string) => Promise<boolean>;
};
const bridge = () => (window as any).__PEERCRAFT_HISTORY__ as Bridge | undefined;
export const hasHistory = () => !!bridge();

/** A signed record exactly as the network gave it (MessagePack, base64), to be checked again later. */
export type Raw = string;
export type PastReview = { id: string; time: number; rating: number; comment: string; photos: number; reply: string; record: Raw; by_me: boolean };
export type PastOrder = {
  id: string; time: number; record: Raw;
  /** The other person's key on the old network (the buyer for sales, the seller for purchases). */
  with: string;
  shop: string; product: string; product_id: string; quantity: number; choices: string[]; personalization: string;
  method: string; price: string; shipping: string; currency: string; discount: number; country: string;
  /** Sales: the buyer's e-mail. Website orders: also on purchases. */
  contact: string; address: string;
  delivered: boolean; files: string[]; parcels: Shipment[];
  cancelled: boolean; refunded: string; events: Raw[];
  /** "web" for orders placed on the website. */
  via: "app" | "web";
  reviews: PastReview[];
};
export type PastChat = { id: string; time: number; mine: boolean; with: string; name: string; about: string; text: string;
  /** A website buyer's conversation: `name` is how they signed, `with` their e-mail (when given). */
  web?: boolean };
export type History = {
  kind: "peercraft-history"; version: 1; saved: number;
  /** false: addresses, e-mails, personalization and message texts were left out (no key store to lock them). */
  private?: boolean;
  /** This computer's key on that network, and its shop. */
  me: string; shop: { id: string; name: string } | null;
  sales: PastOrder[]; purchases: PastOrder[]; messages: PastChat[];
  /** The note that names the carry key (signed by `me`), and the key itself. */
  carry_note: Raw | null; carry_key: { public: string; secret: string } | null;
};

const raw = (r: Record | null | undefined): Raw => (r ? toText(encode(r)) : "");

// The carry key: made once per big version, its public part published once in a note.
const KEY = "peercraft.carryKey", NOTE = "peercraft.carryNote";
export const CARRY_NOTE_KIND = "carry-key";
async function carryKey(api: Api, store: Item<Store> | null): Promise<{ note: Raw | null; key: History["carry_key"] }> {
  let pair: nacl.SignKeyPair;
  try { pair = nacl.sign.keyPair.fromSecretKey(toBytes(localStorage.getItem(KEY) || "")); }
  catch { pair = nacl.sign.keyPair(); localStorage.setItem(KEY, toText(pair.secretKey)); localStorage.removeItem(NOTE); }
  const key = { public: toText(pair.publicKey), secret: toText(pair.secretKey) };
  // Only a seller needs it (their shop's reviews come back): buyers get nothing published.
  if (!store) return { note: null, key };
  let hash = localStorage.getItem(NOTE);
  if (!hash) {
    const h = await api.addNote(null, CARRY_NOTE_KIND, JSON.stringify({ key: key.public, shop: store.key }));
    hash = toText(h);
    localStorage.setItem(NOTE, hash);
  }
  return { note: raw(await api.record(toBytes(hash)).catch(() => null)), key };
}

/** `strict`: fails when something can't be read, instead of leaving it out (the browser version makes
 *  this copy once, lib/webcarry.ts; the desktop app makes it again and again). */
export async function makeHistory(api: Api, strict = false): Promise<History> {
  const none = (e: unknown): never[] => { if (strict) throw e; return []; };
  const me = api.me();
  const store = await myShop(api).catch(() => null);
  const products = new Map<string, Promise<Product | null>>();
  const product = (h: ActionHash) => {
    const k = b64(h);
    if (!products.has(k)) products.set(k, api.latestProduct(h).then(r => (r ? item<Product>(r).value : null)).catch(() => null));
    return products.get(k)!;
  };
  const shops = new Map<string, Promise<string>>();
  const shopName = (h: ActionHash) => {
    const k = b64(h);
    if (!shops.has(k)) shops.set(k, api.getStore(h).then(s => s?.value.name ?? "").catch(() => ""));
    return shops.get(k)!;
  };

  async function past(o: Item<Order>, sale: boolean): Promise<PastOrder> {
    const v = o.value, p = await product(v.product_hash);
    const [record, address, contact, details, delivered, marks, sent, reviews] = await Promise.all([
      api.record(o.hash).catch(() => null),
      api.readShipTo(o.hash).catch(() => null),
      sale || v.web_ref ? api.readContact(o.hash).catch(() => null) : Promise.resolve(null),
      orderDetails(api, o).catch(() => null),
      api.isDelivered(o.hash).catch(() => false),
      api.orderMarks(o.hash),
      api.deliveries(o.hash).catch(() => []),
      api.reviewsForOrder(o.hash).catch(() => []),
    ]);
    const parcels = sent.some(d => d.mime === SHIPMENT_MIME) ? await api.parcels(o.hash).catch(() => []) : [];
    return {
      id: o.key, time: o.time, record: raw(record), with: b64(sale ? o.author : v.seller),
      shop: p ? await shopName(p.store_hash) : "", product: p?.title ?? "", product_id: b64(v.product_hash),
      quantity: v.quantity || 1, choices: v.choices ?? [], personalization: detailsLine(details),
      method: v.method || "hot", price: v.price_fiat || v.price_hot || "", shipping: v.shipping_fiat || v.shipping_hot || "",
      currency: v.currency || (v.method && v.method !== "hot" ? "" : "HOT"), discount: v.discount_percent ?? 0, country: v.ship_country ?? "",
      contact: contact ?? "", address: address ?? "", delivered, files: sent.filter(d => d.mime !== SHIPMENT_MIME).map(d => d.file_name), parcels,
      cancelled: marks.cancelled, refunded: marks.refunded ? (marks.refunded / 100).toFixed(2) : "",
      events: await Promise.all(marks.events.map(async e => raw(await api.record(e.hash).catch(() => null)))),
      via: v.web_ref ? "web" : "app",
      reviews: await Promise.all(reviews.map(async (r: Item<Review>) => ({
        id: r.key, time: r.time, rating: r.value.rating, comment: r.value.comment, photos: r.value.photos?.length ?? 0,
        reply: (await api.reviewReply(r.hash).catch(() => null)) ?? "", record: raw(await api.record(r.hash).catch(() => null)),
        by_me: sameHash(r.author, me),
      }))),
    };
  }

  // One at a time: a big shop has many orders, and the app must stay quick meanwhile.
  const each = async <T, U>(list: T[], fn: (x: T) => Promise<U>) => { const out: U[] = []; for (const x of list) out.push(await fn(x)); return out; };
  const sales = await each(await api.mySales().catch(none), o => past(o, true));
  const purchases = await each(await api.myOrders().catch(none), o => past(o, false));
  const names = new Map<string, string>();
  // Shop names of the people this computer bought from (in a sale, "with" is the buyer, not a shop).
  for (const o of purchases) if (o.shop && !names.has(o.with)) names.set(o.with, o.shop);
  const messages: PastChat[] = (await api.myMessages().catch(none)).map(m => {
    const mine = sameHash(m.from, me), other = b64(mine ? m.to : m.from);
    return { id: b64(m.hash), time: Math.floor(m.time / 1000), mine, with: other, name: names.get(other) ?? "", about: m.about ? b64(m.about) : "", text: m.text };
  });
  // Website buyers' questions and the answers (lib/webinbox.ts).
  for (const t of store ? await webThreads(api, store.hash).catch(none) : []) for (const m of t.msgs)
    messages.push({ id: m.hash, time: Math.floor(m.at / 1000), mine: m.mine, with: t.email, name: t.name, about: m.item?.title ?? "", text: m.text, web: true });
  // Offline or a slow network: the note is tried again with the next copy.
  const { note, key } = await carryKey(api, store).catch(e => { console.error("[peercraft] carry key", e); return { note: null, key: null }; });
  return {
    kind: "peercraft-history", version: 1, saved: Date.now(), me: b64(me),
    shop: store ? { id: store.key, name: store.value.name } : null,
    sales, purchases, messages, carry_note: note, carry_key: key,
  };
}

let last = "", busy = false;
/** Keep this version's copy fresh. Cheap when nothing changed (it is only written then). */
export async function saveHistory(api: Api) {
  const b = bridge();
  if (!b || busy) return;
  busy = true;
  try {
    const h = await makeHistory(api);
    // Without a key store, nothing private goes in: the order's signed record still proves the sale.
    if (!(await b.lockable().catch(() => false))) {
      h.private = false;
      for (const o of [...h.sales, ...h.purchases]) { o.address = ""; o.contact = ""; o.personalization = ""; }
      for (const m of h.messages) { m.text = ""; if (m.web) m.with = m.name = ""; }
      h.carry_key = h.carry_key && { ...h.carry_key, secret: "" };
    }
    const text = JSON.stringify(h), mark = JSON.stringify({ ...h, saved: 0 });
    if (mark !== last && (await b.save(text))) last = mark;
  } catch (e) { console.error("[peercraft] history copy", e); }
  finally { busy = false; }
}

/** Removes the copy of an earlier version from this computer (its reviews should be back by then). */
export const removeHistory = async (version: string) => !!(await bridge()?.remove(version).catch(() => false));

/** Copies from earlier big versions, newest first. */
export async function olderHistories(): Promise<(History & { from: string })[]> {
  const b = bridge();
  if (!b) return [];
  const list = (await b.list().catch(() => [])).filter(x => !x.now);
  const out: (History & { from: string })[] = [];
  for (const x of list) {
    try {
      const h = JSON.parse((await b.get(x.version)) || "null");
      if (h?.kind === "peercraft-history") out.push({ ...h, from: x.version });
    } catch {}
  }
  return out.sort((a, b) => b.saved - a.saved);
}

/** The proof that an old review is in the node's list of the earlier network's reviews (made
 *  at release, see web/tools for the list tool): sibling hashes up to the root in the network
 *  settings. Null when the node has no proof for it. */
/** The big version of a copy's label, by Kangaroo's rule: "0.9" stays, "1.0" and "1" are both "1". */
export const bigOf = (version: string) => { const [a, b] = version.split("."); return a === "0" ? `0.${b ?? "0"}` : a; };
// Reviews the node said it has no proof for ({ review id: when asked }): asked again only after a
// week, not at every start.
const NO_PROOF = "peercraft.carryNoProof", ASK_AGAIN = 7 * 86_400_000;
async function reviewProof(version: string, review: string): Promise<string[] | null | "none"> {
  const big = bigOf(version);
  try {
    const r = await fetch(`${SITE_URL}/carry/${encodeURIComponent(big)}/${encodeURIComponent(review)}.json`, { cache: "no-store" });
    if (r.status === 404) return "none";
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j?.proof) && j.proof.every((x: unknown) => typeof x === "string") ? j.proof : null;
  } catch { return null; }
}

/** Old listing id -> new listing id, written when the shop is put back (carry.ts). */
export const CARRY_IDS = "peercraft.carryIds";
const CARRIED = "peercraft.carriedDone";
const fromRaw = (r: Raw) => (r ? (decode(toBytes(r)) as Record) : null);

/** New big version: publish the reviews of the seller's earlier shop again, with the original signed
 *  records. The network's rules (integrity carry.rs) check every signature, and that the carry key
 *  from the old shop's note signed this computer's new key. Returns how many went back. */
export async function carryReviews(api: Api): Promise<number> {
  const store = await myShop(api);
  if (!store) return 0;
  let done = new Set<string>();
  try { done = new Set(JSON.parse(localStorage.getItem(CARRIED) || "[]")); } catch {}
  let ids = new Map<string, string>();
  try { ids = new Map(JSON.parse(localStorage.getItem(CARRY_IDS) || "[]")); } catch {}
  // Listings that came back without a known id: matched by title, as the shop copy does.
  const byTitle = new Map((await api.productsForStore(store.hash)).map(p => [p.value.title, p.key]));
  let none: { [id: string]: number } = {};
  try { const x = JSON.parse(localStorage.getItem(NO_PROOF) || "{}"); if (x && typeof x === "object") none = x; } catch {}
  for (const [k, at] of Object.entries(none)) if (!(Date.now() - Number(at) < ASK_AGAIN)) delete none[k];
  let n = 0;
  for (const h of await olderHistories()) {
    const note = fromRaw(h.carry_note ?? "");
    // A copy made without the computer's key store has no carry key secret: nothing to sign with.
    if (!h.shop || !note || !h.carry_key?.secret) continue;
    const sig = nacl.sign.detached(api.me(), toBytes(h.carry_key.secret));
    for (const o of h.sales) for (const r of o.reviews) {
      if (r.by_me || done.has(r.id)) continue;
      const review = fromRaw(r.record), order = fromRaw(o.record);
      if (!review || !order) continue;
      const old = b64(item<Review>(review).value.product_hash);
      const now = ids.get(old) ?? byTitle.get(o.product);
      if (!now) continue;
      // The network only takes reviews that are in the node's list of the old network's reviews
      // (integrity carry.rs); the node publishes each review's proof for that list.
      if (none[r.id]) continue;
      const proof = await reviewProof(h.from, b64(review.signed_action.hashed.hash));
      if (proof === "none") { none[r.id] = Date.now(); try { localStorage.setItem(NO_PROOF, JSON.stringify(none)); } catch {} continue; }
      if (!proof) continue;
      try {
        await api.carryReview({ review, order, carry_note: note, new_key_sig: sig, product_hash: decodeHashFromBase64(now), proof });
        done.add(r.id); n++;
        localStorage.setItem(CARRIED, JSON.stringify([...done]));
      } catch (e) { console.error("[peercraft] carry review", r.id, e); }
    }
  }
  return n;
}
