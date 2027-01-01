// Founding sellers' 500-listing limit (web/src/founders.js): node web/tools/list-tests/founders.mjs
import assert from "node:assert/strict";
import { founderConfirm, ownerFounders, FOUNDER_MAX_FROM } from "../../src/founders.js";
const kv = {}, mails = [], tok = c => c.repeat(48), now = Date.now;
globalThis.fetch = async (u, i) => { mails.push(JSON.parse(i.body)); return new Response("{}"); };
Date.now = () => FOUNDER_MAX_FROM + 3600e3;
const shop = "uhCEk" + "s".repeat(48);
const env = { RESEND_API_KEY: "x", OWNER_EMAIL: "o@x.com", MAIL_FROM: "P <p@x.com>",
  MEMBERS: { get: async k => structuredClone(kv[k] ?? null), put: async (k, v) => { kv[k] = JSON.parse(v); } } };
const who = (id, at, t, status = "check", lang = "en") => ({ id, name: id, email: id + "@x.com", category: "digital", link: "", lang, at, status, tok: t });
kv.founders = { list: [who("old", FOUNDER_MAX_FROM - 1e6, tok("a")), who("new", FOUNDER_MAX_FROM + 1, tok("b")), who("yeni", FOUNDER_MAX_FROM + 1, tok("c"), "check", "tr")] };
kv.members = { stores: { [shop]: { name: "Big", first: 1, size: 1000 } }, subs: {} };
for (const c of "abc") await founderConfirm(env, new URL("https://x/?t=" + tok(c)));
const html = to => mails.filter(m => [m.to].flat().includes(to + "@x.com")).at(-1).html;
assert.doesNotMatch(html("old"), /500/); assert.match(html("new"), /up to 500 listings/); assert.match(html("yeni"), /500 ürüne kadar/);
const own = b => ownerFounders(env, new Request("https://x", b ? { method: "POST", body: JSON.stringify(b) } : {}), async () => null).then(r => r.json());
assert.doesNotMatch((await own({ id: "old", invite: "preview" })).html, /500/);
assert.match((await own({ id: "new", invite: "preview" })).html, /up to 500 listings/);
await own({ id: "old", status: "accepted" }); await own({ id: "new", status: "accepted" });
let j = await own({ id: "old", store: shop }); const row = id => j.list.find(r => r.id === id);
assert.deepEqual([row("old").max, row("old").over], [0, false]);
await own({ id: "old", store: "" }); j = await own({ id: "new", store: shop });
assert.deepEqual([row("new").max, row("new").over], [500, true]);
console.log("founder limit ok");
