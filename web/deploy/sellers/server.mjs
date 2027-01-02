// PeerCraft "shop in the browser" (seller-host).
//
// A seller who doesn't want to install the desktop app signs in on the website with an e-mail
// code. This service then runs that seller's own Holochain agent on the node's conductor: one
// installed app (same peercraft.happ, same network) and one agent key per seller. The browser
// sends the seller's zome calls here; they are made as that seller's agent. The shop is a normal
// PeerCraft shop on the Holochain network, side by side with the desktop shops.
//
// The agent key stays in the node's keystore (that is the difference from the desktop app, and the
// sign-up page says so). A seller can take the shop home at any time: full backup in the browser,
// restore in the desktop app, then the usual shop move (ui/src/lib/movekey.ts) and "close this
// browser shop" here, which removes the agent's app from the node.
//
//   POST /sell/api/code    {email}                  e-mail a 6-digit sign-in code
//   POST /sell/api/login   {email, code, agree?}    session cookie; first time: makes the agent
//   POST /sell/api/logout
//   GET  /sell/api/me                               {email, agent, created}
//   POST /sell/api/email   {email}                  change of e-mail: one code to the old, one to the new address
//   POST /sell/api/emailok {old, new}               both codes right: the account moves to the new address
//   POST /sell/api/zome    msgpack {fn, payload}    msgpack result (the app's own zome calls)
//   GET  /sell/api/signals                          server-sent events (base64 msgpack signals)
//   GET  /sell/api/kv  PUT /sell/api/kv {k: v|null} the app's own settings ("peercraft.*" keys)
//   POST /sell/api/old     msgpack {n, fn, payload} reads the seller's shop on an earlier network (big update)
//   POST /sell/api/olddone {n, what: "shop"|"hist"} that part was brought over
//   GET  /sell/api/hists  POST /sell/api/hist {version, op, text?}  copies of earlier orders, messages, reviews
//   POST /sell/api/close   {confirm: "CLOSE"}       remove this browser shop's agent from the node
//   GET  /sell/api/accounts  POST /sell/api/pause {id, on}   owner page, through the website only
//   GET  /sell/api/health                           counts only
//   GET  /sell/*                                    the seller app (ui/ built for the web)
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { AppWebsocket, encodeHashToBase64, decodeHashFromBase64 } from "@holochain/client";
import { Room, ROOM_SIZE, ORIGIN_TAG } from "./rooms.mjs";
import { encode, decode } from "@msgpack/msgpack";
import sharp from "sharp";

const env = process.env;
const PORT = Number(env.SELLER_PORT || 8095);
const HAPP_PATH = env.HAPP_PATH || "/happ/peercraft.happ";
const NETWORK_SEED = env.NETWORK_SEED || "";
const DATA = env.SELLER_DATA || "/data/sellers";
const UI_DIR = env.SELLER_UI || path.join(path.dirname(new URL(import.meta.url).pathname), "ui");
const SHOW_CODE = env.SELLER_SHOW_CODE === "1"; // test site only: the code is shown on screen
const MAX_SELLERS = Number(env.SELLER_MAX || 50);
const INSECURE = env.SELLER_INSECURE === "1"; // local tests over http
const ORIGINS = (env.SELLER_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
// Real site: this service can be reached only through the website's Worker (server/Caddyfile), so
// the sign-in code is handed to the Worker in the answer ("mail"); it e-mails the code and removes
// it before the visitor gets the answer (web/src/sell.js). Never set this where browsers can reach
// the service directly.
const VIA_SITE = env.SELLER_VIA_SITE === "1";
// New sign-ups (e-mails without a shop yet) asking for a code in a day, all together: a flood of
// made-up addresses must not use up the site's daily e-mails. Sellers with a shop always get theirs.
const NEW_CODES_DAY = Number(env.SELLER_NEW_CODES_DAY || 40);
const IDLE_MS = 15 * 60_000;
const SESSION_DAYS = 30;
const ROLE = "marketplace", ZOME = "marketplace";
// Functions only the website's node may use, or that make no sense for a seller's own agent.
const DENY = new Set(["hide_store", "unhide_store", "web_moderate", "init", "post_commit", "recv_remote_signal"]);

const log = (...a) => console.log("[sellers]", ...a);
fs.mkdirSync(path.join(DATA, "kv"), { recursive: true });

// ---------- small files ----------
function readJson(f, dflt) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return dflt; } }
function writeJson(f, v) { const t = f + ".tmp"; fs.writeFileSync(t, JSON.stringify(v), { mode: 0o600 }); fs.renameSync(t, f); }
const SELLERS_F = path.join(DATA, "sellers.json"), SESSIONS_F = path.join(DATA, "sessions.json");
const db = readJson(SELLERS_F, { sellers: {}, byEmail: {} });
const sessions = readJson(SESSIONS_F, {});
const saveDb = () => writeJson(SELLERS_F, db);
let sessTimer; const saveSessions = () => { clearTimeout(sessTimer); sessTimer = setTimeout(() => writeJson(SESSIONS_F, sessions), 500); };
const sha = s => crypto.createHash("sha256").update(s).digest("hex");

