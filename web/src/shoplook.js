// Shop appearance, free for every shop: colour theme, slideshow / collage banner,
// featured area layout (1 large + 4 small), featured shop sections, and what the "About"
// tab adds to the shop's text: a video, workshop photos and the people behind the shop.
// Kept here (not in the shop entry) so it works without a breaking app update.
// The seller proves the shop is theirs with the same secret used for moving shops
// (see shopmove.js): only its SHA-256 is stored, as KV shopkey:<store>, and checked against
// the key the shop's owner put on the network (provenKey).
//
//   GET  /api/shop/look/<store>             -> { look } (public)
//   GET  /api/shop/look/<store>/img/<id>     -> the image (public, cached)
//   POST /api/shop/look        { store, secret, look }      -> saves; unused images are removed
//   POST /api/shop/look/img    { store, secret, data }      -> { id } (a data:image/jpeg|png|webp URL, max 900 KB)
// KV (binding MEMBERS): look:<store> = look JSON, lookimg:<store>:<id> = image bytes (metadata type).
import { cleanLookText, lookImageCheck } from "./guard.js";
import { photoHeaders, photoType } from "./imagetype.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const IMG = /^[a-z0-9]{8,20}$/;
// 4 banner photos, 5 workshop photos, 10 people, and some room for pictures being replaced.
const MAX_IMAGES = 30;
const COLOR = /^#[0-9a-f]{6}$/;
const HEX = /^[0-9a-f]{64}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200, cache = "no-store") => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": cache, ...cors } });

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function body(request) { try { return await request.json(); } catch { return null; } }

