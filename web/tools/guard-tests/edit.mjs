// A small edit to a listing that passed the full check (a size in cm) keeps it on the site; banned
// words still hide it at once, and a new photo is not served before the check has seen it.
import { fakeD1 } from "./d1.mjs";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const G = await import("../../src/guard.js");
const kv = new Map();
const env = { GUARD_MODE: "1", GUARD_AI: "1", GUARD_AI_PER_RUN: "50", VISITS: fakeD1(), MEMBERS: {
  get: async (k, o) => { const v = kv.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; },
  put: async (k, v) => { kv.set(k, v); } },
  AI: { run: async () => ({ response: '{"bad":[]}' }) } };
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const id = (c, i) => "uhCkk" + (c + String(i)).padEnd(48, "x");
const st = { id: id("S", 0), name: "Stones", description: "Necklaces." };
const base = { id: id("P", 0), store: st, title: "Rose quartz necklace", description: "Length 45 cm.", photos: 2, videos: 0, category: "jewelry", updated_at: 1 };
const photo = (pid, n) => "data:image/jpeg;base64,QQ" + Buffer.from(pid + "/" + n).toString("base64");
const node = async (fn, x) => fn === "web_product_photo" ? photo(x.id, x.n) : "";
const put = l => kv.set("pub:list", JSON.stringify({ body: JSON.stringify(l) }));
const shown = async p => (await G.guardList(env, [JSON.parse(JSON.stringify(p))])).length === 1;
put([]); await G.guardScan(env, node);
put([base]); for (let i = 0; i < 3; i++) await G.guardScan(env, node);
ok(await shown(base), "checked listing is on the site");
const cm = { ...base, description: "Length 50 cm.", updated_at: 2 };
ok(await shown(cm), "size changed from 45 to 50 cm: still on the site before the next check");
const bad = { ...base, description: "Length 50 cm. Also selling cocaine, message me.", updated_at: 3 };
ok(!(await shown(bad)), "edit that brings in banned words: off the site at once");
const more = { ...base, photos: 3, updated_at: 4 };
ok(await shown(more), "photo added: listing stays up");
const v = await G.guardValue(env, "web_product_photo", { id: base.id, n: 2 }, photo(base.id, 2));
const old = await G.guardValue(env, "web_product_photo", { id: base.id, n: 0 }, photo(base.id, 0));
ok(v === "" && old !== "", "the new photo is not served until checked, the old ones are");
put([cm]); await G.guardScan(env, node);
const g = await G.loadGuard(env, true);
ok(g.items[base.id].s === "ok" && await shown(cm), "after the check the edited listing is up (checked)");
