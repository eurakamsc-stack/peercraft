// Listing details that depend on the category ("Details" in the listing form: metal, stone,
// length, scent, sizes…). Field list: web/public/attrs.json (built by web/tools/build_attrs.py).
// Kept here on the website, like the shop look, so no network change is needed:
//   POST /api/attrs {store, product, secret, a}  -> KV "attr:<product>" = {store, a, at}
//   POST /api/attrs {store, secret, fill: {product: a}}  -> adds only details that are still empty (max 50 listings)
//   GET  /api/attrs/<product>                     -> {a} (only if it belongs to the listing's shop)
//   GET  /api/attrs                               -> {idx: {product: {s: store, a}}} for the site's filters
//        (one KV key "attrs:index", rewritten on each save)
// Signed with the shop's move secret. A listing's details can only be written by the shop that
// wrote them first.

import { idShown } from "./guard.js";
import { wordCheck } from "./guardwords.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
// Free text in the details goes through the same banned-words list as listings: a value that
// touches a banned topic is left out (the details are shown on the site without the 5-minute check).
const okText = t => !wordCheck(t).length;
const KEY = /^[a-z_]{2,30}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const attrsPreflight = () => new Response(null, { headers: cors });

// Photo per choice: {o: which option (0 to 2), m: {value: photo number}}.
function photoMap(v) {
  if (!v || ![0, 1, 2].includes(v.o) || !v.m || typeof v.m !== "object" || Array.isArray(v.m)) return null;
  const m = Object.fromEntries(Object.entries(v.m).filter(([k, n]) => k && k.length <= 40 && Number.isInteger(n) && n >= 0 && n < 20).slice(0, 70));
  return Object.keys(m).length ? { o: v.o, m } : null;
}

function clean(a) {
  const out = {};
  if (!a || typeof a !== "object" || Array.isArray(a)) return out;
  for (const [k, v] of Object.entries(a).slice(0, 60)) {
    if (!KEY.test(k)) continue;
    if (k === "optph") { const m = photoMap(v); if (m) out[k] = m; continue; }
    if (typeof v === "string" && v.trim()) { const t = v.trim().slice(0, 200); if (okText(t)) out[k] = t; }
    else if (typeof v === "boolean") out[k] = v;
    else if (typeof v === "number" && isFinite(v) && v >= 0) out[k] = Math.round(v * 100) / 100;
    else if (Array.isArray(v)) { const l = v.filter(x => typeof x === "string" && x.trim()).slice(0, 25).map(x => x.trim().slice(0, 60)).filter(okText); if (l.length) out[k] = l; }
    else if (v && typeof v === "object" && typeof v.n === "number" && isFinite(v.n) && v.n > 0 && /^[a-z]{1,4}$/.test(v.u || "")) out[k] = { n: Math.round(v.n * 100) / 100, u: v.u };
  }
  return out;
}

export async function saveAttrs(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (b && b.fill && ID.test(b.store || "")) return (await owns(b.store, b.secret)) ? fillAttrs(env, b) : json({ error: "not your shop" }, 403);
  if (!b || !ID.test(b.store || "") || !ID.test(b.product || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const k = "attr:" + b.product;
  const have = await env.MEMBERS.get(k, { type: "json" });
  if (have && have.store !== b.store) return json({ error: "not your listing" }, 403);
  const a = clean(b.a);
  if (JSON.stringify(a).length > 9000) return json({ error: "too long" }, 400);
  if (!Object.keys(a).length) { if (have) await env.MEMBERS.delete(k); await index(env, b.product, null); return json({ ok: true }); }
  await env.MEMBERS.put(k, JSON.stringify({ store: b.store, a, at: Date.now() }));
  await index(env, b.product, short(b.store, a));
  return json({ ok: true });
}

// The filters only need the short details.
function short(store, a) {
  const { optph, warn, batch, eu_maker, eu_person, care, partner, ...shown } = a;
  return Object.keys(shown).length ? { s: store, a: shown } : null;
}

// "Complete my listings" in the app: many listings in one go, so the index is written once.
async function fillAttrs(env, b) {
  const list = Object.entries(b.fill).filter(([p]) => ID.test(p));
  if (!list.length || list.length > 50) return json({ error: "bad request" }, 400);
  const done = {};
  await Promise.all(list.map(async ([p, add]) => {
    const k = "attr:" + p, have = await env.MEMBERS.get(k, { type: "json" });
    if (have && have.store !== b.store) return;
    const a = { ...clean(add), ...(have ? have.a : {}) };
    if (!Object.keys(a).length || JSON.stringify(a).length > 9000) return;
    await env.MEMBERS.put(k, JSON.stringify({ store: b.store, a, at: Date.now() }));
    done[p] = short(b.store, a);
  }));
  const idx = (await env.MEMBERS.get("attrs:index", { type: "json" })) || {};
  for (const [p, v] of Object.entries(done)) if (v) idx[p] = v;
  await env.MEMBERS.put("attrs:index", JSON.stringify(idx));
  return json({ ok: true, done: Object.keys(done).length });
}

export async function getAttrs(env, product) {
  if (!ID.test(product || "")) return json({ error: "bad request" }, 400);
  if (!(await idShown(env, product))) return json({ a: null });
  const v = await env.MEMBERS.get("attr:" + product, { type: "json" });
  return json(v ? { store: v.store, a: v.a } : { a: null });
}

async function index(env, product, v) {
  const idx = (await env.MEMBERS.get("attrs:index", { type: "json" })) || {};
  if (v) idx[product] = v; else delete idx[product];
  await env.MEMBERS.put("attrs:index", JSON.stringify(idx));
}
export async function attrsIndex(env) {
  const idx = (await env.MEMBERS.get("attrs:index", { type: "json" })) || {};
  return json({ idx });
}
