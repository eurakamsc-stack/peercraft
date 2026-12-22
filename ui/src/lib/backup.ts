// Shop backup: the shop and every listing (with its video) in one JSON object.
// Used by Settings > Back up your shop, and by the automatic carry-over between big versions.
// A FULL backup also keeps past sales (with the buyers' addresses), messages and this
// computer's settings, and the shop's move secret; it is always locked with a password (lock.ts).
import { b64, item, sameHash, type Api, type Item, type Product, type Store } from "./api";
import { moveSecret } from "./movekey";

export type PastSale = {
  time: number; product: string; quantity: number; choices: string[]; personalization: string;
  method: string; price: string; shipping: string; currency: string; discount: number; country: string;
  contact: string; address: string; delivered: boolean;
};
export type PastMessage = { time: number; mine: boolean; with: string; text: string };
export type ShopBackup = {
  kind: "peercraft-shop-backup"; version: 1 | 2; saved: number; store: Store;
  products: (Omit<Product, "store_hash"> & { id?: string; video?: string })[];
  /** Full backups only. */
  store_id?: string; move_secret?: string; sales?: PastSale[]; messages?: PastMessage[]; local?: Record<string, string>;
};
export type Archive = { saved: number; shop: string; sales: PastSale[]; messages: PastMessage[] };
const ARCHIVE = "peercraft.archive";
export const archive = (): Archive | null => { try { return JSON.parse(localStorage.getItem(ARCHIVE) || "null"); } catch { return null; } };

// This computer's own settings worth keeping (order stages, saved replies, shipping profiles...).
const LOCAL_SKIP = /^peercraft\.(moveSecret|moveSecretFor|archive|shopDraft|lastBackup)$/;
function localSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith("peercraft.") && !LOCAL_SKIP.test(k)) out[k] = localStorage.getItem(k) ?? "";
  }
  return out;
}

// What the automatic carry-over leaves out: marks about messages, orders and other shops of the
// old network, which mean nothing on the new one.
const CARRY_SKIP = /^peercraft\.(cart|favItems|followedShops|savedForLater|seen\w+|readMsgs|starredConvs|trashedConvs|orderStageOf|shippedAt|paidOrders|net|carry\w+)$/;
/** The copy for the automatic carry-over: shop, listings, settings and the shop's move secret,
 *  so that a big update can also move what the site keeps for the shop. */
export async function makeCarry(api: Api, withVideos: boolean): Promise<ShopBackup | null> {
  const b = await makeBackup(api, withVideos);
  const store = b && (await myShop(api));
  if (!b || !store) return null;
  return { ...b, store_id: b64(store.hash), move_secret: moveSecret(),
    local: Object.fromEntries(Object.entries(localSettings()).filter(([k]) => !CARRY_SKIP.test(k))) };
}

async function pastSales(api: Api): Promise<PastSale[]> {
  const sales = await api.mySales().catch(() => []);
  const titles = new Map<string, string>();
  return Promise.all(sales.map(async o => {
    const v = o.value, key = b64(v.product_hash);
    if (!titles.has(key)) {
      const p = await api.latestProduct(v.product_hash).catch(() => null);
      titles.set(key, p ? item<Product>(p).value.title : "");
    }
    const contact = (await api.readContact(o.hash).catch(() => null)) ?? "";
    const address = (await api.readShipTo(o.hash).catch(() => null)) ?? "";
    const delivered = await api.isDelivered(o.hash).catch(() => false);
    return {
      time: o.time, product: titles.get(key) ?? "", quantity: v.quantity ?? 1, choices: v.choices ?? [],
      personalization: [v.personalization ?? "", ...(v.extra_personalization ?? [])].filter(Boolean).join(" | "),
      method: v.method || "hot", price: v.price_fiat || v.price_hot || "", shipping: v.shipping_fiat || v.shipping_hot || "",
      currency: v.currency || (v.method && v.method !== "hot" ? "" : "HOT"), discount: v.discount_percent ?? 0,
      country: v.ship_country ?? "", contact, address, delivered,
    };
  }));
}
async function pastMessages(api: Api): Promise<PastMessage[]> {
  const me = api.me();
  return (await api.myMessages().catch(() => [])).map(m => {
    const mine = sameHash(m.from, me);
    return { time: m.time, mine, with: b64(mine ? m.to : m.from), text: m.text };
  });
}

export async function myShop(api: Api): Promise<Item<Store> | null> {
  const stores = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
  const first = stores[0];
  if (!first) return null;
  return (await api.getStore(first.hash)) ?? first;
}

export async function makeBackup(api: Api, withVideos = false, full = false): Promise<ShopBackup | null> {
  const store = await myShop(api);
  if (!store) return null;
  const products = await Promise.all((await api.productsForStore(store.hash)).map(async p => {
    const { store_hash, ...rest } = p.value; void store_hash;
    const video = withVideos ? (await api.getVideo(p.hash).catch(() => null)) ?? "" : "";
    return { ...rest, id: p.key, ...(video ? { video } : {}) };
  }));
  const b: ShopBackup = { kind: "peercraft-shop-backup", version: full ? 2 : 1, saved: Date.now(), store: store.value, products };
  if (full) {
    b.store_id = b64(store.hash);
    b.move_secret = moveSecret();
    b.sales = await pastSales(api);
    b.messages = await pastMessages(api);
    b.local = localSettings();
  }
  return b;
}

/** Full backups: keeps past sales and messages readable on this computer, and puts back
 *  settings this computer doesn't have yet. Returns the number of past sales. */
export function restoreExtras(b: ShopBackup, newShop: boolean): number {
  if (!b.sales && !b.messages) return 0;
  const old = archive();
  const merged: Archive = { saved: b.saved, shop: b.store.name, sales: b.sales ?? [], messages: b.messages ?? [] };
  if (old && old.saved > b.saved) return old.sales.length;
  try { localStorage.setItem(ARCHIVE, JSON.stringify(merged)); } catch {}
  for (const [k, v] of Object.entries(b.local ?? {})) if (k.startsWith("peercraft.") && localStorage.getItem(k) === null) localStorage.setItem(k, v);
  if (newShop && b.move_secret) localStorage.setItem("peercraft.moveSecret", b.move_secret);
  return merged.sales.length;
}

/** Puts a backup into this app: makes the shop if there is none, adds listings not there yet (by title). */
export async function restoreBackup(api: Api, b: ShopBackup): Promise<{ added: number; failed: number; storeId: string; created: boolean }> {
  let store = await myShop(api);
  const created = !store;
  if (!store) store = await api.createStore({ ...b.store });
  const secs = store.value.sections ?? [];
  const have = new Set((await api.productsForStore(store.hash)).map(p => p.value.title));
  let added = 0, failed = 0;
  for (const p of b.products ?? []) {
    if (have.has(p.title)) continue;
    const { video, id, ...rest } = p; void id;
    try {
      const made = await api.createProduct({ ...rest, section: secs.includes(rest.section ?? "") ? rest.section : "", store_hash: store.hash } as Product);
      if (video) await api.setVideo(made.hash, video).catch(() => {});
      added++;
    } catch { failed++; }
  }
  return { added, failed, storeId: b64(store.hash), created };
}

export const isBackup = (b: any): b is ShopBackup => b?.kind === "peercraft-shop-backup" && !!b.store;
