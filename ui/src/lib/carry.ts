import { writable } from "svelte/store";
// Carry the shop over to a new big version by itself (the browser version: webcarry.ts).
// The app keeps a fresh copy of the seller's shop in a file outside the versioned data
// (see desktop/pc-carry.ts). When a new big version starts with no shop yet, it puts the
// shop, all listings and this computer's settings back from that copy, then tells the site,
// so the shop's plan, look, card payments and old links follow (carryShop in movekey.ts).
import { b64, type Api } from "./api";
import { isBackup, makeCarry, myShop, renameIds, restoreBackup, restoreSettings, type ShopBackup } from "./backup";
import { carryShop, requestMove } from "./movekey";
import { addOldShop } from "./webinbox";
import { webMe } from "../contexts";
import { flushSettings, IS_WEB } from "./webseller";
import { webHistoryBack, webHistoryBridge, webShopBack } from "./webcarry";
import { finishComeBack } from "./vault";
import { CARRY_IDS, carryReviews, saveHistory } from "./history";

type Bridge = { get: () => Promise<string | null>; save: (text: string) => Promise<boolean> };
const bridge = () => (window as any).__PEERCRAFT_CARRY__ as Bridge | undefined;

// Set while a shop is being put back (number of tries, one each time the window opens), so that closing the app halfway
// neither loses the rest of the listings nor overwrites the copy with half a shop.
const BUSY = "peercraft.carryBusy", TRIES = 3;
// The greeting, shown after the window has opened again with the seller's settings.
const DONE = "peercraft.carryDone";
// What the site still has to hear about: sent again until it answers.
const TELL = "peercraft.carryTell";
type Tell = { old: string; new: string; secret: string; products: [string, string][]; /** When a backup was restored here. */ since?: number };
/** After a full backup made a new shop here: listing links, card payments and order e-mails follow by
 *  themselves as soon as the seller closes the old shop (shopCarry in web/src/shopmove.js). */
export function followOldShop(oldId: string, newId: string, secret: string, products: [string, string][]) {
  localStorage.setItem(TELL, JSON.stringify({ old: oldId, new: newId, secret, products, since: Date.now() } satisfies Tell));
  addOldShop(oldId); // conversations with website buyers
}

let historyAt = 0;
let timer: ReturnType<typeof setInterval> | undefined, historyTimer: ReturnType<typeof setInterval> | undefined;
let saved = "", saving = false;

async function saveNow(api: Api) {
  const b = bridge();
  if (!b || saving || localStorage.getItem(BUSY)) return;
  saving = true;
  try {
    // Listings hold their first photos; the rest is loaded only when something changed.
    const light = await makeCarry(api, "none");
    if (!light) return;
    const mark = await digest(JSON.stringify({ ...light, saved: 0 }) + (await mediaMark(api)));
    if (mark === saved) return;
    // A very big shop can be too much for one file: then without videos, then with 5 photos each.
    for (const media of ["all", "photos", "none"] as const) {
      const copy = media === "none" ? light : await makeCarry(api, media);
      let ok = false;
      try { ok = !!copy && (await b.save(JSON.stringify(copy))); } catch {}
      if (ok) { saved = mark; return; }
    }
  } catch (e) { console.error("[peercraft] carry-over copy", e); }
  finally { saving = false; }
}
async function digest(s: string) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).join();
}
async function mediaMark(api: Api) {
  const s = await myShop(api);
  const list = s ? await api.productsForStore(s.hash) : [];
  const files = await Promise.all(list.filter(p => p.value.kind === "digital").map(p => api.fileList(p.hash)));
  return [...list.flatMap(p => [...(p.value.more_photos ?? []), ...(p.value.videos ?? [])]), ...files.flat().flatMap(f => f.hash ?? [])].map(b64).join();
}

async function tellSite() {
  let t: Tell | null = null;
  try { t = JSON.parse(localStorage.getItem(TELL) || "null"); } catch {}
  if (!t) return;
  const r = await carryShop(t.old, t.new, t.secret, t.products);
  if (t.since) { // the move request went out with the restore; keep asking until the old shop is closed
    if (r === "ok" || Date.now() - t.since > 60 * 864e5) localStorage.removeItem(TELL);
    return;
  }
  // Not done by itself (the site has no key for the old shop): the PeerCraft owner looks at it.
  if (r === "ok" || ((r === "no" || r === "open") && (await requestMove(t.old, t.new, t.secret)))) localStorage.removeItem(TELL);
}

