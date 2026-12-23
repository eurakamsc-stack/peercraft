// Visit statistics for each seller ("Stats" in the app), kept as daily totals in D1 (binding
// VISITS): shopviews(day, store, product, kind, source, n). Nothing about the person is kept:
// no address, no name, no cookie, only how many.
//   POST /api/shopview  {store, product, kind, from}   sent by the shop page (public/shop/index.html)
//        kind: "visit" (first look at a shop in this tab), "view" (a listing was opened),
//              "fav" / "unfav" (a listing was added to / removed from favourites)
//   POST /api/shopstats {store, secret, days} -> { days: [{day, visits, views}], products: {id: {views, favs}}, sources: [{k, n}] }
//        "days" covers the period and the one before it; signed with the shop's move secret.
import { sourceOf, isPerson, dayOf } from "./visits.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const KINDS = ["visit", "view", "fav", "unfav"];
const LIST_MS = 60_000;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const statsPreflight = () => new Response(null, { headers: cors });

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
  const product = b.kind === "visit" ? "" : String(b.product || "");
  const store = b.kind === "visit" ? String(b.store || "") : shopOf.get(product);
  if (!store || !all.has(store)) return none();
  // Known places by name, every other site as "other".
  const from = b.kind === "visit" ? sourceOf(b.from) : "", source = from.includes(".") ? "other" : from;
  await env.VISITS.prepare("INSERT INTO shopviews (day, store, product, kind, source, n) VALUES (?1, ?2, ?3, ?4, ?5, 1) ON CONFLICT DO UPDATE SET n = n + 1")
    .bind(dayOf(Date.now()), store, product, b.kind, source).run();
  return none();
}

export async function shopStats(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  if (!env.VISITS) return json({ days: [], products: {}, sources: [] });
  const n = [7, 30, 365].includes(b.days) ? b.days : 30;
  const back = d => dayOf(Date.now() - d * 86400_000);
  const q = (sql, ...v) => env.VISITS.prepare(sql).bind(b.store, ...v);
  const [d, v, f, s] = await env.VISITS.batch([
    q("SELECT day, kind, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind IN ('visit', 'view') GROUP BY day, kind", back(2 * n - 1)),
    q("SELECT product, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind = 'view' GROUP BY product", back(n - 1)),
    q("SELECT product, SUM(CASE kind WHEN 'fav' THEN n ELSE -n END) AS n FROM shopviews WHERE store = ?1 AND kind IN ('fav', 'unfav') GROUP BY product"),
    q("SELECT source AS k, SUM(n) AS n FROM shopviews WHERE store = ?1 AND day >= ?2 AND kind = 'visit' GROUP BY source ORDER BY n DESC", back(n - 1))]);
  const days = {}, products = {};
  for (const r of d.results) (days[r.day] ??= { day: r.day, visits: 0, views: 0 })[r.kind === "visit" ? "visits" : "views"] = r.n;
  const of = id => (products[id] ??= { views: 0, favs: 0 });
  for (const r of v.results) of(r.product).views = r.n;
  for (const r of f.results) if (r.n > 0) of(r.product).favs = r.n;
  return json({ days: Object.values(days).sort((x, y) => (x.day < y.day ? -1 : 1)), products, sources: s.results });
}

/** The counts follow a shop that was put back with new ids (shopmove.js). Safe to run twice. */
export async function carryStats(env, oldStore, newStore, pairs) {
  if (!env.VISITS) return;
  const one = env.VISITS.prepare("UPDATE OR IGNORE shopviews SET store = ?1, product = ?2 WHERE store = ?3 AND product = ?4");
  await env.VISITS.batch([one.bind(newStore, "", oldStore, ""), ...pairs.map(([o, n]) => one.bind(newStore, n, oldStore, o))]);
}
