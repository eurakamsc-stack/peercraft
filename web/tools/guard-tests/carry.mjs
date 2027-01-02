// A shop moved to a new network (big update) keeps what the safety check decided on the old one:
// same words and photos are shown at once, without the AI; edited ones are checked again; hidden
// ones stay hidden. Run: node carry.mjs
import { fakeD1 } from "./d1.mjs";
crypto.subtle.timingSafeEqual = (a, b) => a.every((x, i) => x === b[i]);
globalThis.caches = { default: { match: async () => null, put: async () => {}, delete: async () => {} } };
const G = await import("../../src/guard.js");
const M = await import("../../src/shopmove.js");
const kv = new Map(); let aiDown = false, aiCalls = 0;
const env = { GUARD_MODE: "1", OWNER_KEY: "k", GUARD_AI: "1", GUARD_AI_PER_RUN: "50", VISITS: fakeD1(), MEMBERS: {
  get: async (k, o) => { const v = kv.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; },
  put: async (k, v) => { kv.set(k, v); }, delete: async k => { kv.delete(k); } },
  AI: { run: async () => { if (aiDown) throw new Error("down"); aiCalls++; return { response: '{"bad":[]}' }; } } };
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const id = (c, i) => "uhCkk" + (c + String(i)).padEnd(48, "x");
const OLD = id("S", 0), NEW = id("T", 0), OTHER = id("U", 0);
let list = [];
// A photo is the same bytes on both networks: the fake node draws it from the listing's title.
const node = async (fn, x) => {
  if (fn === "web_product_photo") { const p = list.find(q => q.id === x.id); return p ? "data:image/jpeg;base64,QQ" + Buffer.from(p.title + x.n).toString("base64") : null; }
  return fn === "web_store_banner" ? "" : null;
};
const shop = sid => ({ id: sid, name: "Stones", description: "Handmade necklaces.", has_banner: false });
const item = (sid, i, title, extra = {}) => ({ id: id(sid === OLD ? "A" : sid === NEW ? "B" : "C", i), store: shop(sid), title, description: "Natural stone.", tags: [], photos: 3, videos: 0, category: "jewelry", updated_at: (sid === OLD ? 1000 : 9000) + i, ...extra });
const put = () => kv.set("pub:list", JSON.stringify({ dna: "d", at: Date.now(), body: JSON.stringify(list) }));
const run = async n => { for (let i = 0; i < n; i++) await G.guardScan(env, node); };
const shown = async () => new Set((await G.guardList(env, JSON.parse(JSON.stringify(list)))).map(p => p.id));
const titles = ["Rose quartz necklace", "Larimar bracelet", "Amethyst ring", "Lapis earrings"];

// Old network: a running site, then a new shop whose listings are checked by the AI.
list = [item(OTHER, 0, "Old thing")]; put(); await run(1);
list.push(...titles.map((t, i) => item(OLD, i, t))); put(); await run(3);
let g = await G.loadGuard(env, true);
ok(titles.every((_, i) => g.items[id("A", i)]?.s === "ok" && g.items[id("A", i)].pall), "old network: 4 listings checked by the AI");
// The owner hides one of them.
await G.ownerGuard(env, new Request("https://x/api/owner/guard", { method: "POST", headers: { authorization: "Bearer k", "content-type": "application/json" }, body: JSON.stringify({ kind: "item", id: id("A", 3), action: "block" }) }), node);
g = await G.loadGuard(env, true);
ok(g.items[id("A", 3)].s === "block", "owner hid one old listing");

// Big update: the shop comes back with new ids. Listing 2 was edited. The AI is down (as on Dec 30),
// and the check meets the new listings before the app's move request arrives.
list = [item(OTHER, 0, "Old thing"), ...titles.map((t, i) => item(NEW, i, i === 2 ? t + " in silver" : t))]; put();
aiDown = true; await run(2);
g = await G.loadGuard(env, true);
ok(g.shops[NEW]?.s === "check" && g.items[id("B", 0)]?.s === "check", "before the move request: new shop and listings held (the Dec 30 case)");
ok((await shown()).size === 1, "before the move request: only the other shop's listing on the site");

const pairs = titles.map((_, i) => [id("A", i), id("B", i)]);
kv.set("moved", JSON.stringify({ [OLD]: NEW }));
kv.set("carried", JSON.stringify(Object.fromEntries(pairs)));
const n = await M.carryGuardAll(env);
ok(n === 5, "checks carried for the shop and 4 listings: " + n);
let s = await shown();
ok(s.has(id("B", 0)) && s.has(id("B", 1)), "unchanged listings shown at once, AI still down");
ok(s.has(id("B", 2)), "edited listing (clean words, photos all checked before) shown too; checked again later");
ok(!s.has(id("B", 3)), "listing the owner hid stays hidden");
ok((await M.carryGuardAll(env)) === 0, "running it again changes nothing");

