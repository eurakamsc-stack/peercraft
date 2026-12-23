// Shop appearance, free for every shop: colour theme, slideshow / collage banner,
// featured area layout (1 large + 4 small) and featured shop sections.
// Kept here (not in the shop entry) so it works without a breaking app update.
// The seller proves the shop is theirs with the same secret used for moving shops
// (see shopmove.js): only its SHA-256 is stored, as KV shopkey:<store>.
//
//   GET  /api/shop/look/<store>             -> { look } (public)
//   GET  /api/shop/look/<store>/img/<id>     -> the image (public, cached)
//   POST /api/shop/look        { store, secret, look }      -> saves; unused images are removed
//   POST /api/shop/look/img    { store, secret, data }      -> { id } (a data:image/jpeg|png|webp URL, max 900 KB)
// KV (binding MEMBERS): look:<store> = look JSON, lookimg:<store>:<id> = image bytes (metadata type).
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const IMG = /^[a-z0-9]{8,20}$/;
const COLOR = /^#[0-9a-f]{6}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200, cache = "no-store") => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": cache, ...cors } });

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function body(request) { try { return await request.json(); } catch { return null; } }

// True when the secret belongs to the shop. A shop with no key yet registers this one
// (first come, first served, only for shops the node knows), like /api/shop/key.
export async function owns(env, store, secret, storeExists) {
  if (!ID.test(store || "") || typeof secret !== "string" || secret.length < 20) return false;
  const hash = await sha(secret);
  const k = "shopkey:" + store;
  const have = await env.MEMBERS.get(k);
  if (have) return have === hash;
  if (!(await storeExists(store))) return false;
  await env.MEMBERS.put(k, hash);
  return true;
}

const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
// Links point to one of the shop's listings ("p:<id>") or sections ("s:<name>").
const link = v => (typeof v === "string" && /^(p:[A-Za-z0-9_-]{20,120}|s:.{1,80})$/s.test(v) ? v : "");
// The shop's pages elsewhere: only https addresses on that site ("site" = any website).
const PLACES = { instagram: "instagram.com", facebook: "facebook.com", pinterest: "", tiktok: "tiktok.com", youtube: "youtube.com", site: "" };
export function place(k, v) {
  if (!Object.hasOwn(PLACES, k) || typeof v !== "string" || v.length > 200) return "";
  let u; try { u = new URL(v.trim()); } catch { return ""; }
  const host = u.hostname.toLowerCase(), at = PLACES[k];
  if (u.protocol !== "https:" || u.username || u.port || !host.includes(".")) return "";
  if (k === "pinterest" ? !/(^|\.)pinterest\.[a-z.]{2,6}$/.test(host) : at && host !== at && !host.endsWith("." + at)) return "";
  return u.href;
}
function clean(l) {
  if (!l || typeof l !== "object") return null;
  const b = l.banner && typeof l.banner === "object" ? l.banner : {};
  const kind = ["one", "carousel", "collage"].includes(b.kind) ? b.kind : "one";
  const images = (Array.isArray(b.images) ? b.images : []).filter(x => x && IMG.test(x.id || "")).slice(0, 4)
    .map(x => ({ id: x.id, link: link(x.link), text: str(x.text, 80), x: Math.min(100, Math.max(0, Number(x.x) || 50)), y: Math.min(100, Math.max(0, Number(x.y) || 50)) }));
  const f = l.featured && typeof l.featured === "object" ? l.featured : {};
  return {
    color: COLOR.test(l.color || "") ? l.color : "",
    banner: { kind: images.length ? kind : "one", images },
    featured: { layout: f.layout === "mixed" ? "mixed" : "row", items: (Array.isArray(f.items) ? f.items : []).map(link).filter(Boolean).slice(0, 5) },
    klarna: l.klarna === true,
    tax: l.tax === true,
    taxc: /^[A-Z]{2}$/.test(l.taxc || "") ? l.taxc : "",
    taxp: /^[A-Z]{2}$/.test(l.taxp || "") ? l.taxp : "",
    taxids: Object.fromEntries(Object.entries(l.taxids && typeof l.taxids === "object" ? l.taxids : {})
      .filter(([k, v]) => /^[a-z]{2,6}$/.test(k) && typeof v === "string" && /^[A-Za-z0-9 .\/-]{1,40}$/.test(v.trim())).slice(0, 4).map(([k, v]) => [k, v.trim()])),
    links: Object.fromEntries(Object.entries(l.links && typeof l.links === "object" ? l.links : {}).map(([k, v]) => [k, place(k, v)]).filter(([, v]) => v)),
    thanks: str(l.thanks, 500).trim(),
    at: Date.now(),
  };
}

