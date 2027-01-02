// Moving a shop to a new computer (see web/src/shopmove.js).
// Each shop gets a random secret, kept on this computer and in every full backup; the site
// only stores its SHA-256. After a restore on a new computer, the backup's secret asks the
// site to put the new shop in place of the old one (the PeerCraft owner approves it).
import { SITE as SITE_URL } from "./site";
import { b64, sameHash, type Api } from "./api";
import type { ActionHash } from "@holochain/client";

const SITE = SITE_URL;
// FOR: the shop whose secret the site has accepted ("...For2": proven on the network; apps before
// that registered without a proof, so they register once more).
const KEY = "peercraft.moveSecret", FOR = "peercraft.moveSecretFor2";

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
/** Proves this shop's secret to the site: the hash goes on the network as a "shop-key" note
 *  about the shop (signed with the shop's own key; the site trusts only the shop author's note,
 *  see provenKey in web/src/shoplook.js), then the site is told. The site may need a few
 *  minutes to see the note, so this asks again a few times. */
const registering = new Map<string, Promise<boolean>>();
/** True once the site has accepted this shop's key. `wait`: time between two tries (ms). */
export function registerShop(api: Api, store: ActionHash, tries = 4, wait = 4 * 60_000): Promise<boolean> {
  const storeId = b64(store);
  if (localStorage.getItem(FOR) === storeId) return Promise.resolve(true);
  // One at a time for a shop, so the note is never written twice.
  let p = registering.get(storeId);
  if (!p) { p = registerOnce(api, store, tries, wait).finally(() => registering.delete(storeId)); registering.set(storeId, p); }
  return p;
}
async function registerOnce(api: Api, store: ActionHash, tries: number, wait: number): Promise<boolean> {
  const storeId = b64(store);
  try {
    const hash = await sha(moveSecret());
    const notes = await api.notesAbout(store, "shop-key");
    // The newest of our own notes counts (an earlier sign-in may have left another key after ours).
    const last = notes.filter(n => sameHash(n.author, api.me())).sort((a, b) => b.created_at - a.created_at)[0];
    if (last?.body.trim() !== hash) await api.addNote(store, "shop-key", hash);
    const r = await fetch(`${SITE}/api/shop/key`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, hash }) });
    if (r.ok && (await r.json()).ok) { localStorage.setItem(FOR, storeId); return true; }
    if (!r.ok && r.status !== 409) return false;
  } catch {}
  if (tries > 1) setTimeout(() => registerShop(api, store, tries - 1, wait), wait);
  return false;
}
/** The site refused our secret: prove it again now. True once it is accepted. */
export async function proveAgain(api: Api, store: ActionHash): Promise<boolean> {
  localStorage.removeItem(FOR);
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise(r => setTimeout(r, 4000));
    if (await registerShop(api, store, 1)) return true;
  }
  return false;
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
 *  and old links follow it at once (shopCarry in web/src/shopmove.js). "wait" = ask again later,
 *  "open" = the old shop is still open. */
export async function carryShop(oldId: string, newId: string, secret: string, products: [string, string][]): Promise<"ok" | "wait" | "open" | "no"> {
  try {
    for (let i = 0; i === 0 || i < products.length; i += 100) {
      const r = await fetch(`${SITE}/api/shop/carry`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ old: oldId, new: newId, secret, products: Object.fromEntries(products.slice(i, i + 100)) }) });
      if (r.status === 409 && (await r.json().catch(() => null))?.error === "still open") return "open";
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
