// Price steps (web/src/members.js): node web/tools/list-tests/tiers.mjs
import assert from "node:assert/strict";
import { filterList, memberInfo, tierFor, TIERS_FROM } from "../../src/members.js";
const id = c => c.repeat(53), kv = { members: null, puts: 0 };
const env = { MEMBER_LINK_MONTH: "https://buy/5", MEMBER_LINK_YEAR: "https://buy/50", MEMBERSHIP_ENFORCE: "0",
  MEMBERS: { get: async k => structuredClone(kv[k] ?? null), put: async (k, v) => { kv[k] = JSON.parse(v); kv.puts++; } } };
const list = (s, n) => Array.from({ length: n }, (_, i) => ({ id: s + i, store: { id: s, name: "x" } }));
assert.deepEqual([1, 100, 101, 500, 501, 1000, 5000].map(n => tierFor(n).price), [5, 5, 10, 10, 20, 20, 20]);
const [early, small, mid, big] = ["a", "b", "c", "d"].map(id);
kv.members = { stores: { [early]: { name: "x", first: TIERS_FROM - 1 }, ...Object.fromEntries([small, mid, big].map(s => [s, { name: "x", first: TIERS_FROM + 1 }])) }, subs: {} };
const all = [...list(early, 700), ...list(small, 100), ...list(mid, 101), ...list(big, 900)];
assert.equal((await filterList(env, all)).length, all.length);
assert.equal(kv.puts, 1); await filterList(env, all); assert.equal(kv.puts, 1, "no write when nothing changed");
const info = async s => (await memberInfo(env, s, async () => true)).json();
assert.equal((await info(early)).tier.price, 5); assert.match((await info(early)).links.month, /buy\/5\?/);
assert.equal((await info(small)).tier.price, 5); assert.ok((await info(small)).links.year);
let m = await info(mid); assert.equal(m.tier.price, 10); assert.equal(m.links.month, ""); assert.equal(m.links.year, ""); assert.equal(m.tier.link, "");
env.MEMBER_LINK_MONTH_1000 = "https://buy/20"; assert.match((await info(big)).tier.link, /buy\/20\?client_reference_id=/);
console.log("price steps ok");