export const lookPreflight = () => new Response(null, { headers: cors });

export async function getLook(env, store) {
  if (!env.MEMBERS || !ID.test(store)) return json({ look: null });
  const look = await env.MEMBERS.get("look:" + store, { type: "json" });
  return json({ look: look || null });
}

export async function getLookImage(env, store, id) {
  if (!env.MEMBERS || !ID.test(store) || !IMG.test(id)) return new Response("Not found", { status: 404, headers: cors });
  const { value, metadata } = await env.MEMBERS.getWithMetadata("lookimg:" + store + ":" + id, { type: "arrayBuffer" });
  if (!value) return new Response("Not found", { status: 404, headers: cors });
  return new Response(value, { headers: { "content-type": (metadata && metadata.type) || "image/jpeg", "cache-control": "public, max-age=31536000, immutable", ...cors } });
}

export async function saveLook(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !(await owns(env, b.store, b.secret, storeExists))) return json({ error: "not your shop" }, 403);
  const look = clean(b.look);
  if (!look) return json({ error: "bad request" }, 400);
  // Apps before 0.8.7 do not know the links and the note to buyers: keep what is there.
  if (b.look.links === undefined || b.look.thanks === undefined) {
    const had = (await env.MEMBERS.get("look:" + b.store, { type: "json" })) || {};
    if (b.look.links === undefined) look.links = had.links || {};
    if (b.look.thanks === undefined) look.thanks = had.thanks || "";
  }
  const keep = new Set(look.banner.images.map(x => x.id));
  const list = await env.MEMBERS.list({ prefix: "lookimg:" + b.store + ":" });
  for (const k of list.keys) if (!keep.has(k.name.split(":").pop())) await env.MEMBERS.delete(k.name);
  // Only images that exist are kept. The KV list can miss an image uploaded a moment ago
  // (it lags up to a minute), so check those one by one.
  const have = new Set(list.keys.map(k => k.name.split(":").pop()));
  for (const x of look.banner.images) if (!have.has(x.id) && (await env.MEMBERS.get("lookimg:" + b.store + ":" + x.id, { type: "arrayBuffer" }))) have.add(x.id);
  look.banner.images = look.banner.images.filter(x => have.has(x.id));
  if (!look.banner.images.length) look.banner.kind = "one";
  await env.MEMBERS.put("look:" + b.store, JSON.stringify(look));
  return json({ ok: true, look });
}

export async function saveLookImage(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !(await owns(env, b.store, b.secret, storeExists))) return json({ error: "not your shop" }, 403);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof b.data === "string" ? b.data : "");
  if (!m) return json({ error: "bad image" }, 400);
  const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
  if (bytes.length > 900_000) return json({ error: "too big" }, 413);
  const list = await env.MEMBERS.list({ prefix: "lookimg:" + b.store + ":" });
  if (list.keys.length >= 12) return json({ error: "too many images: save first" }, 429);
  const id = [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(36)).join("").slice(0, 12).padEnd(8, "0");
  await env.MEMBERS.put("lookimg:" + b.store + ":" + id, bytes, { metadata: { type: m[1] } });
  return json({ ok: true, id });
}