// ---------- Holochain ----------
const rooms = [];
function room(n) {
  if (!rooms[n]) {
    const r = (rooms[n] = new Room(n, DATA));
    r.onReset = () => {
      for (const [id, l] of live) if (db.sellers[id]?.room === n) live.delete(id);
      for (const [app, e] of oldLive) if (e.room === n) oldLive.delete(app);
      setTimeout(() => r.start().catch(e => log(`room ${n} restart failed`, e?.message)), 2000);
    };
  }
  return rooms[n];
}
/** Agent keys ever made in a room. A closed shop's key stays in the keystore (Holochain can't erase
 *  one), so closed shops still take a place: the 49th key would stop every shop in the room. */
const keysIn = n => Math.max(db.keys?.[n] || 0, Object.values(db.sellers).filter(s => s.room === n).length);
/** The room for a new seller: the first one with space left, or a new one. */
function freeRoom() {
  for (let n = 0; ; n++) if (keysIn(n) < ROOM_SIZE) return n;
}

/** Makes a new seller's own agent and installs PeerCraft for it (same hApp, same network). */
async function createAgent(id) {
  const n = freeRoom(), r = room(n);
  (db.keys ||= {})[n] = keysIn(n) + 1; saveDb(); // counted first, so two sign-ups at once or a failed one count too
  const agent = await r.call(a => a.generateAgentPubKey());
  const app = `seller-${id}`;
  await r.call(a => a.installApp({ source: { type: "path", value: HAPP_PATH }, agent_key: agent, installed_app_id: app,
    ...(NETWORK_SEED ? { network_seed: NETWORK_SEED } : {}) }));
  await r.call(a => a.enableApp({ installed_app_id: app }));
  // A new room needs a minute to join the network before its first seller can read anything:
  // start the next one while this one still has a few places left.
  const used = keysIn(n);
  if (used >= ROOM_SIZE - 3) room(n + 1).start().catch(e => log(`room ${n + 1} early start failed`, e?.message));
  return { app, room: n, agent: encodeHashToBase64(agent), seed: NETWORK_SEED };
}

// A new big version starts a new network (its seed changes). The seller keeps the same key and
// account and gets PeerCraft installed again on the new network. The installation on the earlier
// network stays in the room, switched off: the seller's own screens read the shop, orders, messages
// and reviews from it ("POST old") and put them back (ui/src/lib/webcarry.ts). `before` lists the
// earlier networks, oldest first: [{app, seed, at, shop?, hist?}] (shop/hist: when each was brought over).
const KEEP_OLD_MS = 90 * 86400_000;
async function followNetwork(id) {
  const s = db.sellers[id];
  if (!NETWORK_SEED || (s.seed ?? NETWORK_SEED) === NETWORK_SEED) { if (!s.seed) { s.seed = NETWORK_SEED; saveDb(); } return; }
  const r = room(s.room), agent = decodeHashFromBase64(s.agent);
  const app = `seller-${id}-${crypto.randomBytes(3).toString("hex")}`;
  await r.call(a => a.disableApp({ installed_app_id: s.app })).catch(() => {});
  await r.call(a => a.installApp({ source: { type: "path", value: HAPP_PATH }, agent_key: agent, installed_app_id: app, network_seed: NETWORK_SEED }));
  await r.call(a => a.enableApp({ installed_app_id: app }));
  (s.before ||= []).push({ app: s.app, seed: s.seed, at: Date.now() });
  Object.assign(s, { app, seed: NETWORK_SEED }); saveDb();
  log("seller moved to the new network", id);
}
/** "PeerCraft-1.x.x" is big version "1" (as in the desktop app); a test network keeps its whole name. */
const versionOf = seed => String(seed || "").replace(/^PeerCraft( Test)?-/, "").replace(/(\.x)+$/, "").replace(/[^\w.-]/g, "") || "0";

