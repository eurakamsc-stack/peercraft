// A sale on chosen listings ("Put on sale" in the app's Listings page). The listing itself
// carries the lowered price (so orders check out as usual, no network change); the site only
// remembers the price before, to show it crossed out:
//   POST /api/itemsale {store, secret, items: [{id, pct, until, was, now}]}   pct 0 = sale over
//   GET  /api/itemsale  -> {idx: {product: {s: store, pct, until, was, now, wo?, no?}}}
// was/now = card price before/after; wo/no = the same for listings whose choices change
// the price (one entry per combination). The old price is only shown while the listing still costs exactly "now".
// Signed with the shop's move secret. One KV value: "itemsales".
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const PRICE = /^\d{1,9}(\.\d{1,2})?$/;
const KEY = "itemsales";
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const itemSalePreflight = () => new Response(null, { headers: cors });

function clean(x, store) {
  if (!PRICE.test(x.was || "") || !PRICE.test(x.now || "") || Number(x.now) >= Number(x.was)) return null;
  if (!Number.isInteger(x.pct) || x.pct < 1 || x.pct > 90) return null;
  const out = { s: store, pct: x.pct, until: Number.isFinite(x.until) && x.until > 0 ? Math.round(x.until) : 0, was: x.was, now: x.now };
  const list = v => Array.isArray(v) && v.length > 0 && v.length <= 1500 && v.every(p => p === "" || PRICE.test(p)); // "" = combination not sold
  if (list(x.wo) && list(x.no) && x.wo.length === x.no.length) { out.wo = x.wo; out.no = x.no; }
  return out;
}

export async function saveItemSale(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !Array.isArray(b.items) || !b.items.length || b.items.length > 1000) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const idx = (await env.MEMBERS.get(KEY, { type: "json" })) || {};
  let n = 0;
  for (const x of b.items) {
    if (!x || !ID.test(x.id || "") || (idx[x.id] && idx[x.id].s !== b.store)) continue;
    if (x.pct === 0) { delete idx[x.id]; n++; continue; }
    const v = clean(x, b.store);
    if (v) { idx[x.id] = v; n++; }
  }
  await env.MEMBERS.put(KEY, JSON.stringify(idx));
  return json({ ok: true, n });
}

export async function itemSales(env) {
  const idx = (env.MEMBERS && (await env.MEMBERS.get(KEY, { type: "json" }))) || {};
  const now = Date.now();
  return json({ idx: Object.fromEntries(Object.entries(idx).filter(([, v]) => !v.until || v.until > now)) });
}
