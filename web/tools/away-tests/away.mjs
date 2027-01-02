// node web/tools/away-tests/away.mjs : a seller removes the app, or closes the shop (src/away.js).
// Fake KV, no node, no e-mail leaves. Checks: only the shop's own token or secret hides it, the
// guard then hides the shop and its listings, the hidden list for apps names it, and "back" undoes it.
import { fakeD1 } from "../guard-tests/d1.mjs";
const kv = new Map();
const MEMBERS = {
  async get(k, o) { const v = kv.get(k); return v === undefined ? null : o && o.type === "json" ? JSON.parse(v) : v; },
  async put(k, v) { kv.set(k, String(v)); },
  async list() { return { keys: [], list_complete: true }; },
};
const mails = [];
globalThis.fetch = async (url, o) => { mails.push(String(url)); return new Response("{}"); };
const store = new Map();
globalThis.caches = { default: { match: async k => store.get(k.url), put: async (k, r) => { store.set(k.url, r); }, delete: async k => store.delete(k.url) } };
const { awayKey, awaySet, awayState, awayBack, isAway, loadAway } = await import("../../src/away.js");
const { pauseShop } = await import("../../src/away.js");
const { idShown, guardList, guardHidden, hidHash } = await import("../../src/guard.js");
const env = { MEMBERS, VISITS: fakeD1(), RESEND_API_KEY: "x", OWNER_EMAIL: "owner@example.com" };
const SHOP = "uhCkk" + "a".repeat(48), OTHER = "uhCkk" + "b".repeat(48), ITEM = "uhCkk" + "c".repeat(48);
const SECRET = "s".repeat(64), TOKEN = "t".repeat(64);
const owns = async (st, sec) => st === SHOP && sec === SECRET;
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const req = b => new Request("https://peer-craft.com/api/shop/away", { method: "POST", body: JSON.stringify(b) });
let fails = 0; const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };

check((await awayKey(env, req({ store: SHOP, secret: "x".repeat(30), hash: await sha(TOKEN) }), owns)).status === 403, "token key needs the shop's secret");
check((await awayKey(env, req({ store: SHOP, secret: SECRET, hash: await sha(TOKEN) }), owns)).status === 200, "app registers its farewell token");
check((await awaySet(env, req({ store: SHOP, token: "w".repeat(64) }), owns)).status === 403, "wrong token cannot hide the shop");
check((await awaySet(env, req({ store: OTHER, token: TOKEN }), owns)).status === 403, "a token cannot hide another shop");
check(!isAway(SHOP) && (await idShown(env, SHOP)), "shop still shown");
await guardHidden(env); // a 5-minute copy for apps exists before the uninstall
let r = await awaySet(env, req({ store: SHOP, token: TOKEN }), owns);
check(r.status === 200 && (await r.json()).why === "uninstall", "uninstaller hides the shop");
check(mails.length === 1, "owner gets one e-mail");
await awaySet(env, req({ store: SHOP, token: TOKEN }), owns);
check(mails.length === 1, "a second farewell sends no second e-mail");
check(!(await idShown(env, SHOP)), "shop page hidden");
const list = await guardList(env, [{ id: ITEM, store: { id: SHOP } }, { id: "uhCkk" + "d".repeat(48), store: { id: OTHER } }]);
check(list.length === 1 && list[0].store.id === OTHER, "its listings leave the catalogue, others stay");
const hid = await (await guardHidden(env)).json();
check(hid.shops.includes(hidHash(SHOP)) && !hid.shops.includes(hidHash(OTHER)), "apps' hidden list names it (old 5-minute copy dropped)");
r = await awayState(env, req({ store: SHOP, secret: SECRET }), owns);
check((await r.json()).away.why === "uninstall", "app sees why on its next start");
check((await awayBack(env, req({ store: SHOP, secret: "x".repeat(30) }), owns)).status === 403, "only the shop can bring itself back");
check((await awayBack(env, req({ store: SHOP, token: TOKEN }), owns)).status === 403, "the token cannot bring it back either");
r = await awayBack(env, req({ store: SHOP, secret: SECRET }), owns);
check(r.status === 200 && (await r.json()).was.why === "uninstall", "reinstalled app brings it back");
await loadAway(env, true);
check(!isAway(SHOP) && (await idShown(env, SHOP)), "shop shown again");
r = await awaySet(env, req({ store: SHOP, secret: SECRET }), owns);
check(r.status === 200 && (await r.json()).why === "closed" && mails.length === 1, "Close my shop button hides it, no owner e-mail");
check((await awaySet(env, req({ store: SHOP, secret: "x".repeat(30) }), owns)).status === 403, "wrong secret refused");
// The owner's pause: the seller can't end it, and ending it puts back what the seller had chosen.
{
  const P = "uhCkk" + "p".repeat(48), mine = async (st, sec) => sec === SECRET, why = async () => (await loadAway(env, true))[P]?.why;
  await pauseShop(env, P, true); check(await why() === "paused" && !(await idShown(env, P)), "paused by the owner: hidden");
  check((await awayBack(env, req({ store: P, secret: SECRET }), mine)).status === 409 && await why() === "paused", "the seller can't end a pause");
  check((await (await awayState(env, req({ store: P, secret: SECRET }), mine)).json()).away.why === "paused", "the seller's app is told");
  await pauseShop(env, P, false); check(await why() === undefined, "pause ended: shown again");
  await pauseShop(env, P, true); await awaySet(env, req({ store: P, secret: SECRET }), mine); await pauseShop(env, P, false);
  check(await why() === "closed", "closed by the seller meanwhile: stays closed after the pause");
}
// Each shop has its own row: two shops changing at the same moment both keep their change.
{
  const A = "uhCkk" + "e".repeat(48), B = "uhCkk" + "f".repeat(48), both = async (st, sec) => sec === SECRET;
  await Promise.all([awaySet(env, req({ store: A, secret: SECRET }), both), awaySet(env, req({ store: B, secret: SECRET }), both)]);
  let m = await loadAway(env, true);
  check(m[A] && m[B] && m[SHOP], "two shops closing together: both hidden, the earlier one too");
  await Promise.all([awayBack(env, req({ store: A, secret: SECRET }), both), awaySet(env, req({ store: OTHER, secret: SECRET }), both)]);
  m = await loadAway(env, true);
  check(!m[A] && m[B] && m[OTHER], "one comes back while another closes: neither change is lost");
  check(!kv.has("away"), "the shared list in KV is no longer written");
  // A shop hidden before (in the old shared list) is still hidden, and can come back.
  const OLD = "uhCkk" + "g".repeat(48);
  kv.set("away", JSON.stringify({ [OLD]: { at: 1, why: "closed" } }));
  check((await loadAway(env, true))[OLD]?.why === "closed", "a shop hidden in the old list stays hidden");
  await awayBack(env, req({ store: OLD, secret: SECRET }), both);
  check(!(await loadAway(env, true))[OLD] && !isAway(OLD), "and comes back when its seller returns");
  // Without D1 the old list still works.
  const kv2 = new Map(), env2 = { MEMBERS: { get: async (k, o) => { const v = kv2.get(k); return v === undefined ? null : o && o.type === "json" ? JSON.parse(v) : v; }, put: async (k, v) => { kv2.set(k, String(v)); } } };
  await awaySet(env2, req({ store: A, secret: SECRET }), both);
  check((await loadAway(env2, true))[A]?.why === "closed", "no D1: kept in KV as before");
}
process.exit(fails ? 1 : 0);
