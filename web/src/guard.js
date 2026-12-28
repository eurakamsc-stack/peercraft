// Website safety check ("guard"): what peer-craft.com shows, and what waits for a person.
//
// Every few minutes (cron) new or changed listings and shops are checked before the site shows
// them: their text against the banned-topics list (guardwords.js) and, when GUARD_AI is "1",
// their text and photos with Cloudflare Workers AI. Clean ones go up by themselves, doubtful ones
// wait for the owner (panel /owner, tab "Güvenlik", plus an e-mail). Nothing is ever deleted here:
// a person decides. Visitors can report a listing or shop (POST /api/guard/report).
//
// Suspected child abuse is its own path: the listing AND its shop are hidden at once, the owner
// panel never shows its photos, and the e-mail and panel point to the official report form.
//
// What this does NOT cover: the PeerCraft app itself (people who use the app see listings from
// the network directly), and calls made straight to the node (node.peer-craft.com) for listings
// of a shop that is only hidden here. Hiding a whole shop also asks the node to hide it (postbox
// /hide), when GUARD_NODE_KEY is set on both sides.
//
// Everything lives in one KV value (binding MEMBERS, key "guard"):
//   { started, items: { <productId>: Rec }, shops: { <storeId>: Rec }, reports: [Report] }
//   Rec = { s: "ok" | "wait" | "block", by: "legacy" | "auto" | "owner" | "report", fp, u, ph: [photo hashes],
//           why: [topics], ai: "ok" | "skip" | "fail", at, title|name, store, child, okd, todo, mailed }
// Variables (wrangler.jsonc): GUARD_MODE "0" off (owner hiding still works) | "1" automatic |
//   "2" automatic, and each new shop also waits once for the owner's OK. GUARD_AI "1" photo + text AI.
import { TOPICS, wordCheck } from "./guardwords.js";
import { checkOwner } from "./members.js";
import { send } from "./mail.js";

const KEY = "guard";
const MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const MAX_PHOTOS = 4;          // photos checked per listing (the cover first)
const MAX_REPORTS = 300;       // reports kept
const SITE = "https://peer-craft.com";
const ID = /^uhCkk[A-Za-z0-9_-]{48}$/;
const REASONS = ["child", "sexual", "weapons", "drugs", "money", "documents", "fakes", "hacking", "hate", "wildlife", "tobacco", "human", "other"];

const setMode = env => Number(env.GUARD_MODE || 0);
// Until the first check has run, the site keeps showing what it showed before (only the owner's
// hiding applies), so turning the check on never empties the site for a few minutes.
let started = false;
export const guardMode = env => (started ? setMode(env) : 0);
const aiOn = env => env.GUARD_AI === "1" && !!env.AI;

let memo = null, memoAt = 0;
export async function loadGuard(env, fresh = false) {
  if (!env.MEMBERS) return { items: {}, shops: {}, reports: [] };
  if (!fresh && memo && Date.now() - memoAt < 15_000) return memo;
  const v = await env.MEMBERS.get(KEY, { type: "json" }).catch(() => null);
  memo = { items: {}, shops: {}, reports: [], ...(v || {}) };
  started = !!memo.started;
  memoAt = Date.now();
  return memo;
}
async function saveGuard(env, g) {
  await env.MEMBERS.put(KEY, JSON.stringify(g));
  memo = g; memoAt = Date.now();
}

