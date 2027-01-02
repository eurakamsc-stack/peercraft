// Automatic shop backup with a recovery key (server side: web/src/vault.js).
//
// The seller gets a recovery key once (32 letters and digits) and writes it down. From then on
// this app, by itself, locks a FULL backup of the shop with that key (AES-GCM; listings, past
// sales with buyers' addresses, messages, settings and the shop's move secret) and keeps the
// locked copy on peer-craft.com, renewed whenever something changed. The key itself never leaves
// this computer: the site gets the copy's id and a write code, both made from the key one way, so
// PeerCraft can't open the copy. If the computer is lost, the seller types the key in the new app
// and the shop comes back (then the move to the new computer is asked, as with a backup file).
//
// To stay small, a copy may leave out the photos and videos: the old listings are still on the
// network, so they are read from there when the shop comes back (fillFromNetwork).
import { fromB64 as unb64, toB64 as b64 } from "./bytes";
import { SITE as SITE_URL } from "./site";
import { decodeHashFromBase64 } from "@holochain/client";
import { b64 as idOf, item, type Api, type Product } from "./api";
import { makeBackup, myShop, renameIds, restoreBackup, restoreExtras, restoreSettings, trustOf, type ShopBackup } from "./backup";
import { moveSecret, registerShop, requestMove } from "./movekey";
import { followOldShop } from "./carry";
import { cameBack, cameBackDone, device, giveFilesBack, packKeys } from "./samekey";

const SITE = SITE_URL;
const KEY = "peercraft.vaultKey", AT = "peercraft.vaultAt", MARK = "peercraft.vaultMark", ERR = "peercraft.vaultErr", LEFT = "peercraft.vaultLeft", CHECKED = "peercraft.vaultChecked";
// Which photos the last copy holds: "" all, "first" only each listing's first photos, "none" no photos.
const MEDIA = "peercraft.vaultMedia";
/** Most a copy may be on the site (characters of base64), as in vault.js. */
const MAX = 40_000_000;
/** Least time between two copies, and how often the app looks for changes. */
const GAP = 6 * 3600e3, LOOK = 30 * 60e3;

// Crockford base32 without the letters people mix up (I, L, O, U).
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const toB32 = (b: Uint8Array) => { let bits = 0, v = 0, out = ""; for (const x of b) { v = (v << 8) | x; bits += 8; while (bits >= 5) { out += ABC[(v >>> (bits - 5)) & 31]; bits -= 5; } } if (bits) out += ABC[(v << (5 - bits)) & 31]; return out; };
const fromB32 = (s: string) => { const out: number[] = []; let bits = 0, v = 0; for (const c of s) { v = (v << 5) | ABC.indexOf(c); bits += 5; if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; } } return new Uint8Array(out); };
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const shaB = async (b: Uint8Array) => new Uint8Array(await crypto.subtle.digest("SHA-256", b as Uint8Array<ArrayBuffer>));

/** A new key: 19 random bytes and one check byte = 32 characters, shown in groups of four. */
export async function newKey(): Promise<string> {
  const r = crypto.getRandomValues(new Uint8Array(19));
  const k = new Uint8Array(20); k.set(r); k[19] = (await shaB(r))[0];
  return group(toB32(k));
}
const group = (s: string) => s.match(/.{1,4}/g)!.join("-");
/** The key as typed (spaces, dashes, small letters, O for 0 and I/L for 1 are fine), or null when it's not right. */
export async function readKey(text: string): Promise<string | null> {
  const s = text.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 32 || [...s].some(c => !ABC.includes(c))) return null;
  const b = fromB32(s);
  if (b.length !== 20 || (await shaB(b.subarray(0, 19)))[0] !== b[19]) return null;
  return group(s);
}

