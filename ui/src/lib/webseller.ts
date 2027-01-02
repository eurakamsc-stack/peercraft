// "Shop in the browser": the same seller app, running at peer-craft.com/sell/ instead of the
// desktop app. The seller's Holochain agent runs on PeerCraft's node (web/deploy/sellers/), and
// this client sends the app's zome calls there. Built with VITE_TARGET=web (see vite.config.ts).
import { decodeHashFromBase64, type AppClient } from "@holochain/client";
import { encode, decode } from "@msgpack/msgpack";

export const IS_WEB = import.meta.env.VITE_TARGET === "web";
export const API = `${import.meta.env.BASE_URL}api`;

export type Me = { email: string; agent: string; created: number; canMoveEmail?: boolean; paused?: boolean;
  /** Earlier networks (before a big update) whose shop or orders were not brought over yet: lib/webcarry.ts. */
  before?: Before[] };
export type Before = { n: number; version: string; shop: boolean; hist: boolean };

export async function whoAmI(): Promise<Me | null> {
  const r = await fetch(`${API}/me`, { credentials: "same-origin" });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`The shop server answered ${r.status}`);
  return r.json();
}

export async function post(path: string, body: unknown) {
  const r = await fetch(`${API}/${path}`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...d } as { ok: boolean; status: number; error?: string; code?: string; old?: string; new?: string; exists?: boolean };
}

/** The app's own settings live in localStorage ("peercraft.*"): keep a copy on the server, so the
 *  seller finds them on any computer. Loaded once before the app starts, then sent on change.
 *  They hold the shop's secret, so they never pass from one account to the next on a shared
 *  computer (OWNER says whose they are; signing out removes them). Throws when the server's copy
 *  can't be read: starting without it would make a new secret and lock the seller out of the site. */
const OWNER = "pcsell.owner";
const ours = () => Object.keys(localStorage).filter(k => k.startsWith("peercraft"));
const LOOKS = ["peercraft.lang", "peercraft.theme"]; // of the browser, not of an account
const wipe = () => { for (const k of [...ours(), OWNER]) if (!LOOKS.includes(k)) localStorage.removeItem(k); };
let flush: () => Promise<boolean> = async () => true;
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

export async function syncSettings(me: Me) {
  const was = localStorage.getItem(OWNER);
  if (was && was !== me.agent) wipe();
  let kept: Record<string, string> | null = null;
  for (let i = 0; i < 4 && !kept; i++) {
    if (i) await pause(1500 * i);
    try { const r = await fetch(`${API}/kv`, { credentials: "same-origin" }); if (r.ok) kept = await r.json(); } catch {}
  }
  if (!kept) throw new Error("settings");
  for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
  localStorage.setItem(OWNER, me.agent);

  let changed: Record<string, string | null> = {}, timer: ReturnType<typeof setTimeout> | undefined, tries = 0;
  const later = (ms: number) => { timer ??= setTimeout(() => void flush(), ms); };
  flush = async () => {
    clearTimeout(timer); timer = undefined;
    const body = changed; changed = {};
    if (!Object.keys(body).length) return true;
    const text = JSON.stringify(body);
    // "keepalive" lets it finish while the page closes, but browsers refuse it above 64 KB.
    const r = await fetch(`${API}/kv`, { method: "PUT", credentials: "same-origin", keepalive: text.length < 30_000, headers: { "content-type": "application/json" }, body: text }).catch(() => null);
    if (r?.ok) { tries = 0; return true; }
    changed = { ...body, ...changed };
    if (tries++ < 8) later(5000 * tries);
    return false;
  };
  const note = (k: string, v: string | null) => {
    if (!k.startsWith("peercraft")) return;
    changed[k] = v;
    later(1500);
  };
  // Settings this browser has and the server does not know yet.
  for (const k of ours()) if (!(k in kept)) note(k, localStorage.getItem(k));
  const set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage) note(k, String(v)); };
  Storage.prototype.removeItem = function (k: string) { rm.call(this, k); if (this === localStorage) note(k, null); };
  addEventListener("pagehide", () => void flush());
}
/** Sends changed settings now (before the page opens again). */
export const flushSettings = () => flush();
/** After sign-out or closing: nothing of this account stays in the browser. */
function forgetAccount() {
  flush = async () => true;
  wipe();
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
      // Reads ("get_…") are shared while in flight and kept for a short while, so moving between
      // pages does not ask the shop server for the same things again. Any write, or a signal
      // (new order, message), clears what is kept.
      const body = encode({ fn: req.fn_name, payload: req.payload ?? null });
      if (!req.fn_name.startsWith("get_")) {
        // Forget before and after a change, so no answer read during the change is kept.
        forget();
        return busy(send(body)).finally(forget);
      }
      const key = req.fn_name + ":" + bytesKey(body);
      const k = kept.get(key);
      // Each caller gets its own copy: pages change what they are given.
      if (k && Date.now() - k.at < KEEP_MS) return k.p.then(v => structuredClone(v));
      const p = busy(send(body)), g = gen;
      kept.set(key, { at: Date.now(), p });
      p.then(() => { if (g !== gen) kept.delete(key); }, () => { if (kept.get(key)?.p === p) kept.delete(key); });
      return p.then(v => structuredClone(v));
    },
    on(event: string, f: (s: unknown) => void) {
      if (event !== "signal") return () => {};
      listeners.add(f);
      if (!events) {
        events = new EventSource(`${API}/signals`);
        events.onmessage = m => {
          forget();
          const bytes = Uint8Array.from(atob(m.data), c => c.charCodeAt(0));
          const sig = decode(bytes);
          for (const g of listeners) g(sig);
        };
      }
      return () => listeners.delete(f);
    },
    async appInfo() { return null; },
  };
  async function send(body: Uint8Array) {
      const r = await fetch(`${API}/zome`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/msgpack" },
        body: body as BodyInit });
      if (r.status === 401) { location.reload(); throw new Error("Signed out"); }
      if (!r.ok) throw new Error(r.status === 429 ? "Too many requests: please wait a moment" : `The shop server answered ${r.status}`);
      const d = decode(new Uint8Array(await r.arrayBuffer())) as { ok?: unknown; err?: string };
      if (d.err !== undefined) throw new Error(d.err);
      return d.ok;
  }
  return client as unknown as AppClient;
}

