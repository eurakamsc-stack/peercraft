// Moving a shop to a new computer when the old one is lost.
// A shop is tied to the key of the computer that made it. If that computer breaks, the
// seller restores a backup on a new computer, which makes a NEW shop. This lets the new
// shop take the old one's place: the old shop is hidden (site and apps) and its web
// membership moves over.
//
// Proof: when a shop starts, the app makes a random secret, keeps it (and puts it in
// every backup), puts its SHA-256 on the network as a "shop-key" note about the shop (signed by
// the shop's own key, see provenKey in shoplook.js) and registers the same hash here:
//   POST /api/shop/key   { store, hash }          -> KV shopkey:<store> = hash, once the network shows it
//   POST /api/shop/move  { old, new, secret }     -> a move request; the owner approves it
//                                                    (owner page), seeing whether the secret matches
//   GET  /api/shop/moved                          -> { moved: { old: new } } (apps hide old shops)
//   POST /api/shop/carry  { old, new, secret, products: { old: new } } -> a big app update started a
//                                                    fresh network and the app put the shop back there:
//                                                    done at once when the secret matches (see shopCarry)
//   GET  /api/shop/items-from                     -> { from: { new product: [old products] } } (same network: apps show their reviews too)
//   GET  /api/shop/carried/<product>              -> { to } (old listing links keep working)
//   GET/POST /api/owner/moves                     -> requests; POST { old, new, ok } (Bearer OWNER_KEY)
// The owner approves each move, so nobody can hide someone else's shop by registering first.
// KV (binding MEMBERS): "carried" = { old product: new product }, "pub:before" = { old product: its shop }, "itemfrom" = { new product: [old product, its shop] } (same network only), shopkey:<store>, "moved" = { old: new }, "moverequests" = [{ old, new, match, at, oldName, newName, status }].
import { loadMembers } from "./members.js";
import { send } from "./mail.js";
import { carryStats } from "./shopstats.js";
import { lookImages, provenKey } from "./shoplook.js";
import { carryGuard } from "./guard.js";
import { loadAway } from "./away.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const HEX = /^[0-9a-f]{64}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const movePreflight = () => new Response(null, { headers: cors });

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function movedMap(env) {
  const v = env.MEMBERS ? await env.MEMBERS.get("moved", { type: "json" }) : null;
  return v && typeof v === "object" ? v : {};
}
async function body(request) { try { return await request.json(); } catch { return null; } }

export async function shopKey(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "") || !HEX.test(b.hash || "")) return json({ error: "bad request" }, 400);
  const k = "shopkey:" + b.store;
  let [have, proof] = await Promise.all([env.MEMBERS.get(k), provenKey(env, b.store)]);
  if (proof !== b.hash) proof = await provenKey(env, b.store, true);
  if (proof) {
    if (proof !== have) await env.MEMBERS.put(k, proof);
    return json({ ok: proof === b.hash });
  }
  if (have) return json({ ok: have === b.hash });
  // Nothing on the network yet: the app writes its "shop-key" note and asks again later.
  return json({ error: "not proven yet" }, 409);
}

