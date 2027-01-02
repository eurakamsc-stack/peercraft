import { SITE as SITE_URL } from "./site";
import { isWrite, saved } from "./toast";
import { isSitePayLink } from "./stripeconnect";
import { isIyziLink } from "./iyzico";
import { isMoved } from "./movekey";
import { isHiddenItem, isHiddenShop } from "./safety";
import { freshGone, freshProduct, freshStore } from "./fresh";
import type { ActionHash, AgentPubKey, AppClient, Link, Record } from "@holochain/client";
import { decodeHashFromBase64, encodeHashToBase64 } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import "../../../web/public/shop/price.js";
import { myCountry } from "./countries";
import { detailsText, type Sent } from "./orderdetails";
import { get, writable } from "svelte/store";
import { t } from "./i18n";
import { join, realInfo, split, type PartStore } from "./parts";
import { isTeam } from "./team";
import { isBlockedAgent } from "./block";
const WEB = import.meta.env.VITE_TARGET === "web";

/** True once the conductor has answered any call: until then App.svelte shows "Opening, please wait". */
export const answered = writable(false);

export type Store = {
  name: string; description: string; wallet_address: string; logo: string; currency?: string; card_link?: string; paypal_me?: string;
  /** Wide cover photo on the shop page. */
  banner?: string; tagline?: string; location?: string; announcement?: string; policies?: string;
  /** The seller's own sections; products pick one. */
  sections?: string[];
  /** Where buyers can pick items up and pay in person; empty means no pickup. */
  pickup?: string;
  /** Discount codes buyers can type at checkout. */
  discounts?: Discount[];
  /** Shop-wide sale: percent off every item (card, PayPal, pickup); 0 = none. */
  sale_percent?: number;
  /** When the sale ends, milliseconds since 1970 (0 = until stopped). */
  sale_until?: number;
  /** When it starts (0 = at once), and the countries it is for (empty = everyone). */
  sale_from?: number;
  sale_countries?: string[];
  /** Vacation mode: shop visible, no orders. */
  vacation?: boolean;
  vacation_note?: string;
  /** Buyers may ask for a custom item by message. */
  custom_orders?: boolean;
  /** Smallest items total per checkout ("" = none). */
  min_order?: string;
  bundles?: Bundle[];
  offers?: Offer[];
  /** "Buy these together" (first versions of the listings). */
  sets?: ItemSet[];
  /** Standard shipping is free from this items total ("" = never), in these countries (empty = all). */
  free_ship_over?: string;
  free_ship_countries?: string[];
  /** Faster shipping buyers can pay extra for. */
  ship_upgrades?: ShipUpgrade[];
  /** "" = no gift wrap, "0" = free. */
  gift_wrap_price?: string;
  /** Room for later features (JSON text); kept as it is when a screen doesn't know it. */
  more?: string;
};
export type ItemSet = { name: string; products: ActionHash[]; percent: number };
export type ShipUpgrade = { name: string; price: string; extra: string; countries: string[] };
export type Bundle = { min_items: number; min_amount: string; percent: number };
export type OfferKind = "cart" | "favorite" | "thanks";
export type Offer = { kind: OfferKind; code: string; percent: number };
export type ShipRate = { country: string; price: string; extra: string };
export type PersonalizationField = { prompt: string; required: boolean; /** Added to the item price when filled in ("" = free). */ price?: string };
/** A code gives one of: percent off, an amount off the basket, or free shipping. */
export type Discount = {
  code: string; percent: number; amount?: string; free_shipping?: boolean;
  /** First and last moment it works, milliseconds since 1970 (0 = no limit). */
  starts?: number; ends?: number;
  /** Smallest items total ("" = none) and how many orders may use it (0 = no limit). */
  min_total?: string; max_uses?: number;
};
export type ProductOption = { name: string; values: string[] };
export type ChatMessage = { hash: ActionHash; from: AgentPubKey; to: AgentPubKey; about: ActionHash | null; text: string; time: number };
export type Product = {
  store_hash: ActionHash;
  title: string;
  description: string;
  price_hot: string;
  category: string;
  cover_image: string;
  /** "digital" (or empty) / "physical" */
  kind?: string;
  shipping_hot?: string;
  stock?: number | null;
  ships_to?: string[];
  processing_days?: number;
  /** Price in the store's currency for card and PayPal; empty means HOT only. */
  price_fiat?: string;
  shipping_fiat?: string;
  /** Photos 2 to 5 (after the cover); the rest are in more_photos. */
  images?: string[];
  options?: ProductOption[];
  section?: string;
  featured?: boolean;
  /** Search words. */
  tags?: string[];
  /** What the buyer should write, like "Name to engrave" ("" = none). */
  personalization?: string;
  personalization_required?: boolean;
  /** Card/PayPal price per combination of the options in price_on, last option changing
   *  fastest ("" = that combination is not sold; empty list = same price). */
  option_prices?: string[];
  /** Items left per combination of the options in stock_on (empty list = not tracked). */
  option_stock?: number[];
  /** Which options (0, 1, 2) change the price / have their own stock; empty = the first. */
  price_on?: number[];
  stock_on?: number[];
  /** Added to the item price when the buyer fills in the first box ("" = free). */
  personalization_price?: string;
  /** Photos 6 to 20 and up to two videos, kept apart from the listing (see api.media). */
  more_photos?: ActionHash[];
  videos?: ActionHash[];
  /** Room for later features (JSON text); kept as it is when a screen doesn't know it. */
  more?: string;
  /** Shipping for each additional item (default rate). */
  shipping_extra_fiat?: string;
  /** Per-country shipping (first item + each additional). */
  ship_rates?: ShipRate[];
  /** More personalization boxes after the first. */
  extra_personalization?: PersonalizationField[];
};
export type Order = {
  product_hash: ActionHash;
  seller: AgentPubKey;
  price_hot: string;
  buyer_wallet: string;
  tx_hash: string;
  quantity?: number;
  shipping_hot?: string;
  ship_to?: unknown;
  /** "hot" (or empty), "card" or "paypal" */
  method?: string;
  price_fiat?: string;
  shipping_fiat?: string;
  currency?: string;
  pay_note?: string;
  contact?: unknown;
  web_ref?: string;
  /** One choice per product option, in order. */
  choices?: string[];
  /** The shop revision the buyer saw (filled in by the zome when missing). */
  store_rev?: ActionHash | null;
  discount_code?: string;
  discount_percent?: number;
  /** Shop sale in force when ordered (filled in by the zome). */
  sale_percent?: number;
  /** Which personalization boxes the buyer filled in. What they wrote is sealed in details. */
  answered?: boolean[];
  details?: unknown;
  /** Two-letter country (physical card/PayPal orders): sets the shipping price. */
  ship_country?: string;
  /** Checkout id, items and items total from this shop in that checkout. */
  basket?: string;
  basket_items?: number;
  basket_total?: string;
  /** Buy-more or buy-together percent (filled in by the zome). */
  bundle_percent?: number;
  /** This order's part of an amount-off code. */
  discount_amount?: string;
  /** Listings (first versions) in the basket. */
  basket_products?: ActionHash[];
  /** Faster shipping the buyer chose, and what it adds. */
  ship_upgrade?: string;
  ship_upgrade_fiat?: string;
  gift_wrap?: boolean;
  gift_wrap_fiat?: string;
};
export type Method = "hot" | "card" | "paypal" | "cash";
export const isHotOrder = (o: Order) => !o.method || o.method === "hot";
/** Payment methods a store + product combination can take. */
export function methodsFor(s: Store | undefined | null, p: Product): Method[] {
  if (!s) return [];
  const out: Method[] = [];
  // Stripe connected without a card link: card payment happens on the website (see stripeconnect.ts).
  // iyzico: the seller sends a link for each order, so card orders are placed on the website (see iyzico.ts).
  if (s.card_link && !isSitePayLink(s.card_link) && !isIyziLink(s.card_link) && p.price_fiat) out.push("card");
  if (s.paypal_me && p.price_fiat) out.push("paypal");
  if (s.pickup && p.price_fiat && p.kind === "physical") out.push("cash");
  if (s.wallet_address && p.price_hot) out.push("hot");
  return out;
}
/** Money total with 2 decimals: qty × price, less the shop sale, less a code discount, + shipping. */
export function fiatTotal(price: string, qty = 1, shipping = "", percent = 0, sale = 0): string {
  const c = (v: string) => Math.round(Number(v || "0") * 100);
  const afterSale = Math.round((c(price) * qty * (100 - (sale || 0))) / 100);
  const items = Math.round((afterSale * (100 - (percent || 0))) / 100);
  return ((items + c(shipping)) / 100).toFixed(2);
}
/** Card/PayPal total of an order, in cents: what the buyer pays (same as total_cents in the zome). */
export function orderCents(o: Order): number {
  const sale = PcPrice.off(toCents(o.price_fiat) * (o.quantity || 1), o.sale_percent ?? 0);
  const items = PcPrice.off(sale, Math.max(o.discount_percent ?? 0, o.bundle_percent ?? 0));
  return Math.max(0, items - toCents(o.discount_amount)) + toCents(o.shipping_fiat) + toCents(o.ship_upgrade_fiat) + toCents(o.gift_wrap_fiat);
}
export const orderFiat = (o: Order) => (orderCents(o) / 100).toFixed(2);
/** What the seller keeps of an order after refunds, in cents (nothing when it was cancelled). */
export const keptCents = (o: Order, m: OrderMarks) => (m.cancelled ? 0 : Math.max(0, orderCents(o) - m.refunded));
const toCents = (v?: string) => Math.round(Number(v || "0") * 100);
/** Card/PayPal shipping for this many items to this country ("" country = default rate). */
export function shippingFor(p: Product, country = "", qty = 1): string {
  const r = country ? p.ship_rates?.find(x => x.country === country) : undefined;
  const first = toCents(r ? r.price : p.shipping_fiat), extra = toCents(r ? r.extra : p.shipping_extra_fiat);
  const c = first + extra * Math.max(0, qty - 1);
  return c ? (c / 100).toFixed(2) : "0";
}
/** The shop's automatic offer of a kind, if it has one. */
export const offerOf = (s: Store | undefined | null, kind: OfferKind) => s?.offers?.find(o => o.kind === kind) ?? null;
/** Shop sale running now, whichever countries it is for (0 = none). */
export const saleNow = (s: Store | undefined | null) => PcPrice.saleAt(s && { ...s, sale_countries: [] }, "");
/** Sale on one listing for the person looking at it: a sale for some countries needs an address there. */
export const saleFor = (s: Store | undefined | null, p: Product, country = myCountry()) => PcPrice.saleAt(s, isPhysical(p) ? country : "");
/** Most price or stock combinations one listing can have. */
export const MAX_COMBINATIONS = 1500;
const following = (on?: number[]) => (on?.length ? on : [0]);
/** Place of these choices in a per-combination list (-1 = not all of them are picked yet). */
export function combination(p: Product, on: number[] | undefined, choices: (string | undefined)[]): number {
  let at = 0;
  for (const i of following(on)) {
    const values = p.options?.[i]?.values ?? [], j = values.indexOf(choices[i] ?? "\u0000");
    if (j < 0) return -1;
    at = at * values.length + j;
  }
  return at;
}
/** Every combination of the named options, in list order. */
export function combinations(options: ProductOption[], on: number[]): string[][] {
  return following(on).reduce<string[][]>((all, i) => all.flatMap(c => (options[i]?.values ?? []).map(v => [...c, v])), [[]]);
}
/** The place of the picked choices in option_prices (-1 = one price, or not all picked). */
export const priceChoice = (p: Product, choices: (string | undefined)[] = []) => (p.option_prices?.length ? combination(p, p.price_on, choices) : -1);
/** Card/PayPal price for these choices, without paid personalization ("" = not sold). */
export function priceFor(p: Product, choices: (string | undefined)[] = []): string {
  const i = priceChoice(p, choices);
  return i >= 0 ? p.option_prices![i] ?? "" : p.price_fiat ?? "";
}
/** Items left for these choices (null = not tracked). */
export function stockFor(p: Product, choices: (string | undefined)[] = []): number | null {
  const i = p.option_stock?.length ? combination(p, p.stock_on, choices) : -1;
  return i >= 0 ? p.option_stock![i] ?? p.stock ?? null : p.stock ?? null;
}
/** The personalization boxes of a listing, first one included. */
export const boxesOf = (p: Product): PersonalizationField[] => (p.personalization
  ? [{ prompt: p.personalization, required: !!p.personalization_required, price: p.personalization_price ?? "" }, ...(p.extra_personalization ?? [])] : []);