// ---- fingerprints -----------------------------------------------------------------------------
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
const opts = p => (p.options || []).map(o => [o.name, ...(o.values || o.choices || [])].join(" ")).join(" ");
export const itemText = p => [p.title, p.description, (p.tags || []).join(" "), p.personalization, opts(p), p.section].filter(Boolean).join("\n");
export const shopText = st => [st.name, st.tagline, st.description, st.announcement, st.policies, st.location, st.vacation_note, (st.sections || []).join(" ")].filter(Boolean).join("\n");
// Text and number of photos: a sale (stock, price) changes neither, so it never hides a listing.
const itemFp = p => fnv(itemText(p) + "|" + (p.photos || 0) + "|" + p.category);
const shopFp = st => fnv(shopText(st) + "|" + (st.logo || "").length + "|" + fnv(st.logo || "") + "|" + !!st.has_banner);
async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d).slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---- what the site shows ----------------------------------------------------------------------
/** true when the site may show this shop. */
export function shopShown(env, g, st) {
  if (!st || !st.id) return true;
  const r = g.shops[st.id];
  if (r && r.s === "block") return false;
  if (guardMode(env) === 0) return true;
  if (!r || r.s === "wait") return false;
  if (guardMode(env) >= 2 && !r.okd) return false;
  return true;
}
/** true when the site may show this listing (its shop included). */
export function itemShown(env, g, p) {
  if (!p || !p.id) return true;
  if (!shopShown(env, g, p.store)) return false;
  const r = g.items[p.id];
  if (r && r.s === "block") return false;
  if (guardMode(env) === 0) return true;
  if (!r || r.s !== "ok") return false;
  // Changed words wait for the check (a few minutes). Legacy listings stay up while checked.
  return r.by === "legacy" || r.fp === itemFp(p);
}
/** The product list without what the site may not show. */
export async function guardList(env, list) {
  if (!Array.isArray(list)) return list;
  const g = await loadGuard(env);
  return list.filter(p => !p || !p.store || itemShown(env, g, p));
}
/** For calls about one listing or shop (by id): false when hidden. Unknown ids are left to the node. */
export async function idShown(env, id) {
  const g = await loadGuard(env);
  const it = g.items[id];
  if (it) {
    if (it.s === "block") return false;
    if (it.store && g.shops[it.store]?.s === "block") return false;
    if (guardMode(env) > 0 && it.s !== "ok") return false;
    if (it.store && guardMode(env) > 0 && !shopShown(env, g, { id: it.store })) return false;
    return true;
  }
  const sh = g.shops[id];
  if (sh) return shopShown(env, g, { id });
  // Not seen yet by the check: in automatic mode a listing the list never showed stays hidden.
  return guardMode(env) === 0;
}
/** Body filter for one gateway answer (web_get_product / web_get_store / photos / banner / video). */
export async function guardCall(env, fn, payload, body) {
  const id = typeof payload === "string" ? payload : payload && (payload.id || payload.product_id || payload.store);
  if (!id || !ID.test(String(id))) return body;
  if (await idShown(env, String(id))) return body;
  return fn === "web_product_photo" || fn === "web_product_image" || fn === "web_store_banner" || fn === "web_product_video" ? '""' : "null";
}

// ---- automatic check --------------------------------------------------------------------------
const PROMPT = `You check listings for PeerCraft, an online marketplace for handmade and digital goods.
Answer with JSON only, like {"bad":[]} or {"bad":["drugs"]}. Put in "bad" every topic below that the listing or the photo clearly shows or offers:
child = any sexual, nude or suggestive content involving someone who may be under 18
sexual = nudity, pornography, sexual services, sex toys
weapons = firearms, ammunition, gun parts, explosives, illegal knives or knuckles
drugs = illegal drugs, drug paraphernalia, prescription medicines, steroids
money = counterfeit money, stolen cards or accounts, money laundering or "money flips"
documents = fake IDs, passports, licences, diplomas
fakes = counterfeit brand goods or stolen goods
hacking = hacking services, malware, hacked accounts
hate = hate or terror symbols or propaganda
wildlife = ivory or parts of protected animals
tobacco = tobacco, nicotine, vapes
human = human remains or organs
Ordinary goods are fine: jewellery, art, kitchen knives, baby and children's clothes, toys, candles, books, templates. Art that is not sexual is fine.`;

