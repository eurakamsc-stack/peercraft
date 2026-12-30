// Safety in the app (works with the website's check, web/src/guard.js).
//
// 1. Listings and shops that peer-craft.com hides (waiting for the PeerCraft owner, or hidden by
//    them) are hidden here too, and cannot be ordered. The list comes from the site over a secure
//    connection (short hashes of the ids, no reasons) and is kept on this computer, so it also works offline
//    with the last copy. A seller still sees their own shop and listings.
// 2. Before a listing or shop is published, its text goes through the same banned-words list as
//    the website. Suspected child abuse cannot be published at all; other topics ask the seller
//    to confirm, because the word list can be wrong (a handmade knife is fine) and the website
//    then waits for a person anyway.
// No new network: nothing here changes the hApp (no zome change).
import { SITE as SITE_URL } from "./site";
import { wordCheck } from "@guardwords";

const SITE = SITE_URL;
const KEY = "peercraft.hidden2";
const EVERY = 30 * 60_000;
type Hidden = { at: number; items: string[]; shops: string[] };

let hidden: { items: Set<string>; shops: Set<string>; at: number } = { items: new Set(), shops: new Set(), at: 0 };
function use(h: Hidden) {
  hidden = { items: new Set(h.items), shops: new Set(h.shops), at: h.at };
}
try {
  const v = JSON.parse(localStorage.getItem(KEY) || "null");
  if (v && Array.isArray(v.items) && Array.isArray(v.shops)) use(v);
  else {
    // The copy kept by 0.9.6 and earlier (full ids): use it until the site answers.
    const o = JSON.parse(localStorage.getItem("peercraft.hidden") || "null");
    const full = (xs: unknown) => Array.isArray(xs) ? xs.filter((x): x is string => typeof x === "string" && /^uhCkk[A-Za-z0-9_-]{48}$/.test(x)).map(x => hidHash(x)) : [];
    if (o) use({ at: Number(o.at) || 0, items: full(o.items), shops: full(o.shops) });
  }
} catch {}

const H = /^[0-9a-z]{1,12}$/;
const ID = /^uhCkk[A-Za-z0-9_-]{48}$/;
/** cyrb53, the same as hidHash in web/src/guard.js. */
export function hidHash(str: string, seed = 0x5043): string {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const memo = new Map<string, string>();
const hh = (id: string) => { let v = memo.get(id); if (!v) { if (memo.size > 50_000) memo.clear(); v = hidHash(id); memo.set(id, v); } return v; };
/** Fetches the site's list (at start, then every 30 minutes). */
export async function loadHidden() {
  try {
    const r = await fetch(`${SITE}/api/guard/hidden`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    if (!j || !Array.isArray(j.items) || !Array.isArray(j.shops)) return;
    // v2 sends short hashes of the ids; the first format (no v) sent the full ids. Both are kept
    // as short hashes, so this app works with the site before and after it changes format.
    const v2 = j.v === 2;
    const keep = (xs: unknown[]) => xs.flatMap(x => typeof x !== "string" ? [] : v2 ? (H.test(x) ? [x] : []) : ID.test(x) ? [hidHash(x)] : []);
    const h: Hidden = { at: Number(j.at) || Date.now(), items: keep(j.items), shops: keep(j.shops) };
    use(h);
    try { localStorage.setItem(KEY, JSON.stringify(h)); } catch {}
  } catch {}
}
let timer: ReturnType<typeof setInterval> | undefined;
export function watchHidden() {
  loadHidden();
  if (!timer) timer = setInterval(loadHidden, EVERY);
}
export const isHiddenShop = (storeId: string) => !!storeId && hidden.shops.has(hh(storeId));
export const isHiddenItem = (productId: string, storeId = "") => hidden.items.has(hh(productId)) || isHiddenShop(storeId);

/** true when the text has an explicit child-abuse word (not only a young word near a suggestive one). */
export function childStrict(text: string): boolean {
  try { return wordCheck(text).some(h => h.topic === "child" && h.hits.some(x => x !== "young + sexual")); } catch { return false; }
}
/** Topics the text touches (words only, same list as the website). */
export function textTopics(text: string): string[] {
  try { return wordCheck(text).map(h => h.topic); } catch { return []; }
}
/** All the text of a listing or shop that buyers can read. */
export function publicText(v: Record<string, unknown>): string {
  const out: string[] = [];
  const walk = (x: unknown, key = "") => {
    if (typeof x === "string") { if (!/^data:/.test(x) && !/(^|_)(hash|key|wallet|price|currency|id)$/.test(key) && x.length < 20_000) out.push(x); }
    else if (Array.isArray(x)) x.forEach(y => walk(y, key));
    else if (x && typeof x === "object" && !(x instanceof Uint8Array)) for (const [k, y] of Object.entries(x)) if (!/^(cover_image|images|logo|banner|videos|more_photos|store_hash)$/.test(k)) walk(y, k);
  };
  walk(v);
  return out.join("\n");
}
