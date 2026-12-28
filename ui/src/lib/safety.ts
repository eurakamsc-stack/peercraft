// Safety in the app (works with the website's check, web/src/guard.js).
//
// 1. Listings and shops that peer-craft.com hides (waiting for the PeerCraft owner, or hidden by
//    them) are hidden here too, and cannot be ordered. The list comes from the site over a secure
//    connection (ids only, no reasons) and is kept on this computer, so it also works offline
//    with the last copy. A seller still sees their own shop and listings.
// 2. Before a listing or shop is published, its text goes through the same banned-words list as
//    the website. Suspected child abuse cannot be published at all; other topics ask the seller
//    to confirm, because the word list can be wrong (a handmade knife is fine) and the website
//    then waits for a person anyway.
// No new network: nothing here changes the hApp (no zome change).
import { wordCheck } from "@guardwords";

const SITE = "https://peer-craft.com";
const KEY = "peercraft.hidden";
const EVERY = 30 * 60_000;
type Hidden = { at: number; items: string[]; shops: string[] };

let hidden: { items: Set<string>; shops: Set<string>; at: number } = { items: new Set(), shops: new Set(), at: 0 };
function use(h: Hidden) {
  hidden = { items: new Set(h.items), shops: new Set(h.shops), at: h.at };
}
try {
  const v = JSON.parse(localStorage.getItem(KEY) || "null");
  if (v && Array.isArray(v.items) && Array.isArray(v.shops)) use(v);
} catch {}

const ID = /^uhCkk[A-Za-z0-9_-]{48}$/;
/** Fetches the site's list (at start, then every 30 minutes). */
export async function loadHidden() {
  try {
    const r = await fetch(`${SITE}/api/guard/hidden`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    if (!j || !Array.isArray(j.items) || !Array.isArray(j.shops)) return;
    const h: Hidden = { at: Number(j.at) || Date.now(), items: j.items.filter((x: unknown) => typeof x === "string" && ID.test(x)), shops: j.shops.filter((x: unknown) => typeof x === "string" && ID.test(x)) };
    use(h);
    try { localStorage.setItem(KEY, JSON.stringify(h)); } catch {}
  } catch {}
}
let timer: ReturnType<typeof setInterval> | undefined;
export function watchHidden() {
  loadHidden();
  if (!timer) timer = setInterval(loadHidden, EVERY);
}
export const isHiddenShop = (storeId: string) => hidden.shops.has(storeId);
export const isHiddenItem = (productId: string, storeId = "") => hidden.items.has(productId) || (!!storeId && hidden.shops.has(storeId));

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
