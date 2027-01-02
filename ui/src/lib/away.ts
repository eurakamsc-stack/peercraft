// "My shop is gone from this computer" (see web/src/away.js).
// - Removing PeerCraft on Windows or Linux (.deb) sends a farewell file, and the website hides the
//   shop at once. The file holds a second random secret (the farewell token), registered here once;
//   it can only hide the shop (desktop/pc-farewell.ts, desktop/farewell-patch.mjs).
// - "Close my shop" (Settings) does the same by hand: for macOS, which has no uninstall step, and
//   for a computer that is offline while PeerCraft is removed.
// - When the app opens again, a shop hidden by the uninstaller comes back by itself; a shop closed
//   with the button waits for "Open my shop again".
// Hidden, never deleted: orders, listings and reviews stay on the network, and buyers keep their
// order pages and downloads.
import { SITE as SITE_URL } from "./site";
import { writable } from "svelte/store";
import { b64, type Api } from "./api";
import { moveSecret, proveAgain } from "./movekey";
import { myShop } from "./backup";
import type { ActionHash } from "@holochain/client";

const SITE = SITE_URL;
const TOKEN = "peercraft.farewellToken", FOR = "peercraft.farewellFor";
type Bridge = { save: (v: { store: string; token: string }) => Promise<boolean> };
const bridge = () => (window as any).__PEERCRAFT_FAREWELL__ as Bridge | undefined;

/** "open", "closed" (the seller pressed Close my shop), "paused" (by PeerCraft, by hand), or "" while unknown. */
export const shopOnSite = writable<"" | "open" | "closed" | "paused">("");

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function token(): string {
  let s = localStorage.getItem(TOKEN);
  if (!s || !/^[0-9a-f]{64}$/.test(s)) {
    s = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(TOKEN, s);
  }
  return s;
}
const post = (path: string, body: unknown) =>
  fetch(`${SITE}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** On start: bring back a shop the uninstaller hid, and keep the farewell file ready.
 *  The site accepts the shop's secret only once its key is proven (registerShop in movekey.ts),
 *  so a new shop is asked again a few times. */
export async function startAway(api: Api, tries = 4) {
  const shop = await myShop(api).catch(() => null);
  if (!shop) return;
  const store = b64(shop.hash as ActionHash);
  const secret = moveSecret();
  let again = false;
  try {
    const r = await post("/api/shop/away/state", { store, secret });
    if (r.ok) {
      const away = (await r.json()).away as { why: string } | null;
      if (away && away.why === "uninstall") { await post("/api/shop/back", { store, secret }); shopOnSite.set("open"); }
      else shopOnSite.set(away ? (away.why === "paused" ? "paused" : "closed") : "open");
    } else if (r.status === 403) { again = true; proveAgain(api, shop.hash as ActionHash).catch(() => {}); }
  } catch { again = true; }
  const b = bridge();
  if (b && localStorage.getItem(FOR) !== store) {
    try {
      const tok = token();
      const r = await post("/api/shop/away/key", { store, secret, hash: await sha(tok) });
      if (r.ok && (await b.save({ store, token: tok }))) localStorage.setItem(FOR, store);
      else again = true;
    } catch { again = true; }
  } else if (b) {
    // Written again each start: an uninstall step deletes it, a reinstall must have it back.
    b.save({ store, token: token() }).catch(() => {});
  }
  if (again && tries > 1) setTimeout(() => startAway(api, tries - 1), 5 * 60_000);
}

/** Settings > Close my shop. true when the site took it. */
export async function closeShop(api: Api): Promise<boolean> {
  const shop = await myShop(api).catch(() => null);
  if (!shop) return false;
  try {
    const ask = () => post("/api/shop/away", { store: b64(shop.hash as ActionHash), secret: moveSecret() });
    let r = await ask();
    if (r.status === 403 && (await proveAgain(api, shop.hash as ActionHash))) r = await ask();
    if (r.ok) shopOnSite.set("closed");
    return r.ok;
  } catch { return false; }
}
export async function reopenShop(api: Api): Promise<boolean> {
  const shop = await myShop(api).catch(() => null);
  if (!shop) return false;
  try {
    const ask = () => post("/api/shop/back", { store: b64(shop.hash as ActionHash), secret: moveSecret() });
    let r = await ask();
    if (r.status === 403 && (await proveAgain(api, shop.hash as ActionHash))) r = await ask();
    if (r.ok) shopOnSite.set("open");
    return r.ok;
  } catch { return false; }
}
