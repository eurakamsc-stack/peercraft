// Carry the shop over to a new big version by itself (desktop app only).
// The app keeps a fresh copy of the seller's shop in a file outside the versioned data
// (see desktop/pc-carry.ts). When a new big version starts with no shop yet, it puts the
// shop and all listings back from that copy.
import type { Api } from "./api";
import { isBackup, makeCarry, myShop, restoreBackup } from "./backup";

type Bridge = { get: () => Promise<string | null>; save: (text: string) => Promise<boolean> };
const bridge = () => (window as any).__PEERCRAFT_CARRY__ as Bridge | undefined;

let timer: ReturnType<typeof setInterval> | undefined;

async function saveNow(api: Api) {
  const b = bridge(); if (!b) return;
  // A shop too big for one file is kept without its videos.
  for (const videos of [true, false]) {
    const copy = await makeCarry(api, videos).catch(() => null);
    if (!copy) return;
    try { if (await b.save(JSON.stringify(copy))) return; } catch {}
  }
}

/** Call once when the app starts. `restored` gets the number of listings put back. */
export async function startCarry(api: Api, restored: (n: number, shop: string) => void) {
  const b = bridge(); if (!b) return;
  try {
    if (!(await myShop(api))) {
      const text = await b.get();
      const backup = text ? JSON.parse(text) : null;
      if (isBackup(backup)) {
        const r = await restoreBackup(api, backup);
        restored(r.added, backup.store.name);
      }
    }
  } catch (e) { console.error("[peercraft] carry-over", e); }
  // Keep the copy fresh: now, every 10 minutes, and when the window is hidden.
  setTimeout(() => saveNow(api), 15_000);
  clearInterval(timer);
  timer = setInterval(() => saveNow(api), 10 * 60_000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) saveNow(api); });
}
