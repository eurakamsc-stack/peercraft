// Seller changes shown on the site at once (see ui/src/lib/fresh.ts).
// A save reaches our node through Holochain (up to a minute) and the site keeps public data
// for a while, so right after a save the app sends the new details here too:
//   POST /api/shop/fresh {store, secret, fields, banner?}            -> shop details
//   POST /api/shop/fresh {store, secret, product, fields}            -> one listing
//   POST /api/shop/fresh {store, secret, product, gone: true}        -> listing deleted (kept 1 h)
// They are kept for 15 minutes (KV "fresh:<store>:s" / "fresh:<store>:p:<id>", listed in
// "freshidx") and laid over
// whatever the node sends, and this Cloudflare location's copies are repainted right away.
// Signed with the shop's move secret, like the shop look.

const TTL = 900;
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const freshPreflight = () => new Response(null, { headers: cors });

const STORE_KEYS = { name: 200, description: 5000, logo: 400000, tagline: 200, location: 200, announcement: 5000, policies: 10000, pickup: 300, vacation_note: 400, currency: 10, free_ship_over: 40, gift_wrap_price: 40, more: 20000 };
const PRODUCT_KEYS = { title: 300, description: 20000, price_hot: 40, price_fiat: 40, category: 60, section: 80, shipping_fiat: 40, shipping_extra_fiat: 40, personalization: 1000, personalization_price: 40, more: 20000 };
const codes = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string" && /^[A-Z]{2}$/.test(x)).slice(0, 250);
function pick(f, texts, extra) {
  const out = {};
  if (!f || typeof f !== "object") return out;
  for (const [k, max] of Object.entries(texts)) if (typeof f[k] === "string") out[k] = f[k].slice(0, max);
  for (const [k, kind] of Object.entries(extra)) {
    const v = f[k];
    if (kind === "bool" && typeof v === "boolean") out[k] = v;
    if (kind === "num" && typeof v === "number" && isFinite(v)) out[k] = v;
    if (kind === "strs" && Array.isArray(v)) out[k] = v.filter(x => typeof x === "string").slice(0, k === "option_prices" ? 1500 : 60).map(x => x.slice(0, 80));
    if (kind === "rates" && Array.isArray(v)) out[k] = v.filter(r => r && typeof r.country === "string").slice(0, 250).map(r => ({ country: r.country.slice(0, 2), price: String(r.price ?? "").slice(0, 40), extra: String(r.extra ?? "").slice(0, 40) }));
    if (kind === "speeds" && Array.isArray(v)) out[k] = v.filter(r => r && typeof r.name === "string").slice(0, 20).map(r => ({ name: r.name.slice(0, 80), price: String(r.price ?? "").slice(0, 40), extra: String(r.extra ?? "").slice(0, 40), countries: codes(r.countries) }));
    if (kind === "sets" && Array.isArray(v)) out[k] = v.filter(r => r && Array.isArray(r.products)).slice(0, 50).map(r => ({ name: String(r.name ?? "").slice(0, 80), percent: Number(r.percent) || 0, products: r.products.filter(x => typeof x === "string" && ID.test(x)).slice(0, 20) }));
    if (kind === "countries" && Array.isArray(v)) out[k] = codes(v);
    if (kind === "nums" && Array.isArray(v)) out[k] = v.filter(x => typeof x === "number" && isFinite(x)).slice(0, 1500);
  }
  return out;
}
const storeFields = f => pick(f, STORE_KEYS, { sections: "strs", vacation: "bool", sale_percent: "num", sale_until: "num", has_banner: "bool", sale_from: "num", sale_countries: "countries", free_ship_countries: "countries", ship_upgrades: "speeds", sets: "sets" });
const productFields = f => pick(f, PRODUCT_KEYS, { featured: "bool", tags: "strs", ships_to: "strs", in_stock: "bool", personalization_required: "bool", option_prices: "strs", option_stock: "nums", price_on: "nums", stock_on: "nums", ship_rates: "rates" });