/** A connection to one installed app of a seller. */
async function openApp(s, app) {
  const r = room(s.room), port = await r.appInterface();
  const { token } = await r.call(a => a.issueAppAuthenticationToken({ installed_app_id: app, single_use: true, expiry_seconds: 30 }));
  const ws = await AppWebsocket.connect({ url: new URL(`ws://127.0.0.1:${port}`), token, wsClientOptions: { origin: ORIGIN_TAG } });
  const info = await ws.appInfo();
  const cell = info.cell_info[ROLE].find(c => c.type === "provisioned").value.cell_id;
  await r.call(a => a.authorizeSigningCredentials(cell));
  return { ws, cell };
}
const oldLive = new Map(); // app id -> { p: Promise<{ws, cell}>, used, room }
function oldApp(s, b) {
  let e = oldLive.get(b.app);
  if (!e) {
    e = { room: s.room, p: room(s.room).call(a => a.enableApp({ installed_app_id: b.app })).then(() => openApp(s, b.app)) };
    oldLive.set(b.app, e);
    e.p.then(({ ws }) => ws.client.socket.addEventListener?.("close", () => { if (oldLive.get(b.app) === e) oldLive.delete(b.app); }), () => oldLive.delete(b.app));
  }
  e.used = Date.now();
  return e.p;
}
/** Switched off again when nobody reads it: it would use the room's memory for nothing. */
async function closeOld(app) {
  const e = oldLive.get(app);
  if (!e) return;
  oldLive.delete(app);
  await e.p.then(({ ws }) => ws.client.close?.()).catch(() => {});
  await room(e.room).call(a => a.disableApp({ installed_app_id: app })).catch(x => log("old network off", x?.message));
}
setInterval(() => { for (const [app, e] of oldLive) if (Date.now() - e.used > 10 * 60_000) closeOld(app); }, 60_000).unref();
// Once everything was brought over, the earlier installation stays 90 days more, then goes.
setInterval(async () => {
  for (const s of Object.values(db.sellers)) for (const b of [...(s.before || [])]) {
    if (!b.shop || !b.hist || Date.now() - Math.max(b.shop, b.hist) < KEEP_OLD_MS) continue;
    await closeOld(b.app);
    try { await room(s.room).call(a => a.uninstallApp({ installed_app_id: b.app, force: true })); } catch (e) { log("old network uninstall", e?.message); continue; }
    s.before = s.before.filter(x => x !== b); saveDb();
  }
}, 6 * 3600_000).unref();

// The readable copy of an earlier network's orders, messages and reviews, as the desktop app keeps
// one on the seller's computer (desktop/pc-history.ts). Locked with a key made from the
// conductor's passphrase: it holds buyers' addresses.
const histDir = id => path.join(DATA, "hist", id);
let histKey; const keyForHist = () => (histKey ||= crypto.scryptSync(env.CONDUCTOR_PASSPHRASE || "local", "peercraft-seller-history-1", 32));
function lockHist(data) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keyForHist(), iv);
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function openHist(buf) {
  const d = crypto.createDecipheriv("aes-256-gcm", keyForHist(), buf.subarray(0, 12));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}
const okVersion = v => typeof v === "string" && /^[\w-][\w.-]{0,60}$/.test(v);

const live = new Map(); // seller id -> { ws, cell, used, listeners:Set }
const opening = new Map(); // seller id -> Promise of the entry while it connects
// Reads that answer the same for every seller (the network's public catalogue). One answer is
// shared by all browser sellers for a short while, and the shop list is kept fresh in the
// background, so the first open of a page does not wait for the network each time.
const PUBLIC = new Set(["get_all_stores", "get_all_products", "get_latest_store", "get_latest_product", "get_products_for_store",
  "get_reviews_for_product", "get_review_reply", "get_media", "get_moderated", "get_carried_reviews", "get_original_product_hash", "get_original_store"]);
const SHELF_MS = 30_000;
const shelf = new Map();
// Any change by any seller forgets everything, before and after it, so no answer read while
// the change was being made is kept.
let gen = 0;
function forget() { gen++; shelf.clear(); }
const keyOf = (fn, payload) => fn + ":" + Buffer.from(encode(payload ?? null)).toString("base64");
async function shared(fn, payload, call) {
  const key = keyOf(fn, payload);
  const k = shelf.get(key);
  if (k && Date.now() - k.at < SHELF_MS) return k.p;
  const p = call(), g = gen;
  shelf.set(key, { at: Date.now(), p });
  p.then(() => { if (g !== gen && shelf.get(key)?.p === p) shelf.delete(key); }, () => { if (shelf.get(key)?.p === p) shelf.delete(key); });
  return p;
}
setInterval(() => {
  // Keep the shop and listing lists warm while anyone is signed in.
  const l = [...live.values()].sort((a, b) => b.used - a.used)[0];
  if (!l || Date.now() - l.used > 15 * 60_000) return;
  for (const fn of ["get_all_stores", "get_all_products"]) {
    const g = gen, p = l.ws.callZome({ cell_id: l.cell, zome_name: ZOME, fn_name: fn, payload: null }, 60_000);
    p.then(() => { if (g === gen) shelf.set(keyOf(fn, null), { at: Date.now(), p }); }, () => {});
  }
}, 20_000).unref();