/** What the filled-in boxes add to the price of one item ("0" = nothing). */
export const personalizationPrice = (p: Product, answered: boolean[]) =>
  (boxesOf(p).reduce((a, f, i) => a + (answered[i] ? toCents(f.price) : 0), 0) / 100).toFixed(2);
/** Card/PayPal price of one item as ordered: the choices plus paid personalization. */
export function orderPrice(p: Product, choices: (string | undefined)[], answered: boolean[]): string {
  const base = priceFor(p, choices), extra = toCents(personalizationPrice(p, answered));
  return extra && toCents(base) ? ((toCents(base) + extra) / 100).toFixed(2) : base;
}
/** Lowest and highest card price when choices cost different amounts. */
export function priceRange(p: Product): [string, string] | null {
  if (!p.option_prices?.length) return null;
  const n = p.option_prices.filter(Boolean).map(Number);
  if (!n.length) return null;
  const lo = Math.min(...n), hi = Math.max(...n);
  return lo === hi ? null : [lo.toFixed(2), hi.toFixed(2)];
}
/** Label key for a payment method. */
export const methodKey = (m?: string) =>
  m === "card" ? "mCard" : m === "paypal" ? "mPaypal" : m === "cash" ? "mCash" : "mHot";
export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "TRY", "JPY", "CHF", "SEK", "NOK", "DKK", "PLN", "BRL", "MXN"] as const;
export type Report = { order_hash: ActionHash; reason: string; message: string };
export const REPORT_REASONS = ["not_received", "not_as_described", "file_problem", "other"] as const;
export type Shipment = { carrier: string; tracking: string; note: string };
export const SHIPMENT_MIME = "application/vnd.peercraft.shipment+json";
export const isPhysical = (p?: Product | null) => p?.kind === "physical";
export type Review = { product_hash: ActionHash; order_hash: ActionHash; rating: number; comment: string; photos?: string[];
  /** Brought from an earlier network: shown and counted, but it can't be answered here. */
  carried?: boolean };
