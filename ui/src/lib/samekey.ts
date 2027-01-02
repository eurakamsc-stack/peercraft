// The SAME shop on another computer, with the recovery key (desktop app only; desktop/pc-keys.ts).
//
// The seller's locked recovery copy (lib/vault.ts) also holds the key the shop belongs to. On a new
// computer the app can put that key in place and read the shop back from the network: same shop,
// open orders, messages, reviews. Without it (an older copy, a copy from an earlier network, a shop
// with an opening password) the older way stays: a new shop with the same listings.
//
// One key must never be used on two computers: the network would refuse the shop for good. So the
// site keeps which computer has the shop ("take" in web/src/vault.js), and the app on any other
// computer with this recovery key stops before it writes anything (main.ts, MovedAway.svelte).
import { SITE } from "./site";
import { fromB64 as toBytes } from "./bytes";
import type { Api } from "./api";
import type { ShopBackup } from "./backup";
import { decodeHashFromBase64 } from "@holochain/client";

type Bridge = { pack: () => Promise<unknown>; order: (b: unknown) => Promise<"ok" | "other" | "bad">; result: (forget: boolean) => Promise<{ ok: boolean } | null> };
const bridge = () => (globalThis as any).__PEERCRAFT_KEYS__ as Bridge | undefined;

const KEY = "peercraft.vaultKey", DEVICE = "peercraft.vaultDevice", BACK = "peercraft.vaultBack", FAILED = "peercraft.vaultBackFailed";

/** This computer's own name for the site: random, says nothing about it. */
export function device(): string {
  let d = localStorage.getItem(DEVICE);
  if (!d) {
    d = [...crypto.getRandomValues(new Uint8Array(32))].map(x => x.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE, d);
  }
  return d;
}
export const packKeys = async () => (await bridge()?.pack().catch(() => null)) ?? undefined;
export const canComeBack = (b: ShopBackup) => !!bridge() && !!b.keys;

type Names = { id: string; token: string };
const say = (what: "take" | "untake", n: Names) => fetch(`${SITE}/api/vault/${what}`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: n.id, token: n.token, dev: device() }),
});

/** Starts it: the app closes and opens again by itself. Anything but "ok": nothing was changed. */
export async function comeBack(key: string, names: Names, b: ShopBackup): Promise<"ok" | "offline" | "no"> {
  const br = bridge();
  if (!br || !b.keys) return "no";
  const r = await say("take", names).catch(() => null);
  if (!r?.ok) return "offline";
  localStorage.setItem(BACK, key);
  localStorage.removeItem(FAILED);
  const o = await br.order(b.keys).catch(() => "bad" as const);
  if (o === "ok") return "ok";
  localStorage.removeItem(BACK);
  await say("untake", names).catch(() => {});
  return "no";
}

/** At the next start: what came of it. The key, when the shop is here and the rest must follow. */
export async function cameBack(names: (key: string) => Promise<Names>): Promise<string | null> {
  const key = localStorage.getItem(BACK), br = bridge();
  if (!key || !br) return null;
  const r = await br.result(false).catch(() => null);
  if (r?.ok) return key;
  // Not done (or the order never went in): this computer doesn't have the shop.
  const u = await say("untake", await names(key)).catch(() => null);
  if (!u?.ok) return null; // tried again at the next start
  localStorage.removeItem(BACK);
  localStorage.setItem(FAILED, "1");
  await br.result(true).catch(() => null);
  return null;
}
export async function cameBackDone() {
  localStorage.removeItem(BACK);
  await bridge()?.result(true).catch(() => null);
}
export const comeBackFailed = () => localStorage.getItem(FAILED) === "1";
export const forgetFailed = () => localStorage.removeItem(FAILED);

/** Files of digital listings are only on the seller's own computer, so they come from the copy. */
export async function giveFilesBack(api: Api, b: ShopBackup) {
  for (const p of b.products) {
    if (!p.id || !p.files?.length) continue;
    try {
      const h = decodeHashFromBase64(p.id), there = new Set((await api.fileList(h)).map(f => f.file_name));
      for (const f of p.files) if (!there.has(f.name)) await api.addFile(h, { file_name: f.name, mime: f.mime, data: toBytes(f.data) });
    } catch (e) { console.error("[peercraft] files of a listing", e); }
  }
}

/** Since when another computer has this shop, or 0. Not reachable: 0 (the seller was asked first). */
export async function movedAway(names: (key: string) => Promise<Names>): Promise<number> {
  const key = localStorage.getItem(KEY);
  if (!key || !bridge() || localStorage.getItem(BACK)) return 0;
  try {
    const r = await fetch(`${SITE}/api/vault/${(await names(key)).id}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const { taken } = await r.json();
    return taken?.dev && taken.dev !== device() ? Number(taken.at) || 1 : 0;
  } catch { return 0; }
}