/** AI look at the text and/or one photo -> {bad: [topics]} or null when the AI could not answer. */
async function aiLook(env, text, image) {
  const content = [{ type: "text", text: PROMPT + (text ? `\n\nListing text:\n${text.slice(0, 3000)}` : "\n\nOnly the photo is new.") }];
  if (image) content.push({ type: "image_url", image_url: { url: image } });
  try {
    const r = await env.AI.run(MODEL, { messages: [{ role: "user", content }], max_tokens: 60, temperature: 0 });
    const out = typeof r?.response === "string" ? r.response : JSON.stringify(r?.response ?? r ?? "");
    const m = out.match(/\{[\s\S]*\}/);
    const j = m ? JSON.parse(m[0]) : null;
    if (!j || !Array.isArray(j.bad)) return null;
    return { bad: j.bad.map(String).filter(t => TOPICS[t] && t !== "other") };
  } catch { return null; }
}

/** Checks one listing (or shop) -> { why: [topics], ai, ph }. `photos` are async getters; photos
 *  already checked (same hash) and unchanged text are not sent to the AI again. */
async function inspect(env, text, photos, oldPh, budget, textNew) {
  const why = new Set(wordCheck(text).map(h => h.topic));
  if (!aiOn(env)) return { why: [...why], ai: "skip", ph: oldPh || [] };
  let ai = "ok", textDone = !textNew;
  const ph = [];
  for (const get of photos) {
    const img = await get().catch(() => "");
    if (!img || !/^data:image\//.test(img)) continue;
    const h = await sha(img);
    ph.push(h);
    if ((oldPh || []).includes(h)) continue;
    if (budget.n <= 0) return { incomplete: true };
    budget.n--;
    const r = await aiLook(env, textDone ? "" : text, img);
    if (!r) { ai = "fail"; continue; }
    textDone = true;
    r.bad.forEach(t => why.add(t));
  }
  if (!textDone) {
    if (budget.n <= 0) return { incomplete: true };
    else { budget.n--; const r = await aiLook(env, text, ""); if (!r) ai = "fail"; else r.bad.forEach(t => why.add(t)); }
  }
  return { why: [...why], ai, ph };
}

const order = Object.keys(TOPICS);
const sortWhy = w => [...new Set(w)].sort((a, b) => order.indexOf(a) - order.indexOf(b));

/** Cron: checks what is new or changed in the kept product list. `node(fn, payload)` calls the node. */
export async function guardScan(env, node) {
  if (!env.MEMBERS || setMode(env) === 0) return;
  const kept = await env.MEMBERS.get("pub:list", { type: "json" });
  if (!kept) return;
  let list = [];
  try { list = JSON.parse(kept.body); } catch { return; }
  list = (Array.isArray(list) ? list : []).filter(p => p && p.id && p.store && p.store.id);
  const g = await loadGuard(env, true);
  started = true;
  const now = Date.now();
  let changed = false;
  const fresh = [];   // newly waiting, for the e-mail
  const shops = new Map(list.map(p => [p.store.id, p.store]));
  // First run: what the site already shows stays up and is checked in the background.
  if (!g.started) {
    g.started = now;
    for (const [id, st] of shops) g.shops[id] = { s: "ok", by: "legacy", okd: true, todo: true, fp: shopFp(st), name: st.name, at: now };
    for (const p of list) g.items[p.id] = { s: "ok", by: "legacy", todo: true, fp: itemFp(p), u: p.updated_at, ph: [], title: p.title, store: p.store.id, at: now };
    changed = true;
  }
  const budget = { n: Number(env.GUARD_AI_PER_RUN || 8) };
  const decide = (rec, res, kind, extra) => {
    // Out of checks for this run: try again in 5 minutes, nothing changes meanwhile.
    if (res.incomplete) return rec;
    // The AI did not answer: what was already up stays up and is tried again later.
    if (res.ai === "fail" && rec && rec.s === "ok" && (rec.by === "legacy" || rec.by === "owner") && !wordCheck(extra.text).length) return { ...rec, todo: true };
    const why = sortWhy(res.why);
    const wasOwnerOk = rec && rec.by === "owner" && rec.s === "ok";
    let s = why.length || res.ai === "fail" ? "wait" : "ok";
    // The owner already said yes to these same words: only something new (a photo) brings it back.
    if (wasOwnerOk && extra.sameText && !why.some(t => !(rec.why || []).includes(t)) && res.ai !== "fail") s = "ok";
    if (rec && rec.s === "block") s = "block";
    const next = { ...(rec || {}), ...extra.fields, s, why, ai: res.ai, ph: res.ph, at: now, todo: false,
      by: s === "ok" && wasOwnerOk ? "owner" : "auto", child: why.includes("child") };
    if (s === "wait" && (!rec || rec.s !== "wait")) { next.mailed = false; fresh.push({ kind, id: extra.id, rec: next }); }
    return next;
  };
  for (const [id, st] of shops) {
    if (budget.n <= 0 && aiOn(env)) break;
    const rec = g.shops[id], fp = shopFp(st);
    if (rec && rec.s === "block") continue;
    if (rec && !rec.todo && rec.fp === fp) continue;
    const photos = [async () => st.logo || "", async () => (st.has_banner ? String((await node("web_store_banner", id)) || "") : "")];
    const res = await inspect(env, shopText(st), photos, rec?.ph, budget, !rec || rec.by === "legacy" || rec.fp !== fp || rec.ai === "fail");
    const next = decide(rec, res, "shop", { id, text: shopText(st), sameText: rec?.fp === fp, fields: { fp, name: st.name, okd: rec?.okd || false } });
    if (next && next !== rec) { g.shops[id] = next; changed = true; }
  }
  const need = p => {
    const r = g.items[p.id];
    if (!r) return 3;
    if (r.s === "block") return 0;
    if (r.fp !== itemFp(p)) return 2;
    return r.todo || r.u !== p.updated_at ? 1 : 0;
  };
  const queue = list.map(p => [need(p), p]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]);
  for (const [, p] of queue) {
    if (budget.n <= 0 && aiOn(env)) break;
    const rec = g.items[p.id], fp = itemFp(p);
    // Listings that were already up when the check started: the cover photo is enough.
    const n = Math.min(Number(p.photos || 0), rec && rec.by === "legacy" ? 1 : MAX_PHOTOS);
    const photos = Array.from({ length: n }, (_, i) => async () => String((await node("web_product_photo", { id: p.id, n: i })) || ""));
    const res = await inspect(env, itemText(p), photos, rec?.ph, budget, !rec || rec.by === "legacy" || rec.fp !== fp || rec.ai === "fail");
    const next = decide(rec, res, "item", { id: p.id, text: itemText(p), sameText: rec?.fp === fp,
      fields: { fp, u: p.updated_at, title: p.title, store: p.store.id, sname: p.store.name } });
    if (next && next !== rec) { g.items[p.id] = next; changed = true; }
  }
  // A child-abuse suspicion hides the whole shop too.
  for (const f of fresh) if (f.kind === "item" && f.rec.child) {
    const sh = g.shops[f.rec.store];
    if (sh && sh.s !== "block") { sh.s = "wait"; sh.child = true; sh.why = sortWhy([...(sh.why || []), "child"]); sh.at = now; }
  }
  // Listings that left the site: forget them unless the owner hid them.
  const ids = new Set(list.map(p => p.id));
  for (const [id, r] of Object.entries(g.items)) if (!ids.has(id) && r.s !== "block" && now - (r.at || 0) > 30 * 86_400_000) { delete g.items[id]; changed = true; }
  if (changed) await saveGuard(env, g);
  if (fresh.length) await tellOwner(env, fresh).catch(() => {});
}