// The listings list: each listing keeps its photos inside it (up to 5 of about 200 KB), so a
// shop of 130 listings is over 100 MB. For lists the browser asks for LIGHT: the same record
// with small copies of the photos. Each small copy is marked "pc=<listing>.<n>", which is not a
// valid photo for the network, so a light copy can never be saved over the real photos: the app
// puts the real photos back before saving (ui/src/lib/api.ts unlight).
const LIGHT = "get_latest_product_light";
const thumbs = new Map();
async function thumb(dataUrl, px) {
  const key = px + ":" + crypto.createHash("sha1").update(dataUrl).digest("base64");
  if (thumbs.has(key)) return thumbs.get(key);
  const m = /^data:image\/([a-z+]+);base64,/.exec(dataUrl);
  // If a photo can't be made smaller, the list gets it whole (still marked).
  let out = m ? dataUrl.slice(m[0].length) : "R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==", type = m ? m[1] : "gif";
  if (m) {
    try {
      const buf = await sharp(Buffer.from(dataUrl.slice(m[0].length), "base64"), { animated: false })
        .rotate().resize(px, px, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
      out = buf.toString("base64"); type = "jpeg";
    } catch {}
  }
  const v = { out, type };
  if (thumbs.size > 4000) thumbs.delete(thumbs.keys().next().value);
  thumbs.set(key, v);
  return v;
}
async function light(payload, rec) {
  const bytes = rec?.entry?.Present?.entry;
  if (!(bytes instanceof Uint8Array) || !(payload instanceof Uint8Array)) return rec;
  let p;
  try { p = decode(bytes); } catch { return rec; }
  if (!p || typeof p !== "object" || typeof p.cover_image !== "string") return rec;
  const id = encodeHashToBase64(payload);
  const mark = async (src, i, px) => {
    if (!src) return src;
    const t = await thumb(src, px);
    return `data:image/${t.type};pc=${id}.${i};base64,${t.out}`;
  };
  const lightP = { ...p, cover_image: await mark(p.cover_image, 0, 360),
    images: await Promise.all((p.images ?? []).map((x, i) => mark(x, i + 1, 160))) };
  return { ...rec, entry: { ...rec.entry, Present: { ...rec.entry.Present, entry: encode(lightP) } } };
}

// Light listings are kept for an hour (refreshed in the background after 2 minutes), so opening
// Listings again, or after the dashboard, does not wait for the network. A change to a listing
// made here drops it at once. One read of a whole list ("..._products_light") saves a request
// per listing, and reading a shop's list starts reading its listings in the background.
const LIGHTS = "get_latest_products_light";
const LIGHT_FRESH = 120_000, LIGHT_KEEP = 3_600_000;
const lightShelf = new Map(), lightGen = new Map();
let lightBusy = 0; const lightWait = [];
async function slot(f) {
  while (lightBusy >= 6) await new Promise(r => lightWait.push(r));
  lightBusy++;
  try { return await f(); } finally { lightBusy--; lightWait.shift()?.(); }
}
function fetchLight(h, k, read) {
  const g = lightGen.get(k) ?? 0, had = lightShelf.get(k);
  const p = slot(() => read(h)).then(rec => light(h, rec));
  const ent = { at: Date.now(), p };
  if (!had) lightShelf.set(k, ent);
  p.then(() => {
    if ((lightGen.get(k) ?? 0) !== g) { if (lightShelf.get(k) === ent) lightShelf.delete(k); return; }
    lightShelf.set(k, ent);
    if (lightShelf.size > 3000) lightShelf.delete(lightShelf.keys().next().value);
  }, () => { if (lightShelf.get(k) === ent) lightShelf.delete(k); if (had) had.again = false; });
  return p;
}
function lightOne(h, read) {
  if (!(h instanceof Uint8Array)) return Promise.resolve(null);
  const k = encodeHashToBase64(h), e = lightShelf.get(k), age = e ? Date.now() - e.at : Infinity;
  if (age < LIGHT_KEEP) {
    if (age > LIGHT_FRESH && !e.again) { e.again = true; fetchLight(h, k, read).catch(() => {}); }
    return e.p;
  }
  return fetchLight(h, k, read);
}
function dropLight(x, depth = 0) {
  if (x instanceof Uint8Array) { if (x.length === 39) { const k = encodeHashToBase64(x); lightGen.set(k, (lightGen.get(k) ?? 0) + 1); lightShelf.delete(k); } return; }
  if (depth < 3 && x && typeof x === "object") for (const v of Object.values(x)) dropLight(v, depth + 1);
}

async function sellerApp(id) {
  const s = db.sellers[id];
  if (!s) throw new Error("no such seller");
  const l = live.get(id);
  if (l) { l.used = Date.now(); return l; }
  if (opening.has(id)) return opening.get(id);
  const p = (async () => {
    await followNetwork(id);
    const { ws, cell } = await openApp(s, s.app);
    const entry = { ws, cell, used: Date.now(), listeners: new Set() };
    ws.on("signal", sig => { for (const f of entry.listeners) f(sig); });
    ws.client.socket.addEventListener?.("close", () => { if (live.get(id) === entry) live.delete(id); });
    live.set(id, entry);
    return entry;
  })().finally(() => opening.delete(id));
  opening.set(id, p);
  return p;
}

setInterval(() => {
  const now = Date.now();
  for (const [id, l] of live) if (now - l.used > IDLE_MS && l.listeners.size === 0) {
    live.delete(id); l.ws.client.close?.().catch?.(() => {});
  }
  for (const [k, s] of Object.entries(sessions)) if (s.exp < now) { delete sessions[k]; saveSessions(); }
}, 60_000).unref();

// ---------- sign-in ----------
const codes = new Map(); // email -> {hash, exp, tries}
const moves = new Map(); // seller id -> {email, old, now, exp, tries}: a change of e-mail waiting for its two codes
const hits = new Map();  // key -> [times]
function limited(key, max, perMs) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < perMs);
  list.push(now); hits.set(key, list);
  return list.length > max;
}
const cleanEmail = e => String(e || "").trim().toLowerCase();
const okEmail = e => e.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