const enc = id => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(id)))).replace(/\+/g, "-").replace(/\//g, "_");

// Which "fresh:" keys exist, with when they run out: KV "freshidx" = {key: expiry ms}.
// The free Cloudflare plan allows only 1,000 KV list calls a day but 100,000 reads, and this
// is looked at on every node fetch (the 5-minute cron alone is 288 a day), so it is read
// from this one key instead of listing the "fresh:" keys.
const IDX = "freshidx";
const GONE_TTL = 3600;
async function noteFresh(env, key, ttl = TTL) {
  const now = Date.now(), idx = {};
  const had = (await env.MEMBERS.get(IDX, { type: "json" }).catch(() => null)) || {};
  for (const [k, until] of Object.entries(had)) if (until > now) idx[k] = until;
  idx[key] = now + ttl * 1000;
  const far = Math.max(...Object.values(idx));
  await env.MEMBERS.put(IDX, JSON.stringify(idx), { expirationTtl: Math.max(TTL, Math.ceil((far - now) / 1000)) });
}

/** All fresh changes now kept: {stores: {id: {fields, banner?}}, products: {"<store>:<listing>": fields}}.
 *  A listing's change is kept under the shop that sent it and applies only to that shop's own
 *  listing, so a note from another shop about the same listing id changes nothing and takes no room. */
async function loadFresh(env) {
  const out = { stores: {}, products: {} };
  if (!env.MEMBERS) return out;
  const now = Date.now();
  const idx = (await env.MEMBERS.get(IDX, { type: "json" }).catch(() => null)) || {};
  const keys = Object.keys(idx).filter(k => idx[k] > now && k.startsWith("fresh:")).slice(0, 200);
  if (!keys.length) return out;
  const vals = await Promise.all(keys.map(k => env.MEMBERS.get(k, { type: "json" }).catch(() => null)));
  keys.forEach((name, i) => {
    const v = vals[i];
    if (!v) return;
    const [, store, kind, id] = name.split(":");
    if (kind === "s") out.stores[store] = v;
    else if (kind === "p" && id) out.products[store + ":" + id] = v;
  });
  return out;
}

function patchStore(st, fr) {
  const s = fr.stores[st && st.id];
  if (s) Object.assign(st, s.fields);
  return st;
}
// The kept change for listing p, only when it came from p's own shop.
const mine = (fr, p) => (p && p.id && p.store && p.store.id && fr.products[p.store.id + ":" + p.id]) || null;
const goneOf = (fr, p) => !!(mine(fr, p) || {}).gone;
function patchList(list, fr) {
  list = list.filter(p => !goneOf(fr, p));
  for (const p of list) {
    if (!p) continue;
    const f = mine(fr, p);
    if (f) Object.assign(p, f);
    const s = p.store && fr.stores[p.store.id];
    if (s) { const logo = p.store.logo; Object.assign(p.store, s.fields); if (!logo) p.store.logo = ""; }
  }
  // slimList sends each logo once: keep it on the first item of each shop only.
  const seen = new Set();
  for (const p of list) { const st = p && p.store; if (!st || !st.logo) continue; if (seen.has(st.id)) st.logo = ""; else seen.add(st.id); }
  return list;
}

/** Lays the kept changes over a node answer (body text) for fn; returns the new text. */
export async function withFresh(env, fn, body, payloadId, fr) {
  if (!["web_list_products", "web_get_store", "web_store_banner", "web_get_product"].includes(fn)) return body;
  try {
    fr = fr || await loadFresh(env);
    if (!Object.keys(fr.stores).length && !Object.keys(fr.products).length) return body;
    const v = JSON.parse(body);
    if (fn === "web_list_products" && Array.isArray(v)) return JSON.stringify(patchList(v, fr));
    if (fn === "web_get_product" && v && v.product && goneOf(fr, v.product)) return "null";
    if (fn === "web_get_store" && v && v.id) return JSON.stringify(patchStore(v, fr));
    if (fn === "web_store_banner") { const s = fr.stores[payloadId]; return s && typeof s.banner === "string" ? JSON.stringify(s.banner) : body; }
    if (fn === "web_get_product" && v && v.product) {
      const f = mine(fr, v.product);
      if (f) Object.assign(v.product, f);
      patchStore(v.product.store, fr);
      return JSON.stringify(v);
    }
  } catch {}
  return body;
}

/** Lays the kept product list (KV "pub:list", at most a few minutes old) over an older copy of
 *  one listing or shop, so a city that has not been visited for a while does not show old prices.
 *  Returns the new text, or null when the list knows nothing about it. */
export function overlayFromList(fn, body, listBody, id) {
  try {
    const list = JSON.parse(listBody), v = JSON.parse(body);
    if (fn === "web_get_product" && v && v.product) {
      const p = list.find(x => x && x.id === id);
      if (!p) return null;
      Object.assign(v.product, productFields(p));
      if (v.product.store && p.store) { const { logo, ...st } = storeFields(p.store); Object.assign(v.product.store, st); }
      return JSON.stringify(v);
    }
    if (fn === "web_get_store" && v && v.id) {
      const p = list.find(x => x && x.store && x.store.id === id);
      if (!p) return null;
      const { logo, ...st } = storeFields(p.store);
      return JSON.stringify(Object.assign(v, st));
    }
  } catch {}
  return null;
}

// Every other Cloudflare location reads the list kept in KV when its own copy is old:
// put the change in there too, so it shows everywhere within about a minute.
async function keepFresh(env, dna, fr) {
  const kept = await env.MEMBERS.get("pub:list", { type: "json" });
  if (!kept || kept.dna !== dna) return;
  const body = await withFresh(env, "web_list_products", kept.body, "", fr);
  if (body !== kept.body) await env.MEMBERS.put("pub:list", JSON.stringify({ dna, at: Date.now(), body }));
}

// Repaint this location's cached copies (the seller usually looks from the same city).
async function repaint(env, origin, dna, store, fr, product) {
  const cache = caches.default;
  const base = `${origin}/gw/${dna}/peercraft/marketplace/`;
  const urls = [["web_list_products", base + "web_list_products"]];
  if (fr.stores[store]) {
    const p = "?payload=" + encodeURIComponent(enc(store));
    urls.push(["web_get_store", base + "web_get_store" + p], ["web_store_banner", base + "web_store_banner" + p]);
  }
  if (product) urls.push(["web_get_product", base + "web_get_product?payload=" + encodeURIComponent(enc(product))]);
  await Promise.all(urls.map(async ([fn, u]) => {
    const key = new Request(u, { method: "GET" });
    let hit = await cache.match(key);
    let text = hit ? await hit.text() : null;
    if (text === null && fn === "web_list_products") {
      const kept = await env.MEMBERS.get("pub:list", { type: "json" });
      if (kept && kept.dna === dna) text = kept.body;
    }
    if (text === null) return;
    const body = await withFresh(env, fn, text, store, fr);
    // Keep the old fetch time so the node copy is still asked for in the background.
    await cache.put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": "public, max-age=86400",
      "x-pc-fetched": hit?.headers.get("x-pc-fetched") || "0" } }));
  }));
}

