// The check's AI calls stop at GUARD_AI_DAY a UTC day; past it new listings wait as when the AI is
// not answering (owner's list after 15 minutes), and the count starts again the next day.
import { fakeD1 } from "./d1.mjs";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const G = await import("../../src/guard.js");
const kv = new Map(); let calls = 0;
const env = { GUARD_MODE: "1", GUARD_AI: "1", GUARD_AI_DAY: "10", GUARD_AI_PER_RUN: "8", VISITS: fakeD1(), MEMBERS: {
  get: async (k, o) => { const v = kv.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; },
  put: async (k, v) => { kv.set(k, v); } },
  AI: { run: async () => { calls++; return { response: '{"bad":[]}' }; } } };
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const id = (c, i) => "uhCkk" + (c + String(i)).padEnd(48, "x");
const st = { id: id("S", 0), name: "Stones", description: "Necklaces." };
const list = Array.from({ length: 12 }, (_, i) => ({ id: id("P", i), store: st, title: "Necklace " + i, description: "Stone.", photos: 2, videos: 0, category: "jewelry", updated_at: i }));
kv.set("pub:list", JSON.stringify({ body: JSON.stringify([]) })); await G.guardScan(env, async () => null); // first run (nothing yet)
kv.set("pub:list", JSON.stringify({ body: JSON.stringify(list) }));
const node = async (fn, x) => fn === "web_product_photo" ? "data:image/jpeg;base64,QQ" + x.id + x.n : "";
for (let i = 0; i < 6; i++) await G.guardScan(env, node);
let s = JSON.parse(await (await G.guardStatus(env)).text());
ok(calls === 10 && s.aiToday === 10 && s.aiDayCap === 10, "AI calls stopped at the day's limit: " + calls);
let g = await G.loadGuard(env, true);
const held = Object.values(g.items).filter(r => r.s === "check");
ok(held.length > 0 && held.every(r => r.failAt > 0), "listings left over wait like 'AI not answering' (" + held.length + ", owner's list after 15 min)");
const shown = (await G.guardList(env, JSON.parse(JSON.stringify(list)))).length;
ok(shown > 0 && shown < list.length, "checked ones shown, the rest wait: " + shown + "/" + list.length);
// Next UTC day: the count starts again.
g.aiday.d = "2000-01-01"; kv.set("guard", JSON.stringify(g)); env.VISITS._db.exec("DELETE FROM guard_state");
await G.guardScan(env, node);
ok(calls > 10, "a new day asks the AI again (" + (calls - 10) + " calls)");
