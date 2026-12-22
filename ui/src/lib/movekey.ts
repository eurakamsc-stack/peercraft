// Moving a shop to a new computer (see web/src/shopmove.js).
// Each shop gets a random secret, kept on this computer and in every full backup; the site
// only stores its SHA-256. After a restore on a new computer, the backup's secret asks the
// site to put the new shop in place of the old one (the PeerCraft owner approves it).
const SITE = "https://peer-craft.com";
const KEY = "peercraft.moveSecret", FOR = "peercraft.moveSecretFor";

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export function moveSecret(): string {
  let s = localStorage.getItem(KEY);
  if (!s) {
    s = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(KEY, s);
  }
  return s;
}
/** Tells the site this shop's secret hash once (first come, first served). */
export async function registerShop(storeId: string) {
  if (localStorage.getItem(FOR) === storeId) return;
  try {
    const r = await fetch(`${SITE}/api/shop/key`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, hash: await sha(moveSecret()) }) });
    if (r.ok) localStorage.setItem(FOR, storeId);
  } catch {}
}
/** After restoring on a new computer: ask the site to replace the old shop with this one. */
export async function requestMove(oldId: string, newId: string, secret: string): Promise<boolean> {
  try {
    const r = await fetch(`${SITE}/api/shop/move`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ old: oldId, new: newId, secret }) });
    return r.ok;
  } catch { return false; }
}
/** After a big update put the shop back with new ids: plan, look, card payments, listing details
 *  and old links follow it at once (shopCarry in web/src/shopmove.js). "wait" = ask again later. */
export async function carryShop(oldId: string, newId: string, secret: string, products: [string, string][]): Promise<"ok" | "wait" | "no"> {
  try {
    for (let i = 0; i === 0 || i < products.length; i += 100) {
      const r = await fetch(`${SITE}/api/shop/carry`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ old: oldId, new: newId, secret, products: Object.fromEntries(products.slice(i, i + 100)) }) });
      if (r.status === 403 || r.status === 409) return "no";
      if (!r.ok) return "wait";
    }
    return "ok";
  } catch { return "wait"; }
}
/** Shops that moved to a new computer (hidden in lists): { old id: new id }. */
let moved: Record<string, string> = {};
export async function loadMoved() {
  try { moved = (await (await fetch(`${SITE}/api/shop/moved`, { cache: "no-store" })).json()).moved || {}; } catch {}
}
export const isMoved = (storeId: string) => !!moved[storeId];