function sessionOf(req) {
  const m = /(?:^|;\s*)pcs=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || "");
  if (!m) return null;
  const s = sessions[sha(m[1])];
  if (!s || s.exp < Date.now() || !db.sellers[s.id]) return null;
  return s;
}
function cookie(token, maxAge) {
  return `pcs=${token}; Path=/sell; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${INSECURE ? "" : "; Secure"}`;
}

// ---------- http ----------
function send(res, status, body, headers = {}) {
  const isBin = body instanceof Uint8Array;
  const data = isBin ? body : typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "cache-control": "no-store", "x-content-type-options": "nosniff",
    "content-type": isBin ? "application/msgpack" : typeof body === "string" ? "text/plain; charset=utf-8" : "application/json", ...headers });
  res.end(data);
}
function readBody(req, max) {
  return new Promise((ok, bad) => {
    const parts = []; let n = 0;
    req.on("data", c => { n += c.length; if (n > max) { bad(new Error("too large")); req.destroy(); } else parts.push(c); });
    req.on("end", () => ok(Buffer.concat(parts))); req.on("error", bad);
  });
}
const ip = req => String((VIA_SITE && req.headers["x-pc-client"]) || req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return false;
  if (ORIGINS.includes(o)) return true;
  try { return new URL(o).host === req.headers.host; } catch { return false; }
}

