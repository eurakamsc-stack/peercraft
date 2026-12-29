// node web/tools/guard-tests/shoplimit.mjs : sellers' own saves (src/budget.js shopLimited) have a
// daily number per shop, and the shop-key check (owns in src/shoplook.js) never fails because a
// copy could not be kept. Fake KV and D1, no network.
import { fakeD1 } from "./d1.mjs";
globalThis.caches = { default: { match: async () => null, put: async () => {}, delete: async () => {} } };
const { shopLimited, shopWriteOk, SHOP_DAY, ipKey } = await import("../../src/budget.js");
const { saveFresh } = await import("../../src/fresh.js");
const { awayBack, awaySet } = await import("../../src/away.js");
const { owns } = await import("../../src/shoplook.js");
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? "PASS " : "FAIL ") + m); };
const kv = new Map(); let writes = 0;
const env = { VISITS: fakeD1(), MEMBERS: { get: async (k, o) => { const v = kv.get(k); return v == null ? null : o && o.type === "json" ? JSON.parse(v) : v; }, put: async (k, v) => { writes++; kv.set(k, v); } } };
const A = "uhCkk" + "A".repeat(48), B = "uhCkk" + "B".repeat(48), P = "uhCkk" + "1".repeat(48);
const own = async (st, sec) => sec === "s" + st;
const fresh = (store, secret = "s" + store) => shopLimited(env, "fresh", own, o => saveFresh(env, new Request("https://peer-craft.com/api/shop/fresh", { method: "POST", body: JSON.stringify({ store, secret, product: P, fields: { title: "T" } }) }), o));

ok((await fresh(A, "wrong")).status === 403, "wrong secret: refused as before");
ok(env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'shop_writes'").get().n === 0, "a refused request is not counted");
let st = []; for (let i = 0; i < SHOP_DAY.fresh + 30; i++) st.push((await fresh(A)).status);
ok(st.filter(x => x === 200).length === SHOP_DAY.fresh && st.at(-1) === 429, "one shop: " + SHOP_DAY.fresh + " such saves a day, then 429");
const w0 = writes;
for (let i = 0; i < 50; i++) await fresh(A);
ok(writes === w0, "past the number nothing more is written to KV");
ok((await fresh(B)).status === 200, "another shop still saves");
ok(await shopWriteOk(env, A, "look"), "the same shop's other kinds of save have their own number");
// Closing and reopening.
const away = (store, back) => shopLimited(env, "away", own, o => (back ? awayBack : awaySet)(env, new Request("https://x/", { method: "POST", body: JSON.stringify({ store, secret: "s" + store }) }), o));
st = []; for (let i = 0; i < SHOP_DAY.away + 10; i++) st.push((await away(A, i % 2)).status);
ok(st.filter(x => x === 200).length === SHOP_DAY.away && st.at(-1) === 429, "close / reopen: " + SHOP_DAY.away + " a day per shop");
// Next day the count starts again.
env.VISITS._db.prepare("UPDATE shop_writes SET day = '2000-01-01'").run();
ok((await fresh(A)).status === 200, "next day: saves again");
// The per-minute brake, when the binding is there.
let hits = 0; const env2 = { ...env, SHOP_POST: { limit: async ({ key }) => ({ success: ++hits <= 30 && key.includes(A) }) } };
st = []; for (let i = 0; i < 35; i++) st.push(await shopWriteOk(env2, A, "attrs"));
ok(st.filter(Boolean).length === 30, "at most 30 a minute per shop and kind");
ok(await shopWriteOk({ VISITS: { prepare: () => { throw new Error("down"); } } }, A, "fresh"), "the counter can't be kept: the seller is not stopped");

// owns(): the key the owner put on the network decides; keeping a copy of it is not needed for the answer.
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const SECRET = "k".repeat(64), key = await sha(SECRET);
globalThis.fetch = async u => {
  u = new URL(String(u.url || u));
  if (u.pathname === "/dna_hash") return new Response("uhC0kDNA");
  const fn = u.pathname.split("/").pop();
  if (fn === "web_get_store") return new Response(JSON.stringify({ id: A, owner: "agent1" }));
  if (fn === "web_notes") return new Response(JSON.stringify([{ author: "agent1", kind: "shop-key", body: key, created_at: 1 }]));
  return new Response("null");
};
const full = { NODE_ORIGIN: "https://node.test", MEMBERS: { get: async () => null, put: async () => { throw new Error("KV put() limit exceeded for the day"); } } };
let res; try { res = await owns(full, A, SECRET); } catch (e) { res = "threw: " + e.message; }
ok(res === true, "a shop seen for the first time while KV writes are used up: still proven (" + res + ")");
try { res = await owns(full, A, "z".repeat(64)); } catch (e) { res = "threw"; }
ok(res === false, "and a wrong secret is still refused");
try { res = await owns({ NODE_ORIGIN: "", MEMBERS: { get: async () => { throw new Error("KV down"); }, put: async () => {} } }, A, SECRET); } catch (e) { res = "threw"; }
ok(res === false, "KV can't be read and nothing proven: refused, no error");

ok(ipKey("1.2.3.4") === "1.2.3.4" && ipKey("2001:db8:1:2:aaaa::1") === ipKey("2001:0db8:0001:0002::ffff") && ipKey("2001:db8:1:3::1") !== ipKey("2001:db8:1:2::1") && ipKey("::1") === "0:0:0:0::/64", "an IPv6 home connection (/64) counts as one visitor");
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
