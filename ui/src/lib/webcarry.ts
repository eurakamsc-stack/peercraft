// Browser version: bringing the shop over after a big update (a new network).
//
// The shop server keeps the seller's installation on the earlier network, switched off
// (web/deploy/sellers/server.mjs, followNetwork). When the seller opens the shop page after the
// update, the shop and all listings are read from there and put back on the new network, as the
// desktop app does from its own copy (carry.ts). Then past orders, messages and reviews are copied to
// the seller's account, locked, as the desktop app keeps them in a file (history.ts).
import { api as makeApi } from "./api";
import { dropOldMarks, makeCarry, type ShopBackup } from "./backup";
import { makeHistory } from "./history";
import { flushSettings, oldClient, post, type Before, type Me } from "./webseller";

type Put = (b: ShopBackup) => Promise<{ added: number }>;
const done = (n: number, what: "shop" | "hist") => post("olddone", { n, what });

/** The shop: from the newest earlier network that has one. Returns what came back, or null. */
export async function webShopBack(me: Me, list: Before[], hasShop: boolean, put: Put, busy: () => boolean): Promise<{ added: number; name: string } | null> {
  const open = list.filter(b => !b.shop).sort((a, b) => b.n - a.n);
  let out: { added: number; name: string } | null = null;
  if (!hasShop || busy()) for (const b of open) {
    const old = makeApi(oldClient(me, b.n));
    // A very big shop can be too much for the browser: then without videos.
    const copy = await makeCarry(old, "all").catch(() => makeCarry(old, "photos"));
    if (!copy) continue;
    out = { added: (await put(copy)).added, name: copy.store.name };
    if (busy()) return out; // some listings are still missing: tried again at the next start
    dropOldMarks();
    break;
  }
  for (const b of open) await done(b.n, "shop");
  await flushSettings();
  return out;
}

// The note that names the carry key is written once on each earlier network (history.ts).
const NOTE = "peercraft.carryNote", NOTE_ON = "peercraft.carryNoteOn";
/** Orders, messages and reviews of every earlier network, each once. */
export async function webHistoryBack(me: Me, list: Before[]) {
  for (const b of list.filter(x => !x.hist)) {
    if (localStorage.getItem(NOTE_ON) !== b.version) { localStorage.removeItem(NOTE); localStorage.setItem(NOTE_ON, b.version); }
    const h = await makeHistory(makeApi(oldClient(me, b.n)), true);
    if (h.shop && !h.carry_note) throw new Error("carry note"); // without it the reviews can't come back: tried again
    if (h.sales.length || h.purchases.length || h.messages.length) {
      if (!(await post("hist", { version: b.version, op: "save", text: JSON.stringify(h) })).ok) throw new Error("history copy");
    }
    await done(b.n, "hist");
  }
}

/** What history.ts asks for, answered from the seller's account instead of a file. */
export function webHistoryBridge() {
  (window as any).__PEERCRAFT_HISTORY__ ??= {
    save: async () => false, lockable: async () => true,
    list: async () => { const r: any = await fetch(`${import.meta.env.BASE_URL}api/hists`, { credentials: "same-origin" }).then(x => (x.ok ? x.json() : null)).catch(() => null); return r?.list ?? []; },
    get: async (version: string) => ((await post("hist", { version, op: "get" })) as any).text ?? null,
    remove: async (version: string) => (await post("hist", { version, op: "remove" })).ok,
  };
}