export async function parts(key: string) {
  const raw = fromB32(key.replace(/-/g, ""));
  const base = await crypto.subtle.importKey("raw", raw as Uint8Array<ArrayBuffer>, "HKDF", false, ["deriveBits", "deriveKey"]);
  const p = (info: string) => ({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("peercraft-vault-1"), info: new TextEncoder().encode(info) });
  const [id, token] = await Promise.all(["copy id", "write code"].map(async i => hex(await crypto.subtle.deriveBits(p(i), base, 256))));
  const lockKey = await crypto.subtle.deriveKey(p("lock"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { id, token, lockKey };
}

async function squeeze(text: string, how: "gzip"): Promise<Uint8Array>;
async function squeeze(data: Uint8Array, how: "gunzip"): Promise<string>;
async function squeeze(x: string | Uint8Array, how: "gzip" | "gunzip"): Promise<Uint8Array | string> {
  const input = typeof x === "string" ? new TextEncoder().encode(x) : x;
  const stream = new Blob([input as Uint8Array<ArrayBuffer>]).stream().pipeThrough(how === "gzip" ? new CompressionStream("gzip") : new DecompressionStream("gzip"));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  return how === "gzip" ? buf : new TextDecoder().decode(buf);
}

async function lockCopy(b: ShopBackup, lockKey: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, lockKey, (await squeeze(JSON.stringify(b), "gzip")) as Uint8Array<ArrayBuffer>));
  const out = new Uint8Array(4 + 12 + data.length);
  out.set(new TextEncoder().encode("PCV1")); out.set(iv, 4); out.set(data, 16);
  return b64(out);
}
async function openCopy(text: string, lockKey: CryptoKey): Promise<ShopBackup | null> {
  try {
    const all = unb64(text);
    if (new TextDecoder().decode(all.subarray(0, 4)) !== "PCV1") return null;
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(4, 16) }, lockKey, all.subarray(16)));
    return JSON.parse(await squeeze(plain, "gunzip"));
  } catch { return null; }
}

/** A copy that would be too big first loses the extra photos (6 to 20) and the videos... */
function withoutExtras(b: ShopBackup): ShopBackup {
  return { ...b, products: b.products.map(({ photos, clips, video, ...p }) => { void photos; void clips; void video; return { ...p, net: true } as ShopBackup["products"][number]; }) };
}
/** ...then every photo. What is left out comes back from the network (fillFromNetwork), as long as
 *  the old listings can still be read there. */
function withoutMedia(b: ShopBackup): ShopBackup {
  return { ...b, products: b.products.map(({ photos, clips, video, ...p }) => { void photos; void clips; void video; return { ...p, cover_image: "", images: [], net: true } as ShopBackup["products"][number]; }) };
}
function withoutFiles(b: ShopBackup): ShopBackup {
  const left = b.products.flatMap(p => (p.files ?? []).map(f => f.name));
  return { ...b, products: b.products.map(({ files, ...p }) => { void files; return p; }), left_out: [...(b.left_out ?? []), ...left] };
}

export const vaultKey = () => localStorage.getItem(KEY);
export const vaultAt = () => Number(localStorage.getItem(AT) || 0);
export const vaultError = () => localStorage.getItem(ERR) || "";
/** Names of digital files too big for the copy (the seller keeps them somewhere else). */
/** "first": the copy holds only the first photos of each listing; "none": no photos at all. */
export const vaultMedia = (): "" | "first" | "none" => { const m = localStorage.getItem(MEDIA); return m === "first" || m === "none" ? m : ""; };
export const vaultLeftOut = (): string[] => { try { return JSON.parse(localStorage.getItem(LEFT) || "[]"); } catch { return []; } };