export type FileInfo = { file_name: string; mime: string; size: number; hash?: ActionHash | null };
/** Files one digital listing can have. */
export const MAX_FILES = 5;
/** One file or parcel the seller sent. `of` is 0 for a parcel. */
export type DeliveryInfo = { hash: ActionHash; file_name: string; mime: string; size: number; place: number; of: number; sent_at: number };
export type OrderEvent = { order_hash: ActionHash; kind: "cancelled" | "refunded"; amount: string };
/** Cancellation and refunds of an order (`refunded` in cents). */
export type OrderMarks = { cancelled: boolean; refunded: number; events: Item<OrderEvent>[] };
export const NO_MARKS: OrderMarks = { cancelled: false, refunded: 0, events: [] };
export type OpenedFile = { file_name: string; mime: string; data: Uint8Array };

export const DIGITAL_CATEGORIES = ["templates", "ebooks", "music", "fonts", "art", "courses"] as const;
export const PHYSICAL_CATEGORIES = ["jewelry", "ceramics", "candles", "textiles", "accessories", "home", "handmade_art", "clothing", "shoes", "bags", "bath", "books", "craft", "paper", "wedding", "kids", "toys", "pets", "electronics", "vintage", "other"] as const;
export const CATEGORIES = [...DIGITAL_CATEGORIES, ...PHYSICAL_CATEGORIES] as const;

/** An entry together with the hashes that identify it. */
export type Item<T> = { hash: ActionHash; key: string; author: AgentPubKey; time: number; value: T };

export const b64 = (h: Uint8Array) => encodeHashToBase64(h);