// AI back: the unchanged listings need no AI call (same photo hashes), only the edited one.
aiDown = false; aiCalls = 0; await run(3);
s = await shown();
ok(s.has(id("B", 0)) && s.has(id("B", 1)) && s.has(id("B", 2)) && !s.has(id("B", 3)), "after the next runs: edited one checked and shown, hidden one still hidden");
g = await G.loadGuard(env, true);
ok(g.items[id("B", 0)].u === 9000 && !g.items[id("B", 0)].todo, "edit time filled in from the new listing");
ok(aiCalls > 0 && aiCalls <= 4, "AI asked only about the edited listing (" + aiCalls + " calls, its 3 photos + text)");

// A scan that started before the move request must not undo the carried checks (journal replay).
const g2 = { items: { x: { s: "check", by: "auto", at: 1 } }, shops: {}, reports: [] };
G.replay(g2, [{ bag: "items", id: "x", rec: JSON.stringify({ s: "ok", by: "auto", fp2: "2.a", carried: "y", at: 2 }) }]);
ok(g2.items.x.s === "ok", "carried check wins over a same-time check");
const g3 = { items: { x: { s: "check", by: "auto", at: 5 } }, shops: {}, reports: [] };
G.replay(g3, [{ bag: "items", id: "x", rec: JSON.stringify({ s: "ok", by: "auto", fp2: "2.a", carried: "y", at: 2 }) }]);
ok(g3.items.x.s === "check", "a later check is not undone by an old carried one");

// Same network: a browser shop restored in the app. Waits while the old shop is open; once the seller
// closed it, links, card payments and order e-mails follow. Nobody without the secret can do it.
{
  const A = id("V", 0), B = id("W", 0), secret = "s".repeat(64), la = id("E", 1), lb = id("F", 1), other = id("C", 0);
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))).toString("hex");
  kv.set("shopkey:" + A, hash); kv.set("stripeacct:" + A, "acct"); kv.set("notify:" + A, '{"email":"x"}');
  kv.set("pub:list", JSON.stringify({ dna: "d", at: 1, body: JSON.stringify([{ id: la, store: { id: A } }, { id: other, store: { id: OTHER } }]) }));
  const ask = async (sec = secret) => { const r = await M.shopCarry(env, new Request("https://x/", { method: "POST", body: JSON.stringify({ old: A, new: B, secret: sec, products: { [la]: lb, [other]: lb } }) }), async () => ({ id: 1 })); return [r.status, await r.json()]; };
  let r = await ask(); ok(r[0] === 409 && r[1].error === "still open" && !kv.has("stripeacct:" + B), "same network: waits while the old shop is open");
  const Aw = await import("../../src/away.js");
  await Aw.awaySet(env, new Request("https://x/", { method: "POST", body: JSON.stringify({ store: A, secret }) }), async () => true);
  ok((await ask("t".repeat(64)))[0] === 403, "another secret is refused, also for a closed shop");
  r = await ask(); ok(r[0] === 200 && kv.get("stripeacct:" + B) === "acct" && kv.has("notify:" + B) && JSON.parse(kv.get("moved"))[A] === B, "closed: the new shop takes its place");
  // Reviews and sales: shown with the new listing, never with somebody else's.
  const body = [{ id: la, store: { id: A }, rating_count: 2, rating_avg: 5 }, { id: lb, store: { id: B }, rating_count: 2, rating_avg: 3 }];
  const mv = JSON.parse(kv.get("moved")), rated = await M.addOldRatings(env, structuredClone(body), mv);
  ok(rated[1].rating_count === 4 && rated[1].rating_avg === 4, "stars of the old listing count for the new one");
  const page = store => ({ product: { id: lb, store: { id: store } }, reviews: [{ rating: 3, created_at: 5 }] }), asked = async id => id === la ? { reviews: [{ rating: 5, created_at: 9 }] } : null;
  const pg = await M.addOldReviews(env, page(B), asked); ok(pg.reviews.length === 2 && pg.reviews[0].rating === 5 && pg.product.rating_count === 2, "old reviews shown with the new listing");
  ok((await M.addOldReviews(env, page(OTHER), asked)).reviews.length === 1, "a listing of another shop never gets them");
  ok((await M.carriedSales(env, B, async s => s === A ? { sales: 7 } : null)) === 7 && (await M.carriedSales(env, OTHER, async () => ({ sales: 7 }))) === 0, "sales of the old shop count for the new one only");
  ok(JSON.parse(kv.get("carried"))[la] === lb && !JSON.parse(kv.get("carried"))[other], "old listing links follow, only this shop's own");
}