export type SaveResult = "ok" | "same" | "noshop" | "wait" | "error";
let busy = false;
// After a copy could not be sent: tried again after 2, 4, 8... minutes, at most every hour.
let fails = 0, again: ReturnType<typeof setTimeout> | undefined;
function retryLater(api: Api) {
  clearTimeout(again);
  again = setTimeout(() => { if (vaultKey()) saveVault(api); }, Math.min(60, 2 ** Math.min(++fails, 6)) * 60_000);
}
/** Makes a new locked copy and sends it, unless nothing changed (`force`: send even then). */
export async function saveVault(api: Api, force = false): Promise<SaveResult> {
  const key = vaultKey();
  if (!key || busy) return "wait";
  // A shop that is still being put back after a big update is only half there: no copy of that.
  if (localStorage.getItem("peercraft.carryBusy")) return "wait";
  busy = true;
  try {
    const store = await myShop(api);
    if (!store) return "noshop";
    let b = await makeBackup(api, false, true, true, true);
    if (!b) return "noshop";
    const keys = await packKeys();
    if (keys) b.keys = keys;
    const mark = hex(await shaB(new TextEncoder().encode(JSON.stringify({ ...b, saved: 0 }))));
    localStorage.setItem(CHECKED, String(Date.now()));
    if (!force && mark === localStorage.getItem(MARK)) return "same";
    const { id, token, lockKey } = await parts(key);
    let text = await lockCopy(b, lockKey);
    let media: "" | "first" | "none" = "";
    if (text.length > MAX) { b = withoutExtras(b); text = await lockCopy(b, lockKey); media = "first"; }
    if (text.length > MAX) { b = withoutMedia(b); text = await lockCopy(b, lockKey); media = "none"; }
    if (text.length > MAX) { b = withoutFiles(b); text = await lockCopy(b, lockKey); }
    if (text.length > MAX) throw new Error("too big");
    // The site checks the shop's secret against the one the shop put on the network.
    await registerShop(api, store.hash, 1);
    const post = (path: string, body: unknown) => fetch(`${SITE}/api/vault/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const PART = 1_500_000, n = Math.ceil(text.length / PART);
    const r = await post("begin", { id, token, store: idOf(store.hash), secret: moveSecret(), size: text.length, parts: n, dev: device() });
    if (r.status === 429) return "wait";
    // Another computer has this shop now: this one must not go on (main.ts shows why).
    if (r.status === 423) { location.reload(); return "wait"; }
    if (!r.ok) throw new Error("begin " + r.status);
    const { gen } = await r.json();
    for (let i = 0; i < n; i++) {
      let ok = false;
      for (let t = 0; t < 3 && !ok; t++) {
        const p = await fetch(`${SITE}/api/vault/part?id=${id}&gen=${gen}&n=${i}`, { method: "PUT", headers: { "x-vault-token": token, "content-type": "text/plain" }, body: text.slice(i * PART, (i + 1) * PART) }).catch(() => null);
        ok = !!p?.ok;
      }
      if (!ok) throw new Error("part " + i);
    }
    const d = await post("done", { id, token, gen });
    if (!d.ok) throw new Error("done " + d.status);
    localStorage.setItem(AT, String(Date.now()));
    localStorage.setItem(MARK, mark);
    localStorage.setItem(LEFT, JSON.stringify(b.left_out ?? []));
    if (media) localStorage.setItem(MEDIA, media); else localStorage.removeItem(MEDIA);
    localStorage.removeItem(ERR);
    fails = 0; clearTimeout(again);
    return "ok";
  } catch (e: any) {
    localStorage.setItem(ERR, String(e?.message ?? e).slice(0, 200));
    retryLater(api);
    return "error";
  } finally { busy = false; }
}

/** Turns automatic copies on with a key the seller has written down, and sends the first copy. */
export async function startVault(api: Api, key: string): Promise<SaveResult> {
  localStorage.setItem(KEY, key);
  localStorage.removeItem(MARK);
  return saveVault(api, true);
}
/** Turns them off and deletes the copy on the site. */
export async function stopVault(): Promise<boolean> {
  const key = vaultKey();
  if (!key) return true;
  const { id, token } = await parts(key);
  const r = await fetch(`${SITE}/api/vault/remove`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, token }) }).catch(() => null);
  if (!r?.ok) return false;
  for (const k of [KEY, AT, MARK, ERR, LEFT, CHECKED, MEDIA]) localStorage.removeItem(k);
  clearTimeout(again); fails = 0;
  return true;
}

/** Reads the copy that belongs to a key. "none": there is no copy for it; "bad": it can't be opened. */
export async function fetchVault(key: string): Promise<ShopBackup | "none" | "bad" | "offline"> {
  try {
    const { id, lockKey } = await parts(key);
    const m = await fetch(`${SITE}/api/vault/${id}`, { cache: "no-store" });
    if (m.status === 404) return "none";
    if (!m.ok) return "offline";
    const meta: { parts: number } = await m.json();
    let text = "";
    for (let i = 0; i < meta.parts; i++) {
      const p = await fetch(`${SITE}/api/vault/${id}/${i}`, { cache: "no-store" });
      if (!p.ok) return "offline";
      text += await p.text();
    }
    return (await openCopy(text, lockKey)) ?? "bad";
  } catch { return "offline"; }
}

/** A copy without photos: read them (and the videos) from the old listings on the network. */
export async function fillFromNetwork(api: Api, b: ShopBackup) {
  for (const p of b.products as (ShopBackup["products"][number] & { net?: boolean })[]) {
    if (!p.net || !p.id) continue;
    try {
      const rec = await api.latestProduct(decodeHashFromBase64(p.id));
      if (!rec) { delete p.net; continue; }
      const old = item<Product>(rec).value;
      const media = async (list: Uint8Array[] = []) => (await Promise.all(list.map(h => api.media(h).catch(() => null)))).filter((x): x is string => !!x);
      p.cover_image = old.cover_image; p.images = old.images ?? [];
      p.photos = await media(old.more_photos); p.clips = await media(old.videos);
    } catch {}
    delete p.net;
  }
}

let timer: ReturnType<typeof setInterval> | undefined;
/** Call once when the app starts: keeps the copy fresh while the app is open. */
export function keepVault(api: Api) {
  const tick = () => {
    const last = Math.max(vaultAt(), Number(localStorage.getItem(CHECKED) || 0));
    if (vaultKey() && Date.now() - last >= GAP) saveVault(api);
  };
  setTimeout(tick, 90_000);
  clearInterval(timer);
  timer = setInterval(tick, LOOK);
}
export const vaultOn = () => !!vaultKey();

export type Restored = { added: number; failed: number; past: number; moveAsked: boolean; shop: string };
/** Brings a shop back with its recovery key: finds and opens the copy, puts the shop back here,
 *  keeps copies going with the same key, and asks the site to put the new shop in place of the old. */
export async function restoreWithKey(api: Api, typed: string, progress: (done: number, all: number) => void = () => {}, copy?: ShopBackup): Promise<Restored | "key" | "none" | "bad" | "offline"> {
  const key = await readKey(typed);
  if (!key) return "key";
  const b = copy ?? (await fetchVault(key));
  if (typeof b === "string") return b;
  await fillFromNetwork(api, b);
  const trust = await trustOf(api, b, true);
  const r = await restoreBackup(api, b, progress);
  const past = restoreExtras(b, r.created, trust);
  renameIds(r.ids);
  localStorage.setItem(KEY, key);
  localStorage.removeItem(MARK);
  let moveAsked = false;
  if (r.created && b.store_id && b.move_secret && b.store_id !== r.storeId) {
    followOldShop(b.store_id, r.storeId, b.move_secret, r.ids);
    moveAsked = await requestMove(b.store_id, r.storeId, b.move_secret);
  }
  myShop(api).then(s => { if (s) registerShop(api, s.hash); }).catch(() => {});
  return { added: r.added, failed: r.failed, past, moveAsked, shop: b.store.name };
}

/** Call at the start, before anything else is put back: the same shop came back with its key
 *  (lib/samekey.ts). Settings, past sales and the files of digital listings follow from the copy.
 *  Gives the shop's name when something was done (the window then opens again with the settings). */
export async function finishComeBack(api: Api): Promise<{ shop: string; n: number } | null> {
  const key = await cameBack(parts);
  if (!key) return null;
  const b = await fetchVault(key);
  if (typeof b === "string") return null; // not reachable now: at the next start
  localStorage.setItem(KEY, key);
  localStorage.removeItem(MARK);
  if (typeof b.move_secret === "string" && /^[0-9a-f]{64}$/.test(b.move_secret)) localStorage.setItem("peercraft.moveSecret", b.move_secret);
  restoreExtras(b, false, "locked");
  restoreSettings(b, true, "locked");
  await giveFilesBack(api, b);
  await cameBackDone();
  return { shop: b.store.name, n: b.products.length };
}
