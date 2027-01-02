// Shop backup: the shop and every listing (with its video) in one JSON object.
// Used by Settings > Back up your shop, and by the automatic carry-over between big versions.
// A FULL backup also keeps past sales (with the buyers' addresses), messages and this
// computer's settings, and the shop's move secret; it is always locked with a password (lock.ts).
import { fromB64 as toBytes, toB64 as toText } from "./bytes";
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
  /** Recovery copies of the desktop app only: the key the shop belongs to (lib/samekey.ts). */
  keys?: unknown;
  /** Full backups only. */
  store_id?: string; move_secret?: string; sales?: PastSale[]; messages?: PastMessage[]; local?: Record<string, string>;
};
export type Archive = { saved: number; shop: string; sales: PastSale[]; messages: PastMessage[] };
const ARCHIVE = "peercraft.archive";
export const archive = (): Archive | null => { try { return JSON.parse(localStorage.getItem(ARCHIVE) || "null"); } catch { return null; } };

// This computer's own settings worth keeping (order stages, saved replies, shipping profiles...).
// Secrets that belong to this computer alone stay out of every copy: the recovery key (the seller
// has it on paper and types it again), the helper list, the shop's site secret (it travels in its
// own field of a full backup), and marks about copies.
const LOCAL_SKIP = /^peercraft\.(moveSecret\w*|archive|shopDraft|lastBackup|team|carry\w+|farewell\w*|vault\w+|modHidden|hidden2?)$/;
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
const CARRY_SKIP = /^peercraft\.(cart|favItems|followedShops|savedForLater|seen\w+|readMsgs|starredConvs|trashedConvs|archivedConvs|convLabels|vacReplied|orderStageOf|shippedAt|trustAt|paidOrders|net|carry\w+)$/;
/** Browser version: its settings stay when the network changes, so these marks are removed there. */
export function dropOldMarks() {
  for (const k of Object.keys(localStorage)) if (CARRY_SKIP.test(k) && !/^peercraft\.(carry|net$)/.test(k)) localStorage.removeItem(k);
}
/** Settings on this computer point to listings by id: put the new ids in place of the old. */
export function renameIds(ids: [string, string][]) {
  const map = new Map(ids);
  for (const [k, v] of Object.entries(localSettings())) {
    const now = v.replace(/uhCkk[A-Za-z0-9_-]{48}/g, id => map.get(id) ?? id);
    if (now !== v) localStorage.setItem(k, now);
  }
}
/** How far the settings inside a copy are believed:
 *  "own"    = this computer's own carry-over file, or a full backup that holds this very shop's secret;
 *  "locked" = a password-locked full backup or a recovery copy that the shop here was just made from;
 *  "file"   = anything else (a plain file, or a copy of some other shop). */
export type Trust = "own" | "locked" | "file";
// From any file: how things look and the seller's own lists. Nothing here gives anyone rights,
// names a secret, or changes what is sent or paid.
const SAFE = new Set(["lang", "theme", "currency", "country", "listLang", "listLayout", "orderStages", "savedReplies",
  "shipProfiles", "shipProfileOf", "profiles", "schedule", "msgLabels", "hiddenTips", "attrTyped", "ownNotes"].map(k => "peercraft." + k));
// Never from a file, whatever it is: secrets and rights of one computer, and marks that only
// mean something where they were made.
const NEVER = /^peercraft\.(moveSecret\w*|team|carry\w+|carriedDone|farewell\w*|vault\w+|trustAt|paidOrders|archive|shopDraft|lastBackup|net|hidden2?|modHidden|lateDays|lateBack|updateLater)$/;
function mayRestore(k: string, trust: Trust): boolean {
  if (!k.startsWith("peercraft.")) return false;
  if (trust === "own") return true;
  if (NEVER.test(k)) return false;
  return trust === "locked" || SAFE.has(k);
}
/** Call BEFORE the copy is put back. `locked`: it was opened with the seller's password or recovery key. */
export async function trustOf(api: Api, b: ShopBackup, locked: boolean): Promise<Trust> {
  if (!locked) return "file";
  const mine = await myShop(api).catch(() => null);
  if (!mine) return "locked";
  const secret = localStorage.getItem("peercraft.moveSecret");
  return !!secret && b.move_secret === secret && b.store_id === b64(mine.hash) ? "own" : "file";
}
/** Settings from a copy: those this computer doesn't have yet, or (`all`) in place of its own.
 *  Only the names its `trust` allows are taken (the carry-over file is this computer's own). */
