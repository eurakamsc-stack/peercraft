// Roughly how many computers keep PeerCraft running right now.
//
// Every PeerCraft computer signs in at the meeting point (the bootstrap server) and renews that
// while it runs; what is not renewed goes after about 20 minutes. Counted here: different computers
// (one address each; the shops opened in the browser share the server's), not accounts or visitors.
// The meeting point gives at most 32 names at a time, so from there on it says "more than 30".
// Nothing is sent but the network's name. No number is shown when it can't be read.
import { writable } from "svelte/store";
import type { AppClient } from "@holochain/client";
import { decodeHashFromBase64 } from "@holochain/client";
import { SITE } from "./site";
import { IS_WEB } from "./webseller";

const MEET = "https://node.peer-craft.com/bootstrap/", MOST = 32;
/** 0: not known. `more`: at least `n`. */
export const computers = writable<{ n: number; more: boolean }>({ n: 0, more: false });

/** The list as the meeting point gives it -> how many computers. */
export function countComputers(list: { agentInfo: string }[], now = Date.now()): { n: number; more: boolean } {
  const seen = new Set<string>();
  for (const x of list) {
    try {
      const i = JSON.parse(x.agentInfo);
      if (typeof i.url === "string" && !i.isTombstone && Number(i.expiresAt) / 1000 > now) seen.add(i.url);
    } catch {}
  }
  return list.length >= MOST ? { n: Math.min(seen.size, 30), more: true } : { n: seen.size, more: false };
}

async function network(client: AppClient): Promise<Uint8Array | null> {
  if (IS_WEB) return decodeHashFromBase64((await (await fetch(`${SITE}/dna_hash`)).text()).trim());
  // A local network has its own meeting point: no number there.
  const net = await (globalThis as any).__PEERCRAFT_NET__?.get?.().catch(() => null);
  if (net?.mode && net.mode !== "internet") return null;
  const cells = Object.values((await client.appInfo())?.cell_info ?? {}).flat() as any[];
  return cells.find(c => c?.type === "provisioned")?.value?.cell_id?.[0] ?? null;
}

let timer: ReturnType<typeof setInterval> | undefined;
export function watchComputers(client: AppClient) {
  const look = async () => {
    if (document.hidden) return;
    try {
      const dna = await network(client);
      if (!dna) return;
      const space = btoa(String.fromCharCode(...dna.slice(3, 35))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const r = await fetch(MEET + space);
      if (r.ok) computers.set(countComputers(await r.json()));
    } catch { computers.set({ n: 0, more: false }); }
  };
  // The computer's own sign-in is there a little after the start.
  setTimeout(look, 30_000);
  clearInterval(timer);
  timer = setInterval(look, 10 * 60_000);
}