/** Reads the same seller's shop on an earlier network (kept switched off by the shop server). */
export function oldClient(me: Me, n: number): AppClient {
  return { myPubKey: decodeHashFromBase64(me.agent), installedAppId: "peercraft", on: () => () => {}, async appInfo() { return null; },
    async callZome(req: { fn_name: string; payload?: unknown }) {
      for (let i = 0; ; i++) {
        const r = await fetch(`${API}/old`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/msgpack" },
          body: encode({ n, fn: req.fn_name, payload: req.payload ?? null }) as BodyInit }).catch(() => null);
        // A shop with many photos asks a lot: wait a little when the server says so.
        if ((!r || r.status === 429 || r.status >= 500) && i < 6) { await pause(3000 * (i + 1)); continue; }
        if (!r?.ok) throw new Error(`The shop server answered ${r?.status ?? "nothing"}`);
        const d = decode(new Uint8Array(await r.arrayBuffer())) as { ok?: unknown; err?: string };
        if (d.err !== undefined) throw new Error(d.err);
        return d.ok;
      }
    } } as unknown as AppClient;
}

const KEEP_MS = 60_000;
const kept = new Map<string, { at: number; p: Promise<unknown> }>();
let gen = 0;
function forget() { gen++; kept.clear(); }
function bytesKey(b: Uint8Array) { let h = 2166136261, i = 0; for (; i < b.length; i++) h = Math.imul(h ^ b[i], 16777619); return `${b.length}.${h >>> 0}`; }

// A thin bar at the top while the shop server is answering, so a slow page never looks stuck.
let pending = 0, bar: HTMLDivElement | null = null, barTimer: ReturnType<typeof setTimeout> | undefined;
function showBar(on: boolean) {
  if (!bar) {
    bar = document.createElement("div");
    bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "Loading");
    bar.style.cssText = "position:fixed;top:0;left:0;height:3px;width:100%;z-index:9999;pointer-events:none;opacity:0;transition:opacity .2s;background:linear-gradient(90deg,transparent,var(--brand,#ff5b1f),transparent);background-size:40% 100%;background-repeat:no-repeat;animation:pcbar 1.1s linear infinite";
    const st = document.createElement("style"); st.textContent = "@keyframes pcbar{from{background-position:-40% 0}to{background-position:140% 0}}";
    document.head.append(st); document.body.append(bar);
  }
  bar.style.opacity = on ? "1" : "0";
}
function busy<T>(p: Promise<T>): Promise<T> {
  if (pending++ === 0) barTimer = setTimeout(() => showBar(true), 250);
  return p.finally(() => { if (--pending === 0) { clearTimeout(barTimer); showBar(false); } });
}

export async function signOut() {
  const safe = await flush();
  await post("logout", {});
  if (safe) forgetAccount();
  location.href = import.meta.env.BASE_URL;
}

export async function closeBrowserShop() {
  const r = await post("close", { confirm: "CLOSE" });
  if (r.ok) forgetAccount();
  return r;
}
