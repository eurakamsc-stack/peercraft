// "Shop in the browser": the same seller app, running at peer-craft.com/sell/ instead of the
// desktop app. The seller's Holochain agent runs on PeerCraft's node (web/deploy/sellers/), and
// this client sends the app's zome calls there. Built with VITE_TARGET=web (see vite.config.ts).
import { decodeHashFromBase64, type AppClient } from "@holochain/client";
import { encode, decode } from "@msgpack/msgpack";

export const IS_WEB = import.meta.env.VITE_TARGET === "web";
export const API = `${import.meta.env.BASE_URL}api`;

export type Me = { email: string; agent: string; created: number };

export async function whoAmI(): Promise<Me | null> {
  const r = await fetch(`${API}/me`, { credentials: "same-origin" });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`The shop server answered ${r.status}`);
  return r.json();
}

export async function post(path: string, body: unknown) {
  const r = await fetch(`${API}/${path}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...d } as { ok: boolean; status: number; error?: string; code?: string; exists?: boolean };
}

/** The app's own settings live in localStorage ("peercraft.*"): keep a copy on the server, so the
 *  seller finds them on any computer. Loaded once before the app starts, then sent on change. */
export async function syncSettings() {
  try {
    const r = await fetch(`${API}/kv`, { credentials: "same-origin" });
    if (r.ok) for (const [k, v] of Object.entries((await r.json()) as Record<string, string>)) localStorage.setItem(k, v);
  } catch {}
  let changed: Record<string, string | null> = {}, timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    const body = changed; changed = {};
    if (!Object.keys(body).length) return;
    fetch(`${API}/kv`, { method: "PUT", credentials: "same-origin", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => {
      changed = { ...body, ...changed };
    });
  };
  const note = (k: string, v: string | null) => {
    if (!k.startsWith("peercraft")) return;
    changed[k] = v;
    timer ??= setTimeout(flush, 1500);
  };
  const set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage) note(k, String(v)); };
  Storage.prototype.removeItem = function (k: string) { rm.call(this, k); if (this === localStorage) note(k, null); };
  addEventListener("pagehide", flush);
}

/** Enough of AppClient for lib/api.ts and App.svelte: callZome, myPubKey, on("signal"). */
export function webClient(me: Me): AppClient {
  const myPubKey = decodeHashFromBase64(me.agent);
  const listeners = new Set<(s: unknown) => void>();
  let events: EventSource | undefined;
  const client = {
    myPubKey,
    installedAppId: "peercraft",
    async callZome(req: { fn_name: string; payload?: unknown }) {
      const r = await fetch(`${API}/zome`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/msgpack" },
        body: encode({ fn: req.fn_name, payload: req.payload ?? null }) as BodyInit });
      if (r.status === 401) { location.reload(); throw new Error("Signed out"); }
      if (!r.ok) throw new Error(r.status === 429 ? "Too many requests: please wait a moment" : `The shop server answered ${r.status}`);
      const d = decode(new Uint8Array(await r.arrayBuffer())) as { ok?: unknown; err?: string };
      if (d.err !== undefined) throw new Error(d.err);
      return d.ok;
    },
    on(event: string, f: (s: unknown) => void) {
      if (event !== "signal") return () => {};
      listeners.add(f);
      if (!events) {
        events = new EventSource(`${API}/signals`);
        events.onmessage = m => {
          const bytes = Uint8Array.from(atob(m.data), c => c.charCodeAt(0));
          const sig = decode(bytes);
          for (const g of listeners) g(sig);
        };
      }
      return () => listeners.delete(f);
    },
    async appInfo() { return null; },
  };
  return client as unknown as AppClient;
}

export async function signOut() {
  await post("logout", {});
  location.href = import.meta.env.BASE_URL;
}

export async function closeBrowserShop() {
  return post("close", { confirm: "CLOSE" });
}