export function restoreSettings(b: ShopBackup, all = false, trust: Trust = "file") {
  if (!b.local || typeof b.local !== "object") return;
  for (const [k, v] of Object.entries(b.local)) {
    if (typeof v !== "string" || !mayRestore(k, trust)) continue;
    // Website mailbox keys (webinbox.ts) join the ones here: each opens its own messages.
    if (k === "peercraft.inboxKeys") {
      if (trust === "file") continue;
      try {
        const have = JSON.parse(localStorage.getItem(k) || "[]"), add = JSON.parse(v);
        if (Array.isArray(have) && Array.isArray(add)) localStorage.setItem(k, JSON.stringify([...have, ...add.filter(x => x && !have.some((h: { pub?: string }) => h?.pub === x.pub))]));
      } catch {}
      continue;
    }
    if (all || localStorage.getItem(k) === null) localStorage.setItem(k, v);
  }
}

/** Most file contents a copy can hold, and the longest text of a whole copy: locking makes it a third
 *  longer, and one text can have about 530 million characters. Photos and videos come first, files take what is left. */
const ROOM = 220_000_000, TEXT = 370_000_000;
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
  const listed = await api.productsForStore(store.hash, true);
  const bare = await Promise.all(listed.map(async p => {
    const { store_hash, more_photos, videos, ...rest } = p.value; void store_hash;
    const media = async (list: Uint8Array[] = []) => (await Promise.all(list.map(h => api.media(h).catch(() => null)))).filter((x): x is string => !!x);
    const photos = morePhotos ? await media(more_photos) : [], clips = withVideos ? await media(videos) : [];
    return { ...rest, id: p.key, ...(photos.length ? { photos } : {}), ...(clips.length ? { clips } : {}) };
  }));
  const chars = bare.reduce((n, p) => n + [p.cover_image, ...(p.images ?? []), ...(p.photos ?? []), ...(p.clips ?? [])].reduce((a, x) => a + (x?.length ?? 0), 0), 0);
  room.left = Math.max(0, Math.min(ROOM, (TEXT - chars) * 0.75));
  const products: ShopBackup["products"] = [];
  for (const [i, p] of bare.entries()) {
    const files = withFiles ? await savedFiles(api, listed[i], room) : [];
    products.push({ ...p, ...(files.length ? { files } : {}) });
  }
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
 *  settings this computer doesn't have yet (see `Trust`). Returns the number of past sales. */
