// Dec 29: re-checks of listings already up use at most GUARD_AI_BG_DAY AI calls a day, so new
// listings always find AI left; a held new listing reaches the owner's list after 15 minutes.
import { fakeD1 } from "./d1.mjs";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const G = await import("../../src/guard.js");
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
let calls = 0;
const kv = new Map();
const env = { GUARD_MODE: "1", GUARD_AI: "1", OWNER_KEY: "k", GUARD_AI_PER_RUN: "8", GUARD_AI_BG_DAY: "10", VISITS: fakeD1(),
  MEMBERS: { get: async (k, o) => { const v = kv.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; }, put: async (k, v) => kv.set(k, v) },
  AI: { run: async () => { calls++; return { response: '{"bad":[]}' }; } } };
const node = async (fn, x) => fn === "web_product_photo" ? "data:image/jpeg;base64,P" + x.id + x.n : fn === "web_store_banner" ? "" : null;
const st = { id: "uhCkk" + "S".repeat(48), name: "Shop", currency: "USD" };
const old = Array.from({ length: 12 }, (_, i) => ({ id: "uhCkk" + String(i).padStart(48, "o"), title: "Old necklace " + i, description: "beads", photos: 3, store: st, updated_at: 1 }));
const put = l => kv.set("pub:list", JSON.stringify({ dna: "d", at: Date.now(), body: JSON.stringify(l) }));
put(old);
await G.guardScan(env, node);           // first run: what is up stays up, to be checked in the background
for (let i = 0; i < 6; i++) await G.guardScan(env, node);
let g = JSON.parse(kv.get("guard"));
const bg = g.aiday.bg;
ok(bg >= 10 && bg <= 10 + 8, "background re-checks stop at the day's share (" + bg + " calls)");
const c0 = calls;
await G.guardScan(env, node);
ok(calls === c0, "no more background calls today (" + (calls - c0) + ")");
const nw = { id: "uhCkk" + "N".repeat(48), title: "New bowl", description: "ceramic", photos: 2, store: st, updated_at: 5 };
put([...old, nw]);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[nw.id].s === "ok", "a new listing is still checked and goes up (" + g.items[nw.id].s + ")");
// next day: the background goes on
g.aiday.d = "2000-01-01"; kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
const c1 = calls; await G.guardScan(env, node);
ok(calls > c1, "next day the re-checks go on");