export function item<T>(record: Record, hash?: ActionHash): Item<T> {
  const h = hash ?? record.signed_action.hashed.hash;
  return {
    hash: h,
    key: b64(h),
    author: record.signed_action.hashed.content.header.author,
    time: Math.floor(record.signed_action.hashed.content.header.timestamp / 1000),
    value: decode((record.entry as any).Present.entry) as T,
  };
}

const targets = (links: Link[]) => links.map(l => l.target as ActionHash);

/**
 * Copy of a value with plain arrays and objects only. The desktop shell (Kangaroo) sends each
 * zome call to its signer through Electron IPC, which structured-clones it, and a Svelte $state
 * proxy cannot be cloned ("An object could not be cloned"): a call carrying, for example, tags
 * straight from component state failed in the app while working in a browser. Byte arrays
 * (hashes, files) are kept as they are.
 */
export function plain<T>(v: T): T {
  if (Array.isArray(v)) return v.map(plain) as T;
  if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype)
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) as T;
  return v;
}

// Reading a whole shop (with its photos) from the disk takes a while, and several parts of the
// app ask for it at the same moment: they share one answer. Forgotten after 20 seconds and
// after every save.
const SHARE_MS = 20_000;
// Shops and listings a moderator hid on the network (1.0), by id. Asked at most once a minute;
// when it can't be asked, the last list known stays in force (also after the app starts again).
const MOD = "peercraft.modHidden";
let modSet = new Set<string>((() => { try { const a = JSON.parse(localStorage.getItem(MOD) || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string") : []; } catch { return []; } })());
let modAt = 0, modAsk: Promise<Set<string>> | null = null;

export function api(client: AppClient) {
  // Per connection: in the browser version a second one reads an earlier network (lib/webcarry.ts),
  // and the two must never get each other's answers.
  let listings: { key: string; list: Promise<Item<Product>[]> } | undefined;
  const asking = new Map<string, Promise<unknown>>();
  // The desktop shell (Kangaroo) opens this window a moment before its zome call
  // signer is ready, so the first calls can fail with "signer undefined": retry those.
  /** A screen that doesn't know the `more` text of a shop or listing must not wipe it. */
  const keepMore = async <T extends { more?: string }>(latest: string, original: ActionHash, v: T): Promise<T> => {
    if (v.more !== undefined) return v;
    const r = await call<Record | null>(latest, original);
    return { ...v, more: (r ? item<T>(r)?.value.more : "") ?? "" };
  };
  // A shop's or listing's "newest version" counts only when its owner made it: anything else
  // falls back to the first version.
  const owners = new Map<string, Promise<Record | null>>();
  const ownLatest = async (fn_name: string, h: ActionHash): Promise<Record | null> => {
    const r = await rawCall<Record | null>(fn_name, h);
    if (!r || sameHash(r.signed_action.hashed.hash, h)) return r;
    const k = b64(h);
    if (!owners.has(k)) owners.set(k, rawCall<Record | null>(fn_name.replace("latest", "original"), h).catch(() => null));
    const first = await owners.get(k)!;
    if (!first) return null;
    const owner = first.signed_action.hashed.content.header.author;
    if (sameHash(owner, r.signed_action.hashed.content.header.author)) return r;
    // Someone else's version: the owner's own newest one instead (never simply the first).
    const all = await rawCall<Record[]>(fn_name.replace("latest", "all_revisions_for"), h).catch(() => null);
    if (!all) return null;
    const mine = all.filter(x => sameHash(x.signed_action.hashed.content.header.author, owner));
    return mine.reduce((a, x) => (x.signed_action.hashed.content.header.timestamp > a.signed_action.hashed.content.header.timestamp ? x : a), first);
  };
  const call = async <T>(fn_name: string, payload: unknown = null): Promise<T> =>
    (fn_name === "get_latest_store" || fn_name === "get_latest_product") && payload instanceof Uint8Array
      ? ((await ownLatest(fn_name, payload)) as T)
      : rawCall<T>(fn_name, payload);
  const rawCall = async <T>(fn_name: string, payload: unknown = null): Promise<T> => {
    payload = plain(payload);
    for (let i = 0; ; i++) {
      try {
        const ask = () => client.callZome({ role_name: "marketplace", zome_name: "marketplace", fn_name, payload }) as Promise<T>;
        const out = await (AGAIN.has(fn_name) ? shared(asking, fn_name, payload, ask) : ask());
        answered.set(true);
        if (isWrite(fn_name)) { listings = undefined; saved(); }
        return out;
      } catch (e: any) {
        const m = String(e?.message ?? e);
        const notReady = /signer undefined/i.test(m);
        if (!notReady && !/time(d)? ?out/i.test(m)) answered.set(true);
        // Another write landed at the same moment (e.g. during a bulk edit): nothing was saved, so try again.
        const headMoved = /source chain head has moved|HeadMoved/i.test(m);
        if (!(notReady && i < 40) && !(headMoved && i < 8)) throw e;
        await new Promise(r => setTimeout(r, notReady ? 250 : 200 + Math.random() * 400 * (i + 1)));
      }
    }
  };

  // Browser version: listings in lists carry small copies of their photos, marked
  // "data:image/…;pc=<listing>.<n>;base64,". Before anything is saved the real photos go back in
  // their places (the network would refuse a marked photo anyway, so nothing is ever lost).
  const LIGHT_MARK = /^data:image\/[a-z+]+;pc=([A-Za-z0-9_-]+)\.(\d+);base64,/;
  async function unlight(p: Product): Promise<Product> {
    const all = [p.cover_image, ...(p.images ?? [])];
    if (!all.some(x => typeof x === "string" && LIGHT_MARK.test(x))) return p;
    const full = new Map<string, string[]>();
    const real = async (x: string) => {
      const m = LIGHT_MARK.exec(x);
      if (!m) return x;
      if (!full.has(m[1])) {
        const r = await call<Record | null>("get_latest_product", decodeHashFromBase64(m[1]));
        const v = r ? item<Product>(r).value : null;
        if (!v) throw new Error(get(t)("mediaLate"));
        full.set(m[1], [v.cover_image, ...(v.images ?? [])]);
      }
      const y = full.get(m[1])![Number(m[2])];
      if (!y) throw new Error(get(t)("mediaLate"));
      return y;
    };
    const [cover_image = "", ...images] = await Promise.all(all.map(x => real(x ?? "")));
    return { ...p, cover_image, images };
  }

  const moderated = (): Promise<Set<string>> => {
    if (Date.now() - modAt < 60_000) return Promise.resolve(modSet);
    modAsk ??= call<{ item: ActionHash }[]>("get_moderated", null)
      .then(l => { modSet = new Set(l.map(x => b64(x.item))); modAt = Date.now(); try { localStorage.setItem(MOD, JSON.stringify([...modSet].slice(0, 5000))); } catch {} return modSet; })
      .catch(() => modSet).finally(() => { modAsk = null; });
    return modAsk;
  };
  /** Hidden by a moderator on the network or by the website's list: not shown to others and not
   *  for sale. `product` is the listing's first version; `store` its shop, when known. */
  const notForSale = async (product: ActionHash, store?: ActionHash | null): Promise<boolean> => {
    const hid = await moderated(), p = b64(product), s = store ? b64(store) : "";
    return isHiddenItem(p, s) || hid.has(p) || (!!s && hid.has(s));
  };
  async function many<T>(hashes: ActionHash[], fn: string): Promise<Item<T>[]> {
    if (fn === "get_latest_product_light") {
      // Browser version: one request for up to 40 listings (the seller service keeps them ready).
      const parts: ActionHash[][] = [];
      for (let i = 0; i < hashes.length; i += 40) parts.push(hashes.slice(i, i + 40));
      const got = await Promise.all(parts.map(p => call<(Record | null)[]>("get_latest_products_light", p).catch(() => Promise.all(p.map(h => call<Record | null>(fn, h).catch(() => null))))));
      return got.flatMap((rs, i) => rs.map((r, j) => (r ? item<T>(r, parts[i][j]) : null))).filter(Boolean) as Item<T>[];
    }
    const out = await Promise.all(
      hashes.map(async h => {
        const r = await call<Record | null>(fn, h).catch(() => null);
        return r ? item<T>(r, h) : null;
      }),
    );
    return out.filter(Boolean) as Item<T>[];
  }

  // A photo or video never changes, so each one is asked for once.
  const mediaSeen = new Map<string, string>();
  async function media(h: ActionHash): Promise<string | null> {
    const k = b64(h);
    const got = mediaSeen.get(k) ?? (await call<string | null>("get_media", h));
    if (got) mediaSeen.set(k, got);
    return got;
  }

  // The background check asks for messages twice (people's and the shop team's): read them once.
  let inbox: Promise<ChatMessage[]> | undefined;
  const allMessages = () => {
    if (inbox) return inbox;
    const mine = (inbox = call<ChatMessage[]>("get_my_messages", null));
    const forget = () => { if (inbox === mine) inbox = undefined; };
    mine.then(() => setTimeout(forget, 1500), forget);
    return mine;
  };
  const parts: PartStore = {
    put: data => call<{ hash: ActionHash; key: Uint8Array }>("add_order_file", { data }),
    get: async (hash, key) => (await call<{ data: Uint8Array } | null>("open_order_file", { hash, key }))?.data ?? null,
  };
  return {
    me: () => client.myPubKey,
    // stores
    createStore: (s: Store) => call<Record>("create_store", s).then(r => item<Store>(r)),
    updateStore: async (original: ActionHash, previous: ActionHash, s: Store) => {
      s = await keepMore("get_latest_store", original, s);
      const r = await call<Record>("update_store", { original_store_hash: original, previous_store_hash: previous, updated_store: s });
      freshStore(original, s);
      window.dispatchEvent(new Event("pc-shop-saved"));
      return r;
    },
    // Notes (room for later features): here, the iyzico payment link of an order.
    addNote: (about: ActionHash | null, kind: string, body: string) => call<ActionHash>("add_note", { about, kind, body }),
    deleteNote: (h: ActionHash) => call<null>("delete_note", h),
    notesAbout: (about: ActionHash, kind = "") => call<{ hash: ActionHash; author: AgentPubKey; created_at: number; kind: string; body: string }[]>("get_notes", { about, agent: null, kind }),
    latestStoreRecord: (h: ActionHash) => call<Record | null>("get_latest_store", h),
    getStore: (h: ActionHash) => call<Record | null>("get_latest_store", h).then(r => (r ? item<Store>(r, h) : null)),
    // Shops moved to a new computer are left out (see movekey.ts), except the seller's own.
    allStores: async () => (await many<Store>(targets(await call<Link[]>("get_all_stores")), "get_latest_store"))
      .filter(x => sameHash(x.author, client.myPubKey) || (!isMoved(b64(x.hash)) && !isHiddenShop(b64(x.hash)))),
    // products
    createProduct: async (p: Product) => call<Record>("create_product", await unlight(p)).then(r => item<Product>(r)),
    updateProduct: async (original: ActionHash, previous: ActionHash, p: Product) => {
      p = await keepMore("get_latest_product", original, await unlight(p));
      const r = await call<Record>("update_product", { original_product_hash: original, previous_product_hash: previous, updated_product: p });
      freshProduct(original, p);
      return r;
    },
    deleteProduct: async (h: ActionHash) => {
      const r = await call<Record | null>("get_latest_product", h).catch(() => null);
      const out = await call("delete_product", h);
      const st = r ? (() => { try { return item<Product>(r, h).value.store_hash; } catch { return null; } })() : null;
      if (st) freshGone(h, st);
      return out;
    },
    /** The same listing with its real photos (see unlight); the listing itself when it has them. */
    fullPhotos: (p: Product) => unlight(p),
    originalProduct: (h: ActionHash) => call<ActionHash>("get_original_product_hash", h),
    latestProduct: (h: ActionHash) => call<Record | null>("get_latest_product", h),
    /** Photos 6 to 20 and listing videos (data: URLs) are kept apart from the listing. */
    addMedia: async (data: string): Promise<ActionHash> => {
      // Already stored (an edit that keeps its photos): use it again.
      for (const [k, v] of mediaSeen) if (v === data) return decodeHashFromBase64(k);
      const h = await call<ActionHash>("add_media", data);
      mediaSeen.set(b64(h), data);
      return h;
    },
    media,
    notForSale,
    // Listings of shops a moderator hid are left out too (1.0; the listings' own hides are
    // already left out by the network list).
    allProducts: async () => {
      const [links, hidden] = await Promise.all([call<Link[]>("get_all_products"), moderated()]);
      return (await many<Product>(targets(links), WEB ? "get_latest_product_light" : "get_latest_product"))
        .filter(x => sameHash(x.author, client.myPubKey) || (!isMoved(b64(x.value.store_hash)) && !hidden.has(b64(x.value.store_hash)) && !isHiddenItem(b64(x.hash), b64(x.value.store_hash))));
    },
    /** `full`: with the real photos. Without it the browser version gets small copies of the
     *  photos (see unlight), which is enough for every list and much faster. */
    productsForStore: async (s: ActionHash, full = false) => {
      const lite = WEB && !full;
      const key = b64(s) + (lite ? ":light" : "");
      let kept = listings;
      if (kept?.key !== key) {
        const mine = { key, list: call<Link[]>("get_products_for_store", s).then(l => many<Product>(targets(l), lite ? "get_latest_product_light" : "get_latest_product")) };
        const forget = () => { if (listings === mine) listings = undefined; };
        mine.list.then(() => setTimeout(forget, SHARE_MS), forget);
        listings = kept = mine;
      }
      const hid = await moderated();
      // Copies: the caller may sort the list or change a listing in a form. Listings the website
      // hides (safety.ts) are left out, except for their own seller.
      // The same goes for what a moderator hid on the network: a hidden shop shows no listings.
      return (await kept.list).filter(p => sameHash(p.author, client.myPubKey) || (!isHiddenItem(b64(p.hash), key) && !hid.has(key) && !hid.has(b64(p.hash)))).map(p => ({ ...p, value: { ...p.value } }));
    },
    // Files up to 20 MB: those over 3 MB are kept in parts (see lib/parts.ts).
    setFile: async (product_hash: ActionHash, f: OpenedFile, progress?: (part: number, all: number) => void) =>
      call<FileInfo>("set_product_file", { product_hash, ...(await split(f, parts, progress)) }),
    addFile: async (product_hash: ActionHash, f: OpenedFile, progress?: (part: number, all: number) => void) =>
      call<FileInfo>("add_product_file", { product_hash, ...(await split(f, parts, progress)) }),
    removeFile: (file_hash: ActionHash) => call<null>("remove_product_file", file_hash),
    openFile: async (file_hash: ActionHash) => { const f = await call<OpenedFile | null>("get_my_product_file", file_hash); return f && join(f, parts, get(t)("partsLate")); },
    fileInfo: (h: ActionHash) => call<FileInfo | null>("get_my_product_file_info", h),
    fileList: async (h: ActionHash) => (await call<FileInfo[]>("get_my_product_files", h)).map(realInfo),
    // orders
    /** Physical orders give the address; `sent` is what the buyer wrote and the files they
     *  chose for the personalization boxes. Both are sealed for the seller. */
    placeOrder: async (order: Order, address: string | null, sent: Sent) => {
      // The order names the listing's newest version; hides are kept by its first one.
      const first = await call<ActionHash>("get_original_product_hash", order.product_hash).catch(() => order.product_hash);
      const rec = await call<Record | null>("get_latest_product", first).catch(() => null);
      const shop = rec ? (() => { try { return item<Product>(rec, first).value.store_hash; } catch { return null; } })() : null;
      if (isHiddenItem(b64(order.product_hash)) || (await notForSale(first, shop))) throw new Error(get(t)("sfNoOrder"));
      const files = await Promise.all(sent.files.map(async f => ({ b: f.box, n: f.name, m: f.mime,
        ...(await call<{ hash: ActionHash; key: Uint8Array }>("add_order_file", { data: f.data })) })));
      const made = item<Order>(await call<Record>("place_order", { order, address, details: detailsText(sent, files) }));
      // The seller's order e-mail (web/src/mail.js appOrderMail): the site can't see app orders.
      fetch(SITE_URL + "/api/notify/apporder", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ product: b64(order.product_hash), order: made.key }) }).catch(() => {});
      return made;
    },
    /** The sealed personalization of an order as text (see lib/orderdetails.ts). */
    readDetails: (h: ActionHash) => call<string | null>("read_details", h),
    openOrderFile: (hash: ActionHash, key: Uint8Array) => call<{ data: Uint8Array } | null>("open_order_file", { hash, key }),
    shipOrder: (order_hash: ActionHash, shipment: Shipment) => call<Record>("ship_order", { order_hash, shipment }),
    readShipTo: (h: ActionHash) => call<string | null>("read_ship_to", h),
    getOrder: async (h: ActionHash) => { const r = await call<Record | null>("get_order", h); return r ? item<Order>(r) : null; },
    readContact: (h: ActionHash) => call<string | null>("read_contact", h),
    /** Any record by its hash, signature included (get_order reads whatever the hash names). */
    record: (h: ActionHash) => call<Record | null>("get_order", h),
    // messages
    sendMessage: async (to: AgentPubKey, text: string, about: ActionHash | null = null) => {
      try { return await call<ActionHash>("send_message", { to, about, text }); } finally { inbox = undefined; }
    },
    /** Messages for the inbox: not between team apps, and nothing from people the seller blocked
     *  (lib/block.ts). The notifications, counters and automatic answers all read this. */
    myMessages: async () => (await allMessages()).filter(m => !isTeam(m.text) && !isBlockedAgent(encodeHashToBase64(m.from))),
    /** Hidden messages between the apps of people who run a shop together (lib/team.ts). */
    teamMessages: async () => (await allMessages()).filter(m => isTeam(m.text)),
    /** Keeps a locked file; whoever has its key can open it with openOrderFile. */
    putFile: (data: Uint8Array) => parts.put(data),
    reportProblem: (order_hash: ActionHash, reason: string, message: string) => call<Record>("report_problem", { order_hash, reason, message }),
    reportsForOrder: async (h: ActionHash) => (await call<Record[]>("get_reports_for_order", h)).map(r => item<Report>(r)),
    reportsAboutMe: async () => (await call<Record[]>("get_reports_about_me", null)).map(r => item<Report>(r)),
    /** Everything sent for an order: files in order, or parcels (oldest first). */
    deliveries: async (h: ActionHash) => (await call<DeliveryInfo[]>("list_deliveries", h)).map(realInfo),
    openOne: async (delivery: ActionHash) => join(await call<OpenedFile>("open_one_delivery", delivery), parts, get(t)("partsLate")),
    parcels: async (h: ActionHash): Promise<Shipment[]> => {
      const list = (await call<DeliveryInfo[]>("list_deliveries", h)).filter(d => d.mime === SHIPMENT_MIME);
      return Promise.all(list.map(async d => JSON.parse(new TextDecoder().decode((await call<OpenedFile>("open_one_delivery", d.hash)).data))));
    },
    addParcel: (order_hash: ActionHash, shipment: Shipment) => call<Record>("add_parcel", { order_hash, shipment }),
    /** Note a cancellation or a refund on an order; the buyer sees it. */
    markOrder: (order_hash: ActionHash, kind: OrderEvent["kind"], amount = "") => call<Record>("mark_order", { order_hash, kind, amount }),
    unmarkOrder: (event: ActionHash) => call<null>("unmark_order", event),
    orderMarks: async (h: ActionHash): Promise<OrderMarks> => {
      const events = (await call<Record[]>("get_order_events", h).catch(() => [])).map(r => item<OrderEvent>(r));
      return { events, cancelled: events.some(e => e.value.kind === "cancelled"),
        refunded: events.reduce((a, e) => a + (e.value.kind === "refunded" ? toCents(e.value.amount) : 0), 0) };
    },
    /** Since when a shop is here and how many items it sold (sent, not cancelled or paid back). null on older networks. */
    storeStats: async (store: ActionHash) => {
      const st = await call<{ opened_at: number; sales: number; more: boolean } | null>("web_store_stats", b64(store)).catch(() => null);
      if (!st) return null;
      // Sales on older networks (kept by peer-craft.com at each big update); none when offline.
      const old = await fetch(`${SITE_URL}/api/shop/carried-sales/${b64(store)}`).then(r => r.ok ? r.json() : null).catch(() => null);
      if (old && Number.isInteger(old.sales) && old.sales > 0) st.sales += old.sales;
      return st;
    },
    /** Why a code can't be used any more ("used" = its limit is reached), as far as this computer knows. */
    codeProblem: async (product: ActionHash, code: string) =>
      (await call<{ problem: string } | null>("web_code", { product_id: b64(product), code }).catch(() => null))?.problem ?? "",
    myOrders: async () => many<Order>(targets(await call<Link[]>("get_my_orders", client.myPubKey)), "get_order"),
    mySales: async () => many<Order>(targets(await call<Link[]>("get_my_sales")), "get_order"),
    deliver: (h: ActionHash) => call<Record>("deliver_order", h),
    isDelivered: (h: ActionHash) => call<boolean>("is_order_delivered", h),
    // reviews
    createReview: (r: Review) => call<Record>("create_review", r),
    /** This network's reviews, then those carried from an earlier one (lib/history.ts), marked `carried`. */
    reviewsForProduct: async (p: ActionHash) => {
      const [own, old] = await Promise.all([
        many<Review>(targets(await call<Link[]>("get_reviews_for_product", p)), "get_review"),
        call<{ hash: ActionHash; review: Review; written_at: number; buyer: AgentPubKey }[]>("get_carried_reviews", p).catch(() => []),
      ]);
      // The same listing before its shop moved here (browser to app, new computer): the buyers' own
      // reviews, still on the old listing. The site names it only for a proven move (shopmove.js).
      const before = (await Promise.all(((await itemsFrom())[b64(p)] ?? []).map(async id =>
        many<Review>(targets(await call<Link[]>("get_reviews_for_product", decodeHashFromBase64(id)).catch(() => [])), "get_review")))).flat()
        .map(r => ({ ...r, value: { ...r.value, product_hash: p } }));
      return [...own, ...before, ...old.map(c => ({ hash: c.hash, key: b64(c.hash), author: c.buyer, time: Math.floor(c.written_at / 1000),
        value: { ...c.review, product_hash: p, carried: true } }))] as Item<Review>[];
    },
    /** Puts back a review from an earlier network with its original signed records (see lib/history.ts). */
    carryReview: (c: { review: Record; order: Record; carry_note: Record; new_key_sig: Uint8Array; product_hash: ActionHash; proof: string[] }) =>
      call<ActionHash>("carry_review", c),
    replyToReview: (review_hash: ActionHash, text: string) => call<null>("reply_to_review", { review_hash, text }),
    reviewReply: (review_hash: ActionHash) => call<string | null>("get_review_reply", review_hash),
    reviewsForOrder: async (o: ActionHash) =>
      many<Review>(targets(await call<Link[]>("get_reviews_for_order", o)), "get_review"),
  };
}

export type Api = ReturnType<typeof api>;

// { listing: [the same listing in the shops this one moved from] }, asked at most every 10 minutes.
let fromAt = 0, fromMap: Promise<{ [id: string]: string[] }> = Promise.resolve({});
function itemsFrom() {
  if (Date.now() - fromAt > 600_000) {
    fromAt = Date.now();
    fromMap = fetch(`${SITE_URL}/api/shop/items-from`, { signal: AbortSignal.timeout(8000) }).then(r => (r.ok ? r.json() : null)).then(x => x?.from ?? {}).catch(() => { fromAt = 0; return {}; });
  }
  return fromMap;
}

// While an app fills up after its first start, these questions go to other computers. Each of those
// answers only a few at a time (5 on a small computer) and ignores the rest without a word (Holochain's own limit), so "Opening your
// shop" could stay for minutes. So: the same question is asked once for everyone who wants it at that
// moment, and one without an answer is asked again after a few seconds.
const AGAIN = new Set(["get_all_stores", "get_latest_store", "get_original_store", "get_latest_product", "get_products_for_store",
  "get_my_sales", "get_my_orders", "get_my_messages", "get_order", "get_order_events", "is_order_delivered", "get_reviews_for_product"]);
function shared<T>(asking: Map<string, Promise<unknown>>, fn: string, payload: unknown, ask: () => Promise<T>): Promise<T> {
  const key = fn + (payload instanceof Uint8Array ? b64(payload) : JSON.stringify(payload));
  let p = asking.get(key) as Promise<T> | undefined;
  if (!p) { p = askAgain(ask); asking.set(key, p); const gone = () => { asking.delete(key); }; p.then(gone, gone); }
  return p;
}
function askAgain<T>(ask: () => Promise<T>, after = [5_000, 8_000, 12_000, 15_000]): Promise<T> {
  return new Promise((yes, no) => {
    let out = 0, i = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const go = () => {
      out++;
      ask().then(v => { clearTimeout(timer); i = after.length; yes(v); }, e => {
        // A real refusal ends it at once; a timeout only when nothing else is on its way.
        if (!/time(d)? ?out/i.test(String(e?.message ?? e)) || (--out === 0 && i >= after.length)) { clearTimeout(timer); i = after.length; no(e); }
      });
      if (i < after.length) timer = setTimeout(go, after[i++]);
    };
    go();
  });
}

/** Find the original (first) hash of a product from any of its revisions. */
export function sameHash(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** The seller's working days (0 = Sunday) and days off, kept on this computer. */
export type Schedule = { days: number[]; off: string[] };
export function schedule(): Schedule {
  try { const s = JSON.parse(localStorage.getItem("peercraft.schedule") ?? ""); if (Array.isArray(s?.days) && s.days.length) return { days: s.days, off: s.off ?? [] }; } catch {}
  return { days: [1, 2, 3, 4, 5], off: [] };
}
export function saveSchedule(s: Schedule) { try { localStorage.setItem("peercraft.schedule", JSON.stringify(s)); } catch {} }
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Order time + processing days, counting only the seller's working days. */
export function shipByDate(t: number, days: number) {
  const { days: work, off } = schedule();
  const d = new Date(t);
  let left = Math.max(0, days), guard = 0;
  while (left > 0 && guard++ < 400) { d.setDate(d.getDate() + 1); if (work.includes(d.getDay()) && !off.includes(isoDay(d))) left--; }
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** When the seller marked each order shipped (kept on this computer; the network keeps no time we can read cheaply). */
const SHIPPED_KEY = "peercraft.shippedAt";
export function shippedAt(): { [k: string]: number } {
  try { return JSON.parse(localStorage.getItem(SHIPPED_KEY) ?? "{}"); } catch { return {}; }
}
export function markShippedAt(orderKey: string) {
  const all = shippedAt();
  all[orderKey] = Date.now();
  try { localStorage.setItem(SHIPPED_KEY, JSON.stringify(all)); } catch {}
}
