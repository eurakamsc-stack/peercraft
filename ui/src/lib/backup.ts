// Shop backup: the shop and every listing (with its video) in one JSON object.
// Used by Settings > Back up your shop, and by the automatic carry-over between big versions.
// A FULL backup also keeps past sales (with the buyers' addresses), messages and this
// computer's settings, and the shop's move secret; it is always locked with a password (lock.ts).
import { decodeHashFromBase64 } from "@holochain/client";
import { b64, item, sameHash, type Api, type Item, type Product, type Store } from "./api";
import { moveSecret } from "./movekey";
import { placePhotos, placeVideos } from "./media";
import { detailsLine, orderDetails } from "./orderdetails";

export type PastSale = {
  time: number; product: string; quantity: number; choices: string[]; personalization: string;
  method: string; price: string; shipping: string; currency: string; discount: number; country: string;
  contact: string; address: string; delivered: boolean;
};
export type PastMessage = { time: number; mine: boolean; with: string; text: string };
/** A file of a digital listing, base64. */
export type SavedFile = { name: string; mime: string; data: string };
export type ShopBackup = {
  kind: "peercraft-shop-backup"; version: 1 | 2; saved: number;
  /** The products of a set are written as listing ids. */
  store: Omit<Store, "sets"> & { sets?: { name: string; percent: number; products: string[] }[] };
  /** `photos` are photos 6 to 20 and `clips` the videos (data URLs). Before 0.8 there was one `video`. */
  products: (Omit<Product, "store_hash" | "more_photos" | "videos"> & { id?: string; photos?: string[]; clips?: string[]; video?: string;
    /** Files buyers get: in full backups and in the carry-over copy only. */
    files?: SavedFile[] })[];
  /** Names of files too big to fit in this copy. */
  left_out?: string[];
  /** Full backups only. */
  store_id?: string; move_secret?: string; sales?: PastSale[]; messages?: PastMessage[]; local?: Record<string, string>;
};
export type Archive = { saved: number; shop: string; sales: PastSale[]; messages: PastMessage[] };
const ARCHIVE = "peercraft.archive";
export const archive = (): Archive | null => { try { return JSON.parse(localStorage.getItem(ARCHIVE) || "null"); } catch { return null; } };

// This computer's own settings worth keeping (order stages, saved replies, shipping profiles...).
const LOCAL_SKIP = /^peercraft\.(moveSecret|moveSecretFor|archive|shopDraft|lastBackup|team|carry\w+|farewell\w*|vault(At|Mark|Err|Left|Checked))$/;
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
const CARRY_SKIP = /^peercraft\.(cart|favItems|followedShops|savedForLater|seen\w+|readMsgs|starredConvs|trashedConvs|archivedConvs|convLabels|vacReplied|orderStageOf|shippedAt|paidOrders|net|carry\w+)$/;
/** Settings on this computer point to listings by id: put the new ids in place of the old. */
export function renameIds(ids: [string, string][]) {
  const map = new Map(ids);
  for (const [k, v] of Object.entries(localSettings())) {
    const now = v.replace(/uhCkk[A-Za-z0-9_-]{48}/g, id => map.get(id) ?? id);
    if (now !== v) localStorage.setItem(k, now);
  }
}
/** Settings from a backup: those this computer doesn't have yet, or (`all`) in place of its own. */
export function restoreSettings(b: ShopBackup, all = false) {
  for (const [k, v] of Object.entries(b.local ?? {})) {
    // Website mailbox keys (webinbox.ts) join the ones here: each opens its own messages.
    if (k === "peercraft.inboxKeys") {
      try {
        const have = JSON.parse(localStorage.getItem(k) || "[]"), add = JSON.parse(v);
        if (Array.isArray(have) && Array.isArray(add)) localStorage.setItem(k, JSON.stringify([...have, ...add.filter(x => x && !have.some((h: { pub?: string }) => h?.pub === x.pub))]));
      } catch {}
      continue;
    }
    if (k.startsWith("peercraft.") && (all || localStorage.getItem(k) === null)) localStorage.setItem(k, v);
  }
}