async function putBack(api: Api, b: ShopBackup, progress: Progress) {
  const tries = Number(localStorage.getItem(BUSY)) || 0;
  localStorage.setItem(BUSY, String(tries + 1));
  // First, so that everything the new shop saves on the site is signed with the same secret.
  if (b.move_secret) localStorage.setItem("peercraft.moveSecret", b.move_secret);
  // A new version starts with standard settings (language, colours...): the seller's own win.
  restoreSettings(b, !tries, "own");
  const r = await restoreBackup(api, b, progress);
  // Which listing became which: carried reviews (history.ts) are put on the new ones.
  if (r.ids.length) {
    let had: [string, string][] = [];
    try { had = JSON.parse(localStorage.getItem(CARRY_IDS) || "[]"); } catch {}
    localStorage.setItem(CARRY_IDS, JSON.stringify([...had.filter(([o]) => !r.ids.some(([x]) => x === o)), ...r.ids]));
  }
  if (b.store_id && b.store_id !== r.storeId) {
    renameIds([[b.store_id, r.storeId], ...r.ids]);
    if (b.move_secret) localStorage.setItem(TELL, JSON.stringify({ old: b.store_id, new: r.storeId, secret: b.move_secret, products: r.ids } satisfies Tell));
  }
  if (!r.failed || tries + 1 >= TRIES) localStorage.removeItem(BUSY);
  return r;
}

type Progress = (done: number, all: number) => void;
/** Call once when the app starts. `restored` gets the number of listings put back; `progress` is
 *  called for each listing while they are being put back, and with (0, 0) when that is over. */
/** True once the start-up carry-over has finished (or there was nothing to carry): only then does
 *  "no shop" mean a new seller, so the first-run setup waits for it (views/Setup.svelte). */
export const carryDone = writable(false);
export async function startCarry(api: Api, restored: (n: number, shop: string, same?: boolean) => void, progress: Progress = () => {}) {
  const b = bridge();
  if (!b) { // the browser version: the shop server kept the shop on the earlier network
    if (IS_WEB && webMe.me) {
      webHistoryBridge();
      const done = localStorage.getItem(DONE);
      if (done) { localStorage.removeItem(DONE); try { const d = JSON.parse(done); restored(d.n, d.shop); } catch {} }
      const me = webMe.me, before = me.before ?? [];
      if (before.some(x => !x.shop)) {
        progress(0, 1);
        try {
          const r = await webShopBack(me, before, !!(await myShop(api)), c => putBack(api, c, progress), () => !!localStorage.getItem(BUSY));
          if (r) {
            localStorage.setItem(DONE, JSON.stringify({ n: r.added, shop: r.name }));
            await flushSettings();
            location.reload();
            return;
          }
        } catch (e) { console.error("[peercraft] carry-over", e); }
        progress(0, 0);
      }
      webHistoryBack(me, before).catch(e => console.error("[peercraft] history copy", e))
        .then(() => carryReviews(api)).catch(e => console.error("[peercraft] carried reviews", e));
    }
    carryDone.set(true); tellSite();
    clearInterval(timer); timer = setInterval(tellSite, 10 * 60_000);
    return;
  }
  // The same shop just came back with its key (samekey.ts).
  try {
    const back = await finishComeBack(api);
    if (back) { localStorage.setItem(DONE, JSON.stringify({ ...back, same: true })); location.reload(); return; }
  } catch (e) { console.error("[peercraft] shop back with its key", e); }
  const done = localStorage.getItem(DONE);
  if (done) {
    localStorage.removeItem(DONE);
    try { const d = JSON.parse(done); restored(d.n, d.shop, d.same); } catch {}
  }
  try {
    if (localStorage.getItem(BUSY) || !(await myShop(api))) {
      const text = await b.get();
      const backup = text ? JSON.parse(text) : null;
      if (isBackup(backup)) {
        const first = !localStorage.getItem(BUSY);
        const r = await putBack(api, backup, progress);
        if (backup.local && first) {
          // The settings were read when the window opened: open it again to use the seller's.
          if (r.added) localStorage.setItem(DONE, JSON.stringify({ n: r.added, shop: backup.store.name }));
          location.reload();
          return;
        }
        if (r.added) restored(r.added, backup.store.name);
      } else localStorage.removeItem(BUSY);
    }
  } catch (e) { console.error("[peercraft] carry-over", e); }
  progress(0, 0);
  carryDone.set(true);
  // Reviews from the earlier network go back on the shop's listings (once each; tried at every start).
  carryReviews(api).catch(e => console.error("[peercraft] carried reviews", e));
  // Keep the copy fresh: now, every 10 minutes, and when the window is hidden.
  setTimeout(() => { saveNow(api); tellSite(); }, 15_000);
  clearInterval(timer);
  timer = setInterval(() => { saveNow(api); tellSite(); }, 10 * 60_000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    saveNow(api);
    if (Date.now() - historyAt > 5 * 60_000) { historyAt = Date.now(); saveHistory(api); }
  });
  // Orders, messages and reviews for later big versions (history.ts): reads every order, so less often.
  setTimeout(() => saveHistory(api), 60_000);
  clearInterval(historyTimer);
  historyTimer = setInterval(() => saveHistory(api), 30 * 60_000);
}