export function restoreExtras(b: ShopBackup, newShop: boolean, trust: Trust = "file"): number {
  if (!b.sales && !b.messages) return 0;
  const old = archive();
  const merged: Archive = { saved: b.saved, shop: b.store.name, sales: b.sales ?? [], messages: b.messages ?? [] };
  // A file that isn't proven to be this shop's never takes the place of the history kept here.
  if (old && (old.saved > b.saved || trust === "file")) return old.sales.length;
  try { localStorage.setItem(ARCHIVE, JSON.stringify(merged)); } catch {}
  restoreSettings(b, false, trust);
  // The shop's site secret is only taken over with a copy the seller opened with their password or key.
  if (newShop && trust !== "file" && typeof b.move_secret === "string" && /^[0-9a-f]{64}$/.test(b.move_secret)) localStorage.setItem("peercraft.moveSecret", b.move_secret);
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

/** The shop's `more` text. Its website mailbox stays only when the key that opens it is here or in
 *  the copy (a plain file has none): otherwise buyers would write to a mailbox nobody can open.
 *  The app then makes a new one by itself (webinbox.ts, ensureInbox). */
function withoutLostInbox(b: ShopBackup): string {
  const keys = (localStorage.getItem("peercraft.inboxKeys") ?? "") + (b.local?.["peercraft.inboxKeys"] ?? "");
  try {
    const more = JSON.parse(b.store.more || "{}");
    if (typeof more.inbox !== "string" || keys.includes(JSON.stringify(more.inbox))) return b.store.more ?? "";
    delete more.inbox;
    return Object.keys(more).length ? JSON.stringify(more) : "";
  } catch { return b.store.more ?? ""; }
}
/** Puts a backup into this app: makes the shop if there is none, adds listings not there yet (by title).
 *  `ids`: the listings' ids in the backup and the ones they have now. */
export async function restoreBackup(api: Api, b: ShopBackup, progress: (done: number, all: number) => void = () => {}): Promise<{ added: number; failed: number; storeId: string; created: boolean; ids: [string, string][] }> {
  let store = await myShop(api);
  const created = !store;
  if (!store) store = await api.createStore({ ...b.store, sets: [], more: withoutLostInbox(b) });
  const secs = store.value.sections ?? [];
  const have = new Map((await api.productsForStore(store.hash)).map(p => [p.value.title, p.key]));
  const ids: [string, string][] = [];
  let added = 0, failed = 0;
  const giveFiles = async (id: string, files: SavedFile[]) => {
    if (!files.length) return;
    const h = decodeHashFromBase64(id), there = new Set((await api.fileList(h)).map(f => f.file_name));
    for (const f of files) if (!there.has(f.name)) await api.addFile(h, { file_name: f.name, mime: f.mime, data: toBytes(f.data) });
  };
  const putBack = async (p: ShopBackup["products"][number]): Promise<boolean> => {
    const { id, photos = [], clips = [], files = [], video, ...rest } = p;
    const there = have.get(p.title);
    if (there) {
      if (id && id !== there) ids.push([id, there]);
      // The app was closed halfway: the listing is there, some of its files may not be.
      return giveFiles(there, files).then(() => true, () => false);
    }
    try {
      const media = { ...(await placePhotos(api, [rest.cover_image, ...(rest.images ?? []), ...photos].filter(Boolean))), videos: await placeVideos(api, video ? [video, ...clips] : clips) };
      const made = await api.createProduct({ ...rest, ...media, section: secs.includes(rest.section ?? "") ? rest.section : "", store_hash: store.hash } as Product);
      have.set(p.title, made.key); added++;
      if (id) ids.push([id, made.key]);
      await giveFiles(made.key, files);
      return true;
    } catch { return false; }
  };
  const all = b.products ?? [];
  let missed: typeof all = [];
  for (const [i, p] of all.entries()) { progress(i, all.length); if (!(await putBack(p))) missed.push(p); }
  // A short break in the connection: what did not go in is tried again. The list is read again first,
  // as a listing may be there although its answer got lost.
  for (let round = 1; missed.length && round <= 2; round++) {
    await new Promise(r => setTimeout(r, 3000 * round));
    for (const x of await api.productsForStore(store.hash).catch(() => [])) have.set(x.value.title, x.key);
    const again = missed; missed = [];
    for (const p of again) { ids.splice(0, ids.length, ...ids.filter(([o]) => o !== p.id)); if (!(await putBack(p))) missed.push(p); }
  }
  failed += missed.length;
  await restoreSets(api, b, ids).catch(e => { failed++; console.error("[peercraft] sets", e); });
  return { added, failed, storeId: b64(store.hash), created, ids };
}

export const isBackup = (b: any): b is ShopBackup => b?.kind === "peercraft-shop-backup" && !!b.store;