const api = {
  async "POST code"(req, res) {
    const { email: raw, lang } = JSON.parse(await readBody(req, 2000));
    const email = cleanEmail(raw);
    if (!okEmail(email)) return send(res, 400, { error: "email" });
    if (limited("ip:" + ip(req), Number(env.SELLER_CODES_PER_IP || 10), 3600_000) || limited("mail:" + email, 5, 3600_000)) return send(res, 429, { error: "wait" });
    if (!db.byEmail[email] && Object.keys(db.sellers).length >= MAX_SELLERS) return send(res, 503, { error: "full" });
    if (!SHOW_CODE && !VIA_SITE) return send(res, 502, { error: "mail" });
    if (!db.byEmail[email] && limited("new", NEW_CODES_DAY, 86400_000)) return send(res, 503, { error: "full" });
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    codes.set(email, { hash: sha(email + ":" + code), exp: Date.now() + 10 * 60_000, tries: 0 });
    // Whether this e-mail already has a shop is not said here: anyone can type anyone's e-mail.
    send(res, 200, { ok: true, ...(SHOW_CODE ? { code } : { mail: { to: email, code, lang: String(lang || "en").slice(0, 5) } }) });
  },
  async "POST login"(req, res) {
    const { email: raw, code, agree } = JSON.parse(await readBody(req, 2000));
    const email = cleanEmail(raw), c = codes.get(email);
    if (limited("login:" + ip(req), Number(env.SELLER_CODES_PER_IP || 10) * 3, 3600_000)) return send(res, 429, { error: "wait" });
    if (!c || c.exp < Date.now() || ++c.tries > 5) { codes.delete(email); return send(res, 400, { error: "code" }); }
    if (sha(email + ":" + String(code || "").trim()) !== c.hash) return send(res, 400, { error: "code" });
    let id = db.byEmail[email];
    if (!id) {
      if (agree !== true) return send(res, 400, { error: "agree" });
      if (Object.keys(db.sellers).length >= MAX_SELLERS) return send(res, 503, { error: "full" });
      id = crypto.randomBytes(9).toString("base64url");
      const made = await createAgent(id);
      db.sellers[id] = { email, ...made, created: Date.now(), agreed: Date.now() };
      db.byEmail[email] = id; saveDb();
      log("new browser seller", id);
    }
    codes.delete(email);
    const token = crypto.randomBytes(32).toString("base64url");
    sessions[sha(token)] = { id, exp: Date.now() + SESSION_DAYS * 86400_000 }; saveSessions();
    sellerApp(id).catch(e => log("warm-up failed", id, e?.message));
    send(res, 200, { ok: true }, { "set-cookie": cookie(token, SESSION_DAYS * 86400) });
  },
  async "POST logout"(req, res) {
    const m = /(?:^|;\s*)pcs=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || "");
    if (m) { delete sessions[sha(m[1])]; saveSessions(); }
    send(res, 200, { ok: true }, { "set-cookie": cookie("x".repeat(20), 0) });
  },
  async "GET me"(req, res, s) {
    const d = db.sellers[s.id];
    // First opening after a big update: the answer must already name the earlier network (`before`).
    if (NETWORK_SEED && d.seed && d.seed !== NETWORK_SEED) await sellerApp(s.id);
    send(res, 200, { email: d.email, agent: d.agent, created: d.created, canMoveEmail: true, paused: !!d.paused,
      // Earlier networks whose shop or history was not brought over yet (n: place in the list).
      before: (d.before || []).map((b, n) => ({ n, version: versionOf(b.seed), shop: !!b.shop, hist: !!b.hist })).filter(b => !b.shop || !b.hist) });
  },
  // Reading the seller's own shop, orders and messages on an earlier network (and leaving the one
  // note there that proves old and new shop are the same seller's: ui/src/lib/history.ts).
  async "POST old"(req, res, s) {
    if (limited("zome:" + s.id, 1200, 60_000)) return send(res, 429, { error: "wait" });
    const { n, fn, payload } = decode(await readBody(req, 1024 * 1024)), d = db.sellers[s.id];
    const b = Number.isInteger(n) ? d.before?.[n] : null;
    const read = typeof fn === "string" && /^(get|list|read|is|open)_[a-z0-9_]{1,60}$/.test(fn) && !DENY.has(fn);
    if (!b || !(read || (fn === "add_note" && payload?.kind === "carry-key"))) { log("old network: not allowed", String(fn).slice(0, 64)); return send(res, 400, { error: "fn" }); }
    try {
      const l = await oldApp(d, b);
      send(res, 200, encode({ ok: await l.ws.callZome({ cell_id: l.cell, zome_name: ZOME, fn_name: fn, payload: payload ?? null }, 60_000) }));
    } catch (e) { send(res, 200, encode({ err: String(e?.message ?? e).slice(0, 2000) })); }
  },
  async "POST olddone"(req, res, s) {
    const { n, what } = JSON.parse(await readBody(req, 500)), d = db.sellers[s.id], b = Number.isInteger(n) ? d.before?.[n] : null;
    if (!b || (what !== "shop" && what !== "hist")) return send(res, 400, { error: "what" });
    b[what] ||= Date.now(); saveDb();
    if (b.shop && b.hist) closeOld(b.app);
    send(res, 200, { ok: true });
  },
  async "GET hists"(req, res, s) {
    let l = []; try { l = fs.readdirSync(histDir(s.id)); } catch {}
    send(res, 200, { list: l.filter(f => f.endsWith(".bin")).map(f => ({ version: f.slice(0, -4), now: false, size: fs.statSync(path.join(histDir(s.id), f)).size })) });
  },
  async "POST hist"(req, res, s) {
    const { version, op, text } = JSON.parse(await readBody(req, 64 * 1024 * 1024));
    if (!okVersion(version)) return send(res, 400, { error: "version" });
    const f = path.join(histDir(s.id), version + ".bin");
    if (op === "save") {
      if (typeof text !== "string") return send(res, 400, { error: "text" });
      fs.mkdirSync(histDir(s.id), { recursive: true });
      fs.writeFileSync(f + ".tmp", lockHist(zlib.gzipSync(text)), { mode: 0o600 }); fs.renameSync(f + ".tmp", f);
    } else if (op === "remove") fs.rmSync(f, { force: true });
    else if (op === "get") {
      if (!fs.existsSync(f)) return send(res, 200, { text: null });
      return send(res, 200, { text: zlib.gunzipSync(openHist(fs.readFileSync(f))).toString("utf8") });
    } else return send(res, 400, { error: "op" });
    send(res, 200, { ok: true });
  },
  // Change of e-mail. Both addresses must answer: the old one, so a browser left open somewhere is not
  // enough to take a shop; the new one, so a typing mistake can't lock the seller out.
  async "POST email"(req, res, s) {
    const { email: raw, lang } = JSON.parse(await readBody(req, 2000));
    const email = cleanEmail(raw), d = db.sellers[s.id];
    if (!okEmail(email) || email === d.email) return send(res, 400, { error: "email" });
    if (limited("ip:" + ip(req), Number(env.SELLER_CODES_PER_IP || 10), 3600_000) || limited("move:" + s.id, 5, 3600_000) || limited("mail:" + email, 5, 3600_000)) return send(res, 429, { error: "wait" });
    if (!SHOW_CODE && !VIA_SITE) return send(res, 502, { error: "mail" });
    const make = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const a = make(), b = make(), l = String(lang || "en").slice(0, 5);
    moves.set(s.id, { email, old: sha(s.id + ":old:" + a), now: sha(s.id + ":new:" + b), exp: Date.now() + 10 * 60_000, tries: 0 });
    send(res, 200, { ok: true, ...(SHOW_CODE ? { old: a, new: b } : { mail: [{ to: d.email, code: a, lang: l, kind: "old" }, { to: email, code: b, lang: l, kind: "new" }] }) });
  },
  async "POST emailok"(req, res, s) {
    const { old, new: now } = JSON.parse(await readBody(req, 500));
    const m = moves.get(s.id), d = db.sellers[s.id];
    if (!m || m.exp < Date.now() || ++m.tries > 5) { moves.delete(s.id); return send(res, 400, { error: "code" }); }
    if (sha(s.id + ":old:" + String(old || "").trim()) !== m.old || sha(s.id + ":new:" + String(now || "").trim()) !== m.now) return send(res, 400, { error: "code" });
    moves.delete(s.id);
    // Said only now, to someone who can read that mailbox: it has a browser shop of its own.
    if (db.byEmail[m.email]) return send(res, 409, { error: "used" });
    codes.delete(d.email); codes.delete(m.email);
    delete db.byEmail[d.email]; d.email = m.email; db.byEmail[m.email] = s.id; saveDb();
    // Every other browser signs in again, with the new address.
    for (const [k, x] of Object.entries(sessions)) if (x.id === s.id && x !== s) delete sessions[k];
    saveSessions();
    log("browser seller changed e-mail", s.id);
    send(res, 200, { ok: true });
  },
  async "POST zome"(req, res, s) {
    if (limited("zome:" + s.id, 1200, 60_000)) return send(res, 429, { error: "wait" });
    const { fn, payload } = decode(await readBody(req, 12 * 1024 * 1024));
    if (typeof fn !== "string" || !/^[a-z0-9_]{1,64}$/.test(fn) || DENY.has(fn)) return send(res, 400, { error: "fn" });
    // Paused by the owner: nothing new goes up; orders, messages, reading and backups go on.
    if (db.sellers[s.id].paused && (fn === "create_store" || fn === "create_product")) return send(res, 200, encode({ err: "PeerCraft paused this account" }));
    const call = async (name = fn, pl = payload) => {
      const run = async () => { const l = await sellerApp(s.id); return l.ws.callZome({ cell_id: l.cell, zome_name: ZOME, fn_name: name, payload: pl ?? null }, 60_000); };
      try { return await run(); }
      catch (e) {
        if (!/closed|WebsocketClosed|socket/i.test(String(e?.message ?? e))) throw e;
        live.delete(s.id); return run();
      }
    };
    try {
      let out;
      const read = h => shared("get_latest_product", h, () => call("get_latest_product", h));
      if (fn === LIGHT) out = await lightOne(payload, read);
      else if (fn === LIGHTS) {
        if (!Array.isArray(payload) || payload.length > 100) return send(res, 400, { error: "list" });
        out = await Promise.all(payload.map(h => lightOne(h, read).catch(() => null)));
      } else if (PUBLIC.has(fn)) {
        out = await shared(fn, payload, call);
        if (fn === "get_products_for_store" && Array.isArray(out)) for (const l of out) lightOne(l?.target, read).catch(() => {});
      } else if (!fn.startsWith("get_")) { forget(); dropLight(payload); try { out = await call(); } finally { forget(); dropLight(payload); } }
      else out = await call();
      send(res, 200, encode({ ok: out }));
    } catch (e) {
      send(res, 200, encode({ err: String(e?.message ?? e).slice(0, 2000) }));
    }
  },
  async "GET signals"(req, res, s) {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive", "x-accel-buffering": "no" });
    res.write(": hi\n\n");
    const l = await sellerApp(s.id);
    const f = sig => { try { res.write(`data: ${Buffer.from(encode(sig)).toString("base64")}\n\n`); } catch {} };
    l.listeners.add(f);
    const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
    req.on("close", () => { clearInterval(ping); l.listeners.delete(f); l.used = Date.now(); });
  },
  async "GET kv"(req, res, s) { send(res, 200, readJson(path.join(DATA, "kv", s.id + ".json"), {})); },
  async "PUT kv"(req, res, s) {
    const f = path.join(DATA, "kv", s.id + ".json");
    const kv = readJson(f, {}), change = JSON.parse(await readBody(req, 4 * 1024 * 1024));
    for (const [k, v] of Object.entries(change)) {
      if (!k.startsWith("peercraft") || k.length > 120) continue;
      if (v === null) delete kv[k]; else if (typeof v === "string") kv[k] = v;
    }
    const size = JSON.stringify(kv).length;
    if (size > 8 * 1024 * 1024) return send(res, 413, { error: "full" });
    writeJson(f, kv); send(res, 200, { ok: true, size });
  },
  async "POST close"(req, res, s) {
    const { confirm } = JSON.parse(await readBody(req, 500));
    if (confirm !== "CLOSE") return send(res, 400, { error: "confirm" });
    const d = db.sellers[s.id];
    live.get(s.id)?.ws?.client?.close?.().catch?.(() => {}); live.delete(s.id);
    await room(d.room).call(a => a.uninstallApp({ installed_app_id: d.app, force: true })).catch(e => log("uninstall", e?.message));
    for (const b of d.before || []) { await closeOld(b.app); await room(d.room).call(a => a.uninstallApp({ installed_app_id: b.app, force: true })).catch(e => log("uninstall", e?.message)); }
    fs.rmSync(histDir(s.id), { recursive: true, force: true });
    delete db.byEmail[d.email]; delete db.sellers[s.id]; saveDb();
    fs.rmSync(path.join(DATA, "kv", s.id + ".json"), { force: true });
    for (const [k, x] of Object.entries(sessions)) if (x.id === s.id) delete sessions[k];
    saveSessions(); moves.delete(s.id);
    log("browser shop closed", s.id);
    send(res, 200, { ok: true }, { "set-cookie": cookie("x".repeat(20), 0) });
  },
  // For the website only (the Worker refuses this address to visitors): which shops are browser shops.
  async "GET shops"(req, res) {
    const agents = new Set(Object.values(db.sellers).map(s => s.agent)), id = Object.keys(db.sellers)[0];
    if (!id) return send(res, 200, { shops: [] });
    const links = await shared("get_all_stores", null, async () => { const l = await sellerApp(id); return l.ws.callZome({ cell_id: l.cell, zome_name: ZOME, fn_name: "get_all_stores", payload: null }, 30_000); });
    send(res, 200, { shops: links.filter(l => agents.has(encodeHashToBase64(l.author))).map(l => encodeHashToBase64(l.target)) });
  },
  // For the owner page, through the website only (real site: Caddy lets in nobody else). The test node
  // is open to everyone, so there the addresses are covered.
  async "GET accounts"(req, res) {
    const hide = e => e.replace(/^(.).*@(.).*(\.[^.]+)$/, "$1…@$2…$3"), last = {};
    for (const s of Object.values(sessions)) last[s.id] = Math.max(last[s.id] || 0, s.exp - SESSION_DAYS * 86400_000);
    const id = Object.keys(db.sellers)[0], shops = {};
    if (id) {
      const links = await shared("get_all_stores", null, async () => { const l = await sellerApp(id); return l.ws.callZome({ cell_id: l.cell, zome_name: ZOME, fn_name: "get_all_stores", payload: null }, 30_000); }).catch(() => null);
      for (const l of links || []) shops[encodeHashToBase64(l.author)] ??= encodeHashToBase64(l.target);
    }
    send(res, 200, { max: MAX_SELLERS, accounts: Object.entries(db.sellers).map(([k, d]) => ({ id: k, paused: !!d.paused, email: VIA_SITE ? d.email : hide(d.email), created: d.created, seen: last[k] || 0, shop: shops[d.agent] || "" })) });
  },
  async "POST pause"(req, res) {
    const { id, on } = JSON.parse(await readBody(req, 500)), d = Object.hasOwn(db.sellers, id) ? db.sellers[id] : null;
    if (!d || typeof on !== "boolean") return send(res, 404, { error: "unknown" });
    if (on) d.paused = Date.now(); else delete d.paused;
    saveDb(); log(on ? "browser account paused" : "pause ended", id);
    send(res, 200, { ok: true });
  },
  async "GET health"(req, res) {
    send(res, 200, { sellers: Object.keys(db.sellers).length, max: MAX_SELLERS, rooms: rooms.filter(Boolean).length, active: live.size });
  },
};
const OPEN = new Set(["POST code", "POST login", "POST logout", "GET health", "GET shops", "GET accounts", "POST pause"]);