// The shop's key as its owner put it on the network: a "shop-key" note about the shop, written
// by the shop's own author (the app does this, see ui/src/lib/movekey.ts). Notes by anyone else
// are ignored. "" when the node does not know one (yet), or cannot be asked.
// Kept for 10 minutes in the edge cache, so sellers' pages do not ask the node each time.
// `fresh`: ask the node now (the app has just put its key there).
export async function provenKey(env, store, fresh = false) {
  if (!env.NODE_ORIGIN || !ID.test(store || "")) return "";
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const ck = new Request("https://peer-craft.com/_cache/shopkey/" + store);
  const hit = !fresh && cache && (await cache.match(ck).catch(() => null));
  if (hit) return await hit.text();
  let key = "";
  try {
    const call = async (fn, x) => {
      const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
      const payload = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(x)))).replace(/\+/g, "-").replace(/\//g, "_");
      const r = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/${fn}?payload=${encodeURIComponent(payload)}`, env.NODE_ORIGIN));
      if (!r.ok) throw new Error("node");
      return r.json();
    };
    const st = await call("web_get_store", store);
    const owner = st && st.id === store && typeof st.owner === "string" ? st.owner : "";
    if (!owner) return ""; // an older node, or a shop it does not show: nothing proven
    const notes = await call("web_notes", { id: store, kind: "shop-key" });
    const mine = (Array.isArray(notes) ? notes : []).filter(n => n && n.author === owner && n.kind === "shop-key" && HEX.test(String(n.body || "").trim()))
      .sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
    key = mine.length ? String(mine[0].body).trim() : "";
  } catch { return ""; }
  if (cache) await cache.put(ck, new Response(key, { headers: { "cache-control": "max-age=600" } })).catch(() => {});
  return key;
}

// True when the secret belongs to the shop. The key the owner put on the network (provenKey)
// decides, and replaces any other key kept for the shop. Without one, a key kept from before is
// still accepted, so existing shops keep working. A shop with neither gets no key here: the
// seller's app proves it first (see shopKey in shopmove.js).
export async function owns(env, store, secret, storeExists) {
  if (!ID.test(store || "") || typeof secret !== "string" || secret.length < 20 || !env.MEMBERS) return false;
  const hash = await sha(secret);
  const k = "shopkey:" + store;
  const [have, proof] = await Promise.all([env.MEMBERS.get(k).catch(() => null), provenKey(env, store).catch(() => "")]);
  if (proof) {
    // Keeping the proven key is only a copy: when it can't be written, the proof still counts.
    if (proof !== have) await env.MEMBERS.put(k, proof).catch(() => {});
    return proof === hash;
  }
  return !!have && have === hash;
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
const pct = v => (v === null || v === undefined || !Number.isFinite(Number(v)) ? 50 : Math.min(100, Math.max(0, Number(v))));
// The shop's video is an address on one of these sites.
export function video(v) {
  if (typeof v !== "string" || v.length > 300) return "";
  let u; try { u = new URL(v.trim()); } catch { return ""; }
  return u.protocol === "https:" && !u.username && !u.port
    && /^((www\.|m\.)?youtube\.com|youtu\.be|(www\.|player\.)?vimeo\.com|(www\.)?instagram\.com|(www\.|vm\.)?tiktok\.com|(www\.)?facebook\.com|fb\.watch)$/.test(u.hostname) ? u.href : "";
}
const list = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
function cleanAbout(a) {
  a = a && typeof a === "object" ? a : {};
  return {
    video: video(a.video),
    photos: list(a.photos).filter(x => IMG.test(x.id || "")).slice(0, 5).map(x => ({ id: x.id, text: str(x.text, 140).trim() })),
    team: list(a.team).map(x => ({ id: IMG.test(x.id || "") ? x.id : "", name: str(x.name, 60).trim(), role: str(x.role, 80).trim(), text: str(x.text, 250).trim() })).filter(x => x.name).slice(0, 10),
  };
}
function cleanGift(g) {
  if (!g || typeof g !== "object") return { on: false, amounts: [] };
  const amounts = [...new Set((Array.isArray(g.amounts) ? g.amounts : []).map(Number))]
    .filter(c => Number.isInteger(c) && c >= 500 && c <= 50000 && c % 100 === 0).sort((a, b) => a - b).slice(0, 6);
  return { on: g.on === true && amounts.length > 0, amounts };
}
/** Every picture a look uses. */
export const lookImages = look => [...(look.banner?.images || []), ...(look.about?.photos || []), ...(look.about?.team || [])].filter(x => x.id);
function clean(l) {
  if (!l || typeof l !== "object") return null;
  const b = l.banner && typeof l.banner === "object" ? l.banner : {};
  const kind = ["one", "carousel", "collage"].includes(b.kind) ? b.kind : "one";
  const images = (Array.isArray(b.images) ? b.images : []).filter(x => x && IMG.test(x.id || "")).slice(0, 4)
    .map(x => ({ id: x.id, link: link(x.link), text: str(x.text, 80), x: pct(x.x), y: pct(x.y) }));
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
    // Gift cards (giftcard.js): on, and 1 to 6 whole amounts from 5 to 500, in cents.
    gift: cleanGift(l.gift),
    about: cleanAbout(l.about),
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
  const type = photoType((metadata && metadata.type) || "image/jpeg");
  if (!type) return new Response("Not found", { status: 404, headers: cors });
  // Safety check (guard.js): served only once the AI has looked at it. Images saved before the
  // check existed are looked at on their first request, and the answer is kept with them.
  let seen = metadata && metadata.ai;
  if (!seen) {
    seen = await lookImageCheck(env, value, type);
    if (seen) await env.MEMBERS.put("lookimg:" + store + ":" + id, value, { metadata: { ...(metadata || {}), ai: seen } }).catch(() => {});
  }
  if (seen !== "ok") return new Response("Not found", { status: 404, headers: { ...cors, "cache-control": "no-store" } });
  return new Response(value, { headers: { ...photoHeaders(type), "cache-control": "public, max-age=31536000, immutable", ...cors } });
}

/** `own(store, secret)`: true when the secret is the shop's (owns above, with the shop's daily number). */
export async function saveLook(env, request, own) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !(await own(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const look = clean(b.look);
  if (!look) return json({ error: "bad request" }, 400);
  // Texts that touch a banned topic are left out (the site shows the look without the 5-minute check).
  cleanLookText(look);
  // Apps before 0.8.7 do not know the links and the note to buyers, those before 0.9.1 the
  // video, photos and people: keep what is there.
  if (b.look.links === undefined || b.look.thanks === undefined || b.look.about === undefined) {
    const had = (await env.MEMBERS.get("look:" + b.store, { type: "json" })) || {};
    if (b.look.links === undefined) look.links = had.links || {};
    if (b.look.thanks === undefined) look.thanks = had.thanks || "";
    if (b.look.about === undefined) look.about = cleanAbout(had.about);
  }
  const keep = new Set(lookImages(look).map(x => x.id));
  const list = await env.MEMBERS.list({ prefix: "lookimg:" + b.store + ":" });
  for (const k of list.keys) if (!keep.has(k.name.split(":").pop())) await env.MEMBERS.delete(k.name);
  // Only images that exist are kept. The KV list can miss an image uploaded a moment ago
  // (it lags up to a minute), so check those one by one.
  const have = new Set(list.keys.map(k => k.name.split(":").pop()));
  for (const x of lookImages(look)) if (!have.has(x.id) && (await env.MEMBERS.get("lookimg:" + b.store + ":" + x.id, { type: "arrayBuffer" }))) have.add(x.id);
  look.banner.images = look.banner.images.filter(x => have.has(x.id));
  look.about.photos = look.about.photos.filter(x => have.has(x.id));
  for (const x of look.about.team) if (!have.has(x.id)) x.id = "";
  if (!look.banner.images.length) look.banner.kind = "one";
  await env.MEMBERS.put("look:" + b.store, JSON.stringify(look));
  return json({ ok: true, look });
}

export async function saveLookImage(env, request, own) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !(await own(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof b.data === "string" ? b.data : "");
  if (!m) return json({ error: "bad image" }, 400);
  const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
  if (bytes.length > 900_000) return json({ error: "too big" }, 413);
  const list = await env.MEMBERS.list({ prefix: "lookimg:" + b.store + ":" });
  if (list.keys.length >= MAX_IMAGES) return json({ error: "too many images: save first" }, 429);
  // Safety check first: a refused image is not kept; if the AI does not answer, try again later.
  const seen = await lookImageCheck(env, bytes.buffer, m[1]);
  if (seen === "bad") return json({ error: "This picture is not allowed on PeerCraft." }, 400);
  if (!seen) return json({ error: "The picture could not be checked right now. Please try again in a few minutes." }, 503);
  const id = [...crypto.getRandomValues(new Uint8Array(6))].map(x => x.toString(36)).join("").slice(0, 12).padEnd(8, "0");
  await env.MEMBERS.put("lookimg:" + b.store + ":" + id, bytes, { metadata: { type: m[1], ai: seen } });
  return json({ ok: true, id });
}