export async function saveFresh(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const gone = b.product !== undefined && b.gone === true;
  const pv = gone ? { gone: true } : null;
  if (b.product !== undefined) {
    if (!ID.test(b.product || "")) return json({ error: "bad request" }, 400);
    await env.MEMBERS.put(`fresh:${b.store}:p:${b.product}`, JSON.stringify(pv || productFields(b.fields)), { expirationTtl: gone ? GONE_TTL : TTL });
    await noteFresh(env, `fresh:${b.store}:p:${b.product}`, gone ? GONE_TTL : TTL);
  } else {
    const v = { fields: storeFields(b.fields) };
    if (typeof b.banner === "string" && b.banner.length < 900000 && (b.banner === "" || b.banner.startsWith("data:image/"))) v.banner = b.banner;
    await env.MEMBERS.put(`fresh:${b.store}:s`, JSON.stringify(v), { expirationTtl: TTL });
    await noteFresh(env, `fresh:${b.store}:s`);
  }
  if (env.NODE_ORIGIN) await (async () => {
    const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
    const fr = await loadFresh(env);
    // KV reads elsewhere may lag a little: make sure this change is in.
    if (b.product !== undefined) fr.products[b.store + ":" + b.product] = pv || productFields(b.fields);
    else fr.stores[b.store] = { fields: storeFields(b.fields), ...(typeof b.banner === "string" ? { banner: b.banner } : {}) };
    await repaint(env, new URL(request.url).origin, dna, b.store, fr, b.product);
    await keepFresh(env, dna, fr);
  })().catch(() => {});
  return json({ ok: true });
}