const toText = (d: Uint8Array) => { let s = ""; for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000)); return btoa(s); };
const toBytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
/** Most file contents a copy can hold: one JSON text has to stay well under the 500 MB a text can have. */
const ROOM = 220_000_000;
async function savedFiles(api: Api, p: Item<Product>, room: { left: number; out: string[] }): Promise<SavedFile[]> {
  if (p.value.kind !== "digital") return [];
  const out: SavedFile[] = [];
  for (const f of await api.fileList(p.hash)) {
    if (f.size > room.left) { room.out.push(f.file_name); continue; }
    room.left -= f.size;
    const o = f.hash && (await api.openFile(f.hash));
    if (o) out.push({ name: o.file_name, mime: o.mime, data: toText(o.data) });
  }
  return out;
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
      personalization: detailsLine(await orderDetails(api, o)),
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

/** The copy for the automatic carry-over: shop, listings, settings and the shop's move secret. */
export async function makeCarry(api: Api, media: "all" | "photos" | "none"): Promise<ShopBackup | null> {
  const b = await makeBackup(api, media === "all", false, media !== "none", media !== "none");
  const store = b && (await myShop(api));
  if (!b || !store) return null;
  return { ...b, store_id: b64(store.hash), move_secret: moveSecret(),
    local: Object.fromEntries(Object.entries(localSettings()).filter(([k]) => !CARRY_SKIP.test(k))) };
}

export async function makeBackup(api: Api, withVideos = false, full = false, morePhotos = true, withFiles = full): Promise<ShopBackup | null> {
  const store = await myShop(api);
  if (!store) return null;
  const room = { left: ROOM, out: [] as string[] };
  const products = await Promise.all((await api.productsForStore(store.hash, true)).map(async p => {
    const { store_hash, more_photos, videos, ...rest } = p.value; void store_hash;
    const media = async (list: Uint8Array[] = []) => (await Promise.all(list.map(h => api.media(h).catch(() => null)))).filter((x): x is string => !!x);
    const photos = morePhotos ? await media(more_photos) : [], clips = withVideos ? await media(videos) : [];
    const files = withFiles ? await savedFiles(api, p, room) : [];
    return { ...rest, id: p.key, ...(files.length ? { files } : {}), ...(photos.length ? { photos } : {}), ...(clips.length ? { clips } : {}) };
  }));
  const b: ShopBackup = { kind: "peercraft-shop-backup", version: full ? 2 : 1, saved: Date.now(), products,
    store: { ...store.value, sets: (store.value.sets ?? []).map(s => ({ ...s, products: s.products.map(b64) })) } };
  if (room.out.length) b.left_out = room.out;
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
  restoreSettings(b);
  if (newShop && b.move_secret) localStorage.setItem("peercraft.moveSecret", b.move_secret);
  return merged.sales.length;
}

/** "Buy together" sets name listings, so they come back last, with the listings' new ids. */
async function restoreSets(api: Api, b: ShopBackup, ids: [string, string][]) {
  const now = await myShop(api), map = new Map(ids);
  if (!now || !b.store.sets?.length || now.value.sets?.length) return;
  const here = new Set((await api.productsForStore(now.hash)).map(p => p.key));
  const sets = b.store.sets.map(s => ({ ...s, products: s.products.map(id => map.get(id) ?? id) }))
    .filter(s => s.products.every(id => here.has(id)))
    .map(s => ({ ...s, products: s.products.map(id => decodeHashFromBase64(id)) }));
  if (!sets.length) return;
  const latest = await api.latestStoreRecord(now.hash);
  await api.updateStore(now.hash, latest?.signed_action.hashed.hash ?? now.hash, { ...now.value, sets });
}

/** Puts a backup into this app: makes the shop if there is none, adds listings not there yet (by title).
 *  `ids`: the listings' ids in the backup and the ones they have now. */
export async function restoreBackup(api: Api, b: ShopBackup, progress: (done: number, all: number) => void = () => {}): Promise<{ added: number; failed: number; storeId: string; created: boolean; ids: [string, string][] }> {
  let store = await myShop(api);
  const created = !store;
  if (!store) store = await api.createStore({ ...b.store, sets: [] });
  const secs = store.value.sections ?? [];
  const have = new Map((await api.productsForStore(store.hash)).map(p => [p.value.title, p.key]));
  const ids: [string, string][] = [];
  let added = 0, failed = 0;
  const giveFiles = async (id: string, files: SavedFile[]) => {
    if (!files.length) return;
    const h = decodeHashFromBase64(id), there = new Set((await api.fileList(h)).map(f => f.file_name));
    for (const f of files) if (!there.has(f.name)) await api.addFile(h, { file_name: f.name, mime: f.mime, data: toBytes(f.data) });
  };
  for (const [i, p] of (b.products ?? []).entries()) {
    progress(i, b.products.length);
    const { id, photos = [], clips = [], files = [], video, ...rest } = p;
    const there = have.get(p.title);
    if (there) {
      if (id && id !== there) ids.push([id, there]);
      // The app was closed halfway: the listing is there, some of its files may not be.
      await giveFiles(there, files).catch(() => { failed++; });
      continue;
    }
    try {
      const media = { ...(await placePhotos(api, [rest.cover_image, ...(rest.images ?? []), ...photos].filter(Boolean))), videos: await placeVideos(api, video ? [video, ...clips] : clips) };
      const made = await api.createProduct({ ...rest, ...media, section: secs.includes(rest.section ?? "") ? rest.section : "", store_hash: store.hash } as Product);
      if (id) ids.push([id, made.key]);
      await giveFiles(made.key, files);
      added++;
    } catch { failed++; }
  }
  await restoreSets(api, b, ids).catch(e => { failed++; console.error("[peercraft] sets", e); });
  return { added, failed, storeId: b64(store.hash), created, ids };
}

export const isBackup = (b: any): b is ShopBackup => b?.kind === "peercraft-shop-backup" && !!b.store;