// ---------- static seller app ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".woff2": "font/woff2", ".ico": "image/x-icon" };
function serveStatic(req, res, rel) {
  let f = path.normalize(path.join(UI_DIR, rel));
  if (!f.startsWith(UI_DIR)) return send(res, 404, "not found");
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(UI_DIR, "index.html");
  if (!fs.existsSync(f)) return send(res, 404, "not built");
  const isIndex = f.endsWith("index.html");
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream",
    "cache-control": isIndex ? "no-cache" : "public, max-age=31536000, immutable", "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin", "x-frame-options": "DENY" });
  fs.createReadStream(f).pipe(res);
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname.startsWith("/sell/api/")) {
      const key = `${req.method} ${url.pathname.slice(10)}`;
      const h = api[key];
      if (!h) return send(res, 404, { error: "not found" });
      if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "origin" });
      if (OPEN.has(key)) return await h(req, res);
      const s = sessionOf(req);
      if (!s) return send(res, 401, { error: "signin" });
      return await h(req, res, s);
    }
    if (url.pathname === "/sell") { res.writeHead(301, { location: "/sell/" }); return res.end(); }
    if (url.pathname.startsWith("/sell/") && req.method === "GET") return serveStatic(req, res, url.pathname.slice(6));
    send(res, 404, "not found");
  } catch (e) {
    log("error", req.method, url.pathname, e?.message);
    if (!res.headersSent) send(res, 500, { error: "server" });
  }
}).listen(PORT, () => log(`listening on ${PORT}, ${Object.keys(db.sellers).length} browser sellers`));

// Every room with sellers runs all the time, so their shops stay online like the website node.
for (const n of new Set(Object.values(db.sellers).map(s => s.room))) room(n).start().catch(e => log(`room ${n} failed to start`, e?.message));
const stopAll = () => { for (const r of rooms) r?.stop(); process.exit(0); };
process.on("SIGTERM", stopAll); process.on("SIGINT", stopAll);

