// Visit statistics for each seller ("Stats" in the app), kept as daily totals in D1 (binding
// VISITS): shopviews(day, store, product, kind, source, n). Nothing about the person is kept:
// no address, no name, no cookie, only how many.
//   POST /api/shopview  {store, product, kind, from, q}   sent by the shop page (public/shop/index.html)
//        kind: "visit" (first look at a shop in this tab), "view" (a listing was opened),
//              "fav" / "unfav" (a listing was added to / removed from favourites),
//              "follow" / "unfollow" (the whole shop was)
//        q: with "view", the words the visitor had searched for; kept as its own daily count (kind "word")
//   GET  /api/shophearts?store=… -> { n }   open to everyone: hearts on the shop and its listings, shown on the shop page
//   POST /api/shopstats {store, secret, days} -> { days: [{day, visits, views}], products: {id: {views, favs}}, sources: [{k, n}], words: [{k, n}] }
//        "days" covers the period and the one before it; signed with the shop's move secret.
import { sourceOf, isPerson, dayOf } from "./visits.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const OF_SHOP = ["visit", "follow", "unfollow"];
const KINDS = [...OF_SHOP, "view", "fav", "unfav"];
const LIST_MS = 60_000;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const statsPreflight = () => new Response(null, { headers: cors });

/** Searched words, ready to count; "" for anything that could be about a person (an e-mail, a phone or order number, a link). */
export function cleanWords(q) {
  const s = String(q || "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
  return s.length < 2 || s.length > 40 || /[@<>]|https?:|www\.|\d[\d\s().-]{5,}\d/.test(s) ? "" : s;
}

// Which shop each listing is in, from the kept product list (KV "pub:list"), re-read once a minute.
let known = { at: 0, shopOf: new Map(), shops: new Set() };
async function shops(env) {
  if (Date.now() - known.at < LIST_MS) return known;
  const kept = await env.MEMBERS.get("pub:list", { type: "json" });
  let items = []; try { items = JSON.parse(kept.body); } catch {}
  const shopOf = new Map((Array.isArray(items) ? items : []).filter(p => p && p.id && p.store && p.store.id).map(p => [p.id, p.store.id]));
  known = { at: Date.now(), shopOf, shops: new Set(shopOf.values()) };
  return known;
}

export async function noteShopView(env, request) {
  const none = () => new Response(null, { status: 204 });
  if (!env.VISITS || !env.MEMBERS || !isPerson(request)) return none();
  const text = await request.text();
  let b; try { b = text.length <= 1000 ? JSON.parse(text) : null; } catch {}
  if (!b || typeof b !== "object" || !KINDS.includes(b.kind)) return none();
  // Only shops and listings that exist: made-up ids cannot fill the table.
  const { shopOf, shops: all } = await shops(env);
  // Hearts are shown to everyone: one visitor can't push the number up quickly.
  if (b.kind !== "visit" && b.kind !== "view" && env.ANON_POST) {
    const ok = await env.ANON_POST.limit({ key: "heart|" + (request.headers.get("cf-connecting-ip") || "") }).then(r => r.success, () => true);
    if (!ok) return none();
  }
  const ofShop = OF_SHOP.includes(b.kind), product = ofShop ? "" : String(b.product || "");
  const store = ofShop ? String(b.store || "") : shopOf.get(product);
  if (!store || !all.has(store)) return none();
  // Known places by name, every other site as "other".
  const from = b.kind === "visit" ? sourceOf(b.from) : "", source = from.includes(".") ? "other" : from;
  await env.VISITS.prepare("INSERT INTO shopviews (day, store, product, kind, source, n) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT DO UPDATE SET n = n + 1")
    .bind(dayOf(Date.now()), store, product, b.kind, source).run();
  const words = b.kind === "view" ? cleanWords(b.q) : "";
  // Free text: one visitor can't fill a seller's list with it.
  if (words && (!env.ANON_POST || await env.ANON_POST.limit({ key: "word|" + (request.headers.get("cf-connecting-ip") || "") }).then(r => r.success, () => false))) {
    await env.VISITS.prepare("INSERT INTO shopviews (day, store, product, kind, source, n) VALUES (?1, ?2, '', 'word', ?3, 1) ON CONFLICT DO UPDATE SET n = n + 1")
      .bind(dayOf(Date.now()), store, words).run();
  }
  return none();
}

/** How many hearts a shop has: people who follow it plus hearts on its listings. */
export async function shopHearts(env, url) {
  const store = url.searchParams.get("store") || "";
  if (!ID.test(store)) return json({ error: "bad request" }, 400);
  const r = env.VISITS && await env.VISITS.prepare("SELECT product, SUM(CASE WHEN kind IN ('fav', 'follow') THEN n ELSE -n END) AS n FROM shopviews WHERE store = ?1 AND kind IN ('fav', 'unfav', 'follow', 'unfollow') GROUP BY product").bind(store).all();
  // Never below zero for one listing: an old heart taken back may be older than the counting.
  const out = json({ n: ((r && r.results) || []).reduce((a, x) => a + Math.max(0, x.n), 0) });
  out.headers.set("cache-control", "public, max-age=60");
  return out;
}

export async function shopStats(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  if (!env.VISITS) return json({ days: [], products: {}, sources: [], words: [] });
  const n = [7, 30, 365].includes(b.days) ? b.days : 30;
  const back = d => dayOf(Date.now() - d * 86400_000);
  const q = (sql, ...v) => env.VISITS.prepare(sql).bind(b.store, ...v);
  const [d, v, f, s, w] = await env.VISITS.batch([
    q("SELECT day, kind, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind IN ('visit', 'view') GROUP BY day, kind", back(2 * n - 1)),
    q("SELECT product, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind = 'view' GROUP BY product", back(n - 1)),
    q("SELECT product, SUM(CASE kind WHEN 'fav' THEN n ELSE -n END) AS n FROM shopviews WHERE store = ?1 AND kind IN ('fav', 'unfav') GROUP BY product"),
    q("SELECT source AS k, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind = 'visit' GROUP BY source ORDER BY n DESC", back(n - 1)),
    q("SELECT source AS k, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind = 'word' GROUP BY source ORDER BY n DESC, k LIMIT 20", back(n - 1))]);
  const days = {}, products = {};
  for (const r of d.results) (days[r.day] ??= { day: r.day, visits: 0, views: 0 })[r.kind === "visit" ? "visits" : "views"] = r.n;
  const of = id => (products[id] ??= { views: 0, favs: 0 });
  for (const r of v.results) of(r.product).views = r.n;
  for (const r of f.results) if (r.n > 0) of(r.product).favs = r.n;
  return json({ days: Object.values(days).sort((x, y) => (x.day < y.day ? -1 : 1)), products, sources: s.results, words: w.results });
}

/** The counts follow a shop that was put back with new ids (shopmove.js). Safe to run twice. */
export async function carryStats(env, oldStore, newStore, pairs) {
  if (!env.VISITS) return;
  const one = env.VISITS.prepare("UPDATE OR IGNORE shopviews SET store = ?1, product = ?2 WHERE store = ?3 AND product = ?4");
  await env.VISITS.batch([one.bind(newStore, "", oldStore, ""), ...pairs.map(([o, n]) => one.bind(newStore, n, oldStore, o))]);
}