// ---- owner e-mail (no photos, no words from the listing) ----------------------------------------
const topicNames = why => why.map(t => TOPICS[t] || t).join(", ");
async function tellOwner(env, fresh, report) {
  if (!env.RESEND_API_KEY || !env.OWNER_EMAIL) return;
  const child = fresh.some(f => f.rec.child) || report?.reason === "child";
  const rows = fresh.map(f => `<li>${f.kind === "shop" ? "Dükkân" : "İlan"}: <b>${topicNames(f.rec.why || []) || "otomatik kontrol çalışamadı"}</b></li>`).join("");
  const html = `<p>Merhaba,</p><p>${report ? "Bir ziyaretçi şikâyet gönderdi." : "Otomatik kontrol bir şey yakaladı."} Sitede gizlendi ve senin kararını bekliyor.</p>
<ul>${rows}</ul>
${child ? `<p><b>Çocuk istismarı şüphesi:</b> fotoğrafları açma, indirme, kimseye gönderme. Yönetim panelindeki adımları izle: ilanı kapalı tut ve sayfa adresiyle <a href="https://www.cybertip.ca/">Cybertip.ca</a>'ya bildir.</p>` : ""}
<p><a href="${SITE}/owner/#guard">Yönetim panelini aç (Güvenlik)</a></p><p>Bu e-postada fotoğraf veya ilanın kendi sözleri yoktur.</p>`;
  await send(env, env.OWNER_EMAIL, child ? "PeerCraft: ACİL güvenlik uyarısı" : "PeerCraft: kontrol bekleyen ilan", html);
}

// ---- visitor reports ----------------------------------------------------------------------------
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200, extra = {}) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
export const reportPreflight = () => new Response(null, { headers: cors });

/** POST /api/guard/report {kind: "item"|"shop", id, reason, text} */
export async function reportSend(env, request) {
  if (!env.MEMBERS) return json({ error: "not set up" }, 503, cors);
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad request" }, 400, cors); }
  const kind = b.kind === "shop" ? "shop" : "item";
  const id = String(b.id || ""), reason = String(b.reason || ""), text = String(b.text || "").trim().slice(0, 1000);
  if (!ID.test(id) || !REASONS.includes(reason)) return json({ error: "bad request" }, 400, cors);
  const who = await sha("pcr|" + (request.headers.get("cf-connecting-ip") || ""));
  const g = await loadGuard(env, true);
  const now = Date.now();
  const day = g.reports.filter(r => now - r.at < 86_400_000);
  if (day.filter(r => r.who === who).length >= 5 || day.length >= 200) return json({ error: "too many" }, 429, cors);
  if (day.some(r => r.who === who && r.id === id)) return json({ ok: true }, 200, cors);
  const rep = { rid: (await sha(who + id + now)).slice(0, 12), kind, id, reason, text, at: now, who, done: false };
  g.reports = [rep, ...g.reports].slice(0, MAX_REPORTS);
  const fresh = [];
  // Suspected child abuse: hidden at once (listing and shop) until the owner looks, unless the
  // owner cleared this same thing in the last 7 days (so one person cannot keep hiding a shop).
  if (reason === "child") {
    const bag = kind === "shop" ? g.shops : g.items;
    const r = bag[id] || {};
    const cleared = r.by === "owner" && r.s === "ok" && now - (r.at || 0) < 7 * 86_400_000;
    if (!cleared && r.s !== "block") {
      bag[id] = { ...r, s: "wait", by: "report", child: true, why: sortWhy([...(r.why || []), "child"]), at: now, mailed: false };
      fresh.push({ kind, id, rec: bag[id] });
      const sid = kind === "item" ? r.store : null;
      if (sid && g.shops[sid] && g.shops[sid].s !== "block") Object.assign(g.shops[sid], { s: "wait", child: true, why: sortWhy([...(g.shops[sid].why || []), "child"]), at: now });
    }
  }
  await saveGuard(env, g);
  await tellOwner(env, fresh.length ? fresh : [{ kind, id, rec: { why: [reason] } }], rep).catch(() => {});
  return json({ ok: true }, 200, cors);
}

/** GET /api/guard/status: public, no ids or names: is the check running, and how far along. */
export async function guardStatus(env) {
  const g = await loadGuard(env, true);
  const items = Object.values(g.items);
  return json({ mode: setMode(env), ai: aiOn(env), started: !!g.started,
    checked: items.filter(r => r.by !== "legacy").length, legacy: items.filter(r => r.by === "legacy").length,
    waiting: items.filter(r => r.s === "wait").length }, 200, { "access-control-allow-origin": "*" });
}

// ---- owner panel --------------------------------------------------------------------------------
/** GET /api/owner/guard, POST {kind, id, action: "ok"|"block"|"wait"} or {report, done: true}. */
export async function ownerGuard(env, request, node) {
  const bad = await checkOwner(env, request);
  if (bad) return bad;
  const g = await loadGuard(env, true);
  if (request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    if (b.report) {
      const r = g.reports.find(x => x.rid === b.report);
      if (r) r.done = !!b.done;
    } else {
      const bag = b.kind === "shop" ? g.shops : g.items;
      const r = bag[b.id];
      if (!r || !["ok", "block", "wait"].includes(b.action)) return json({ error: "unknown" }, 404);
      Object.assign(r, { s: b.action, by: "owner", at: Date.now(), todo: false });
      if (b.action === "ok") { r.child = false; if (b.kind === "shop") r.okd = true; }
      if (b.kind === "shop") await nodeHide(env, b.id, b.action === "block").catch(() => {});
    }
    await saveGuard(env, g);
  }
  const rows = (bag, kind) => Object.entries(bag).map(([id, r]) => ({ kind, id, s: r.s, by: r.by, why: (r.why || []).map(t => TOPICS[t] || t),
    child: !!r.child, ai: r.ai || "", at: r.at, title: kind === "shop" ? r.name : r.title, shop: r.sname || g.shops[r.store]?.name || "", store: r.store || "", okd: !!r.okd }));
  const all = [...rows(g.shops, "shop"), ...rows(g.items, "item")];
  return json({
    mode: setMode(env), ai: aiOn(env), started: g.started || 0,
    waiting: all.filter(r => r.s === "wait" || (guardMode(env) >= 2 && r.kind === "shop" && !r.okd && r.s !== "block")),
    blocked: all.filter(r => r.s === "block"),
    checked: all.filter(r => r.s === "ok").length,
    reports: g.reports.map(({ who, ...r }) => ({ ...r, reason: TOPICS[r.reason] || r.reason, child: r.reason === "child",
      title: r.kind === "shop" ? g.shops[r.id]?.name || "" : g.items[r.id]?.title || "" })),
    topics: TOPICS,
  });
}
/** GET /api/owner/guard/photo?id=&n= : one photo of a waiting listing for the owner. Never for a
 *  child-abuse suspicion: those are reported, not looked at. */
export async function ownerPhoto(env, request, node) {
  const bad = await checkOwner(env, request);
  if (bad) return bad;
  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "", n = Math.min(Number(url.searchParams.get("n") || 0), 20);
  if (!ID.test(id)) return json({ error: "bad id" }, 400);
  const g = await loadGuard(env, true);
  const r = g.items[id] || g.shops[id];
  if (!r) return json({ error: "unknown" }, 404);
  if (r.child || (r.store && g.shops[r.store]?.child)) return json({ error: "child" }, 403);
  const data = g.items[id] ? await node("web_product_photo", { id, n }) : await node("web_store_banner", id);
  return json({ data: typeof data === "string" ? data : "" });
}

/** Asks the node to hide (or show again) a whole shop for its gateway too (postbox.py /hide). */
async function nodeHide(env, store, hide) {
  if (!env.GUARD_NODE_KEY || !env.NODE_ORIGIN) return;
  await fetch(new URL("/hide", env.NODE_ORIGIN), { method: "POST", headers: { "content-type": "application/json", "x-guard-key": env.GUARD_NODE_KEY },
    body: JSON.stringify({ store, hide }) });
}