export async function shopMove(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.old || "") || !ID.test(b.new || "") || b.old === b.new || typeof b.secret !== "string" || b.secret.length < 20)
    return json({ error: "bad request" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const rk = "rl:move:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
  if (n >= 10) return json({ error: "slow" }, 429);
  await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  const want = await env.MEMBERS.get("shopkey:" + b.old);
  const match = !!want && want === (await sha(b.secret));
  const st = await storeExists(b.new);
  if (!st) return json({ error: "unknown shop" }, 404);
  const old = await storeExists(b.old);
  const list = await requests(env);
  if (list.some(x => x.old === b.old && x.new === b.new && x.status === "new")) return json({ ok: true, pending: true });
  list.push({ old: b.old, new: b.new, match, at: Date.now(), oldName: (old && old.name) || "", newName: st.name || "", status: "new" });
  await env.MEMBERS.put("moverequests", JSON.stringify(list.slice(-500)));
  if (env.OWNER_EMAIL && env.RESEND_API_KEY) {
    try {
      await send(env, env.OWNER_EMAIL, `Dükkân taşıma isteği: ${st.name || b.new}`,
        `<p>Bir satıcı dükkânını yeni bilgisayara taşımak istiyor.</p><p>Yeni dükkân: <b>${esc(st.name || "")}</b><br>Eski dükkân: <b>${esc((old && old.name) || b.old)}</b><br>Yedekteki gizli anahtar ${match ? "<b style='color:#167a3a'>tutuyor ✓</b>" : "<b style='color:#b91c1c'>tutmuyor ✗</b>"}</p><p><a href="https://peer-craft.com/owner/">Yönetim sayfasında onayla</a></p>`);
    } catch (e) {}
  }
  return json({ ok: true, pending: true });
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function requests(env) {
  const v = await env.MEMBERS.get("moverequests", { type: "json" });
  return Array.isArray(v) ? v : [];
}

async function doMove(env, oldId, newId, keepLinks = false) {
  const moved = await movedMap(env);
  moved[oldId] = newId;
  // A shop moved before points to the newest one too.
  for (const [o, to] of Object.entries(moved)) if (to === oldId) moved[o] = newId;
  await env.MEMBERS.put("moved", JSON.stringify(moved));
  // The web membership (trial start, payments) goes with the shop.
  const m = await loadMembers(env);
  const rec = m.stores[oldId];
  if (rec) {
    const cur = m.stores[newId];
    m.stores[newId] = { ...rec, ...(cur && cur.name ? { name: cur.name } : {}), first: Math.min(rec.first || Date.now(), cur?.first || Date.now()) };
    delete m.stores[newId].moved_to;
    rec.moved_to = newId;
    for (const [sub, id] of Object.entries(m.subs || {})) if (id === oldId) m.subs[sub] = newId;
    await env.MEMBERS.put("members", JSON.stringify(m));
  }
  // The shop's look (colours, banners) goes too, unless the new shop already has one.
  // Listing links are dropped: listings get new ids in the new shop.
  const look = await env.MEMBERS.get("look:" + oldId, { type: "json" });
  if (look && !(await env.MEMBERS.get("look:" + newId))) {
    for (const im of lookImages(look)) {
      const { value, metadata } = await env.MEMBERS.getWithMetadata("lookimg:" + oldId + ":" + im.id, { type: "arrayBuffer" });
      if (value) await env.MEMBERS.put("lookimg:" + newId + ":" + im.id, value, { metadata });
      if (!keepLinks && im.link && im.link.startsWith("p:")) im.link = "";
    }
    if (!keepLinks && look.featured) look.featured.items = (look.featured.items || []).filter(x => !x.startsWith("p:"));
    await env.MEMBERS.put("look:" + newId, JSON.stringify(look));
  }
}

// A big app update starts a fresh network; the seller's app then puts the shop and its listings
// back by itself, with new ids. Nobody has to approve this one: the old shop registered its
// secret while it was online, the same secret signs the request, and the old shop is no longer
// on the network. Everything the site keeps for the shop follows it: plan, look, card payments,
// order e-mails, listing details, sales, waiting lists and old links.
// The same call serves a shop restored from a full backup on the SAME network (a browser shop taken to
// the app, a new computer): the app keeps asking, and it goes through once the seller has closed the old
// shop ("Close my shop", away.js), or the owner approved the move request. The app sends up to
// CARRY_MAX listings a time and repeats a call that failed, so every step can run twice.
export const CARRY_MAX = 100;
export async function shopCarry(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  const pairs = b && b.products && typeof b.products === "object" && !Array.isArray(b.products) ? Object.entries(b.products) : null;
  if (!b || !ID.test(b.old || "") || !ID.test(b.new || "") || b.old === b.new || typeof b.secret !== "string" || b.secret.length < 20
    || !pairs || pairs.length > CARRY_MAX || pairs.some(([o, n]) => !ID.test(o) || typeof n !== "string" || !ID.test(n) || o === n))
    return json({ error: "bad request" }, 400);
  const KV = env.MEMBERS, hash = await sha(b.secret);
  if ((await KV.get("shopkey:" + b.old)) !== hash) return json({ error: "not your shop" }, 403);
  const moved = await movedMap(env);
  if (moved[b.old] !== b.new) {
    if (moved[b.old]) return json({ error: "already moved" }, 409);
    if (!(await storeExists(b.new))) return json({ error: "unknown shop" }, 404); // not seen yet: the app asks again
    if ((await loadAway(env, true))[b.old]?.why !== "closed" && (await storeExists(b.old))) return json({ error: "still open" }, 409);
    const have = await KV.get("shopkey:" + b.new);
    if (have && have !== hash) return json({ error: "not your shop" }, 403);
    if (!have) await KV.put("shopkey:" + b.new, hash);
    await follow(KV, b.old, b.new);
    await doMove(env, b.old, b.new, true); // last: marks the shop as moved
  } else await follow(KV, b.old, b.new); // the owner approved the move by hand: these still have to come
  if (pairs.length) await carryListings(env, b.old, b.new, pairs);
  // The site's safety check already looked at these words and photos on the old network.
  await carryGuard(env, b.old, b.new, pairs).catch(() => {});
  await carryStats(env, b.old, b.new, pairs).catch(() => {}); // only counts: never holds up the move
  return json({ ok: true });
}
// Card payments and order e-mails.
async function follow(KV, from, to) {
  for (const k of ["stripeacct:", "notify:"]) {
    const v = await KV.get(k + from);
    if (v && !(await KV.get(k + to))) await KV.put(k + to, v);
  }
}
async function carryListings(env, oldStore, newStore, pairs) {
  const KV = env.MEMBERS, map = Object.fromEntries(pairs);
  const [sales, index, carried, before] = await Promise.all(["itemsales", "attrs:index", "carried", "pub:before"].map(async k => (await KV.get(k, { type: "json" })) || {}));
  // A move on the same network: the old listings are in today's product list.
  // The public list leaves moved shops out, so "itemfrom" from an earlier try counts as well.
  const here = (await KV.get("itemfrom", { type: "json" })) || {}, was = new Set(Object.values(here).map(x => x[0]));
  let h = false;
  try {
    for (const p of JSON.parse((await KV.get("pub:list", { type: "json" })).body)) if (p?.store?.id === oldStore) before[p.id] = oldStore;
    for (const [o, n] of pairs) if (before[o] === oldStore && !here[n] && !was.has(o)) { here[n] = [o, oldStore]; was.add(o); h = true; }
  } catch {}
  if (h) await KV.put("itemfrom", JSON.stringify(here));
  let s = false, i = false;
  for (const [o, n] of pairs) {
    // Only what belongs to this shop: ids come from the app.
    if (sales[o] && sales[o].s === oldStore) { sales[n] = { ...sales[o], s: newStore }; delete sales[o]; s = true; }
    if (index[o] && index[o].s === oldStore) { index[n] = { ...index[o], s: newStore }; delete index[o]; i = true; }
    const a = await KV.get("attr:" + o, { type: "json" });
    if (a && a.store === oldStore && !(await KV.get("attr:" + n))) await KV.put("attr:" + n, JSON.stringify({ ...a, store: newStore }));
    if (before[o] !== oldStore) continue; // "pub:before": the shop each listing was in (worker.js)
    const wait = await KV.get("restock:" + o);
    if (wait) { await KV.put("restock:" + n, wait, { expirationTtl: 180 * 86400 }); await KV.delete("restock:" + o); }
    if (!carried[o]) carried[o] = n;
  }
  if (s) await KV.put("itemsales", JSON.stringify(sales));
  if (i) await KV.put("attrs:index", JSON.stringify(index));
  await KV.put("carried", JSON.stringify(carried));
  const look = await KV.get("look:" + newStore, { type: "json" });
  if (look) {
    const link = l => (typeof l === "string" && l.startsWith("p:") && map[l.slice(2)] ? "p:" + map[l.slice(2)] : l), before = JSON.stringify(look);
    for (const im of look.banner?.images || []) im.link = link(im.link);
    if (look.featured) look.featured.items = (look.featured.items || []).map(link);
    if (JSON.stringify(look) !== before) await KV.put("look:" + newStore, JSON.stringify(look));
  }
}
// Reviews after a move on the same network. Nothing is copied: the buyers' own signed reviews stay on
// the old listing and are shown with the new one too. It can't be used to fake or to harm: the old shop's
// secret proved the move, a listing of another shop is never joined (the new listing must be in the shop
// the old one moved to), and each old listing counts once.
/** [old listing, older listing, ...] for a listing now in `store`. */
function olderItems(from, moved, id, store) {
  const end = s => { for (let i = 0; i < 20 && moved[s]; i++) s = moved[s]; return s; };
  const out = [];
  for (let at = id; from[at] && out.length < 10 && !out.includes(from[at][0]); at = from[at][0]) {
    if (from[at][1] === store || end(from[at][1]) !== store) break;
    out.push(from[at][0]);
  }
  return out;
}
const itemFrom = async env => (env.MEMBERS && (await env.MEMBERS.get("itemfrom", { type: "json" }))) || null;
/** The listing list, before moved shops are taken out: new listings take on the old ones' stars. */
export async function addOldRatings(env, list, moved) {
  const from = await itemFrom(env);
  if (!from) return list;
  const by = new Map(list.filter(p => p?.id).map(p => [p.id, { n: p.rating_count || 0, sum: (p.rating_avg || 0) * (p.rating_count || 0) }]));
  for (const p of list) {
    if (!p?.store || !from[p.id]) continue;
    const all = [p.id, ...olderItems(from, moved, p.id, p.store.id)].map(i => by.get(i)).filter(Boolean), n = all.reduce((a, x) => a + x.n, 0);
    if (n > (p.rating_count || 0)) { p.rating_count = n; p.rating_avg = all.reduce((a, x) => a + x.sum, 0) / n; }
  }
  return list;
}
/** web_get_product's answer with the reviews its older listings got. `ask(id)`: the node's answer for a listing. */
export async function addOldReviews(env, page, ask) {
  const from = page?.product?.store && Array.isArray(page.reviews) ? await itemFrom(env) : null;
  if (!from || !from[page.product.id]) return page;
  for (const id of olderItems(from, await movedMap(env), page.product.id, page.product.store.id)) {
    const old = await ask(id).catch(() => null);
    if (old && Array.isArray(old.reviews)) page.reviews.push(...old.reviews);
  }
  page.reviews.sort((a, b) => b.created_at - a.created_at);
  const n = page.reviews.length;
  if (n) { page.product.rating_count = n; page.product.rating_avg = page.reviews.reduce((a, r) => a + r.rating, 0) / n; }
  return page;
}
export async function shopItemsFrom(env) {
  const from = await itemFrom(env), out = {};
  if (from) {
    const moved = await movedMap(env);
    let list = []; try { list = JSON.parse((await env.MEMBERS.get("pub:list", { type: "json" })).body); } catch {}
    for (const p of list) if (p?.store && from[p.id]) { const o = olderItems(from, moved, p.id, p.store.id); if (o.length) out[p.id] = o; }
  }
  return new Response(JSON.stringify({ from: out }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600", ...cors } });
}
/** Hourly: shops that moved before carryGuard existed, or whose listings the check met first. */
export async function carryGuardAll(env) {
  const moved = await movedMap(env);
  if (!Object.keys(moved).length) return 0;
  const pairs = Object.entries((await env.MEMBERS.get("carried", { type: "json" })) || {});
  let n = 0;
  for (const [o, to] of Object.entries(moved)) n += await carryGuard(env, o, to, pairs);
  return n;
}
/** Where a listing went, following more than one big update; "" when it was never carried. */
export async function carriedTo(env, id) {
  if (!env.MEMBERS || !ID.test(id || "")) return "";
  const m = (await env.MEMBERS.get("carried", { type: "json" })) || {};
  let to = "";
  for (let at = id, n = 0; m[at] && n < 20; n++) to = at = m[at];
  return to;
}
export const shopCarried = async (env, id) => json({ to: await carriedTo(env, id) });

export async function ownerMoves(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const list = await requests(env);
  if (request.method === "POST") {
    const b = await body(request);
    const r = b && list.find(x => x.old === b.old && x.new === b.new && x.status === "new");
    if (!r) return json({ error: "unknown" }, 404);
    r.status = b.ok ? "done" : "rejected";
    if (b.ok) await doMove(env, r.old, r.new);
    await env.MEMBERS.put("moverequests", JSON.stringify(list));
  }
  return json({ requests: list });
}

export async function shopMoved(env) {
  return json({ moved: await movedMap(env) });
}

// Sales a shop made on older networks (web/deploy/carry-proofs.py writes /carry/<version>/sales.json
// at each big release: { old shop: items sold }). A shop that came here through moves gets the
// sales of every shop in its chain, so "N sales" keeps counting after a big update.
export const CARRIED_SALES = ["0.9"];
let carriedCache = { at: 0, of: null };
async function carriedSalesMap(env) {
  if (carriedCache.of && Date.now() - carriedCache.at < 600_000) return carriedCache.of;
  const all = {};
  for (const v of CARRIED_SALES) {
    try {
      const r = env.ASSETS && await env.ASSETS.fetch(new Request(`https://peer-craft.com/carry/${v}/sales.json`));
      const j = r && r.ok ? await r.json() : {};
      for (const [k, n] of Object.entries(j || {})) if (ID.test(k) && Number.isInteger(n) && n > 0) all[k] = (all[k] || 0) + n;
    } catch {}
  }
  carriedCache = { at: Date.now(), of: all };
  return all;
}
// `live(shop)`: what the node counts today for a shop that moved here on this same network.
export async function carriedSales(env, id, live) {
  const sales = await carriedSalesMap(env), moved = await movedMap(env);
  let n = 0;
  if (live) {
    const from = await itemFrom(env), end = s => { for (let i = 0; i < 20 && moved[s]; i++) s = moved[s]; return s; };
    for (const old of new Set(Object.values(from || {}).map(x => x[1]))) if (old !== id && end(old) === id) n += Number((await live(old).catch(() => null))?.sales) || 0;
  }
  for (const [old, count] of Object.entries(sales)) {
    // Follow old -> new -> newer, at most a few steps, and count it when the chain ends at this shop.
    let at = old;
    for (let i = 0; i < 10 && moved[at]; i++) at = moved[at];
    if (at === id && old !== id) n += count;
  }
  return n;
}
// GET /api/shop/carried-sales/<shop> -> { sales } (the app adds it to its own count).
export async function carriedSalesInfo(env, id, live) {
  if (!ID.test(id || "")) return json({ error: "bad id" }, 400);
  return new Response(JSON.stringify({ sales: await carriedSales(env, id, live) }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=600", ...cors } });
}
