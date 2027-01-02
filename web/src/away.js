// A shop whose seller removed PeerCraft from their computer, or closed the shop on purpose,
// disappears from the website and from other people's apps at once. It is HIDDEN, never deleted:
// when the seller opens PeerCraft again the app asks for it back and it shows again.
// There is no "not seen for a long time" rule on purpose (Özge, Dec 29): a seller may be away a year.
//
// How the uninstaller proves it is the shop's own computer: the app makes a second random
// secret, the "farewell token", sends its SHA-256 here once (signed with the shop's move secret,
// see owns() in shoplook.js) and writes { store, token } to a small file next to its data
// (desktop/pc-farewell.ts). The Windows uninstaller and the Linux .deb remove step send that file
// as it is (desktop/farewell-patch.mjs). The token can only HIDE the shop: it cannot move,
// change or open it, so a copied file can do no more than the seller's own "Close my shop" button.
//
//   POST /api/shop/away/key   { store, secret, hash }   -> KV awaykey:<store> = hash
//   POST /api/shop/away       { store, token }          -> hidden, why "uninstall" (uninstaller)
//   POST /api/shop/away       { store, secret }         -> hidden, why "closed" (app button)
//   POST /api/shop/away/state { store, secret }         -> { away: null | { why, at } }
//   POST /api/shop/back       { store, secret }         -> shown again
// The owner can pause a shop by hand (owner page, sell.js ownerBrowser): why "paused", or "paused+closed"
// when the seller had closed it too. Same hiding; only the owner ends it. Nothing ever does this by itself.
// D1 (binding VISITS): away = one row per hidden shop. KV (binding MEMBERS): awaykey:<store> = sha256(token).
//
// What a hidden shop keeps: buyers' order pages and downloads (web_order_status, web_download)
// still work, so nobody loses what they bought. New orders, the shop page, its listings, search
// and the sitemap leave it out (guard.js asks isAway), and /api/guard/hidden lists it, so apps hide it too.
import { send } from "./mail.js";
import { loadMembers } from "./members.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const HEX = /^[0-9a-f]{64}$/;
const WHY = ["uninstall", "closed"];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function body(request) { try { return await request.json(); } catch { return null; } }

// One row per shop in D1 (binding VISITS, table away: store, why, at), so two sellers closing or
// coming back at the same moment never undo each other. Shops hidden before the table existed are
// still in KV "away" (one shared map, no longer written): a row with why "back" takes one out again.
// Without D1 (tests, a site not set up) the KV map is used as before.
// The map is kept for 15 seconds per Worker copy (like the guard state), so pages do not read it each time.
const TABLE = "CREATE TABLE IF NOT EXISTS away (store TEXT PRIMARY KEY, why TEXT NOT NULL, at INTEGER NOT NULL)";
let memo = {}, memoAt = 0, made = false;
async function rows(env) {
  if (!env.VISITS) return null;
  if (!made) { await env.VISITS.prepare(TABLE).run(); made = true; }
  return (await env.VISITS.prepare("SELECT store, why, at FROM away").all()).results || [];
}
export async function loadAway(env, fresh = false) {
  if (!env.MEMBERS && !env.VISITS) return (memo = {});
  if (!fresh && Date.now() - memoAt < 15_000) return memo;
  const v = env.MEMBERS ? await env.MEMBERS.get("away", { type: "json" }).catch(() => null) : null;
  const m = v && typeof v === "object" ? { ...v } : {};
  // When the table can't be read, the last known map stays, or the old list (a hidden shop never shows by mistake).
  let list; try { list = await rows(env); } catch { return Object.keys(memo).length ? memo : (memo = m); }
  for (const r of list || []) { if (r.why === "back") delete m[r.store]; else m[r.store] = { at: r.at, why: r.why }; }
  memo = m;
  memoAt = Date.now();
  return memo;
}
/** true when the shop is hidden because its seller left (sync: uses the last loadAway). */
export const isAway = id => !!id && Object.prototype.hasOwnProperty.call(memo, id);
async function setAway(env, store, rec) {
  if (env.VISITS) {
    await rows(env);
    // Only this shop's own row is written.
    const old = !rec && env.MEMBERS ? await env.MEMBERS.get("away", { type: "json" }).catch(() => ({ [store]: 1 })) : null;
    if (!rec && !(old && old[store])) await env.VISITS.prepare("DELETE FROM away WHERE store = ?1").bind(store).run();
    else await env.VISITS.prepare("INSERT INTO away (store, why, at) VALUES (?1, ?2, ?3) ON CONFLICT(store) DO UPDATE SET why = ?2, at = ?3")
      .bind(store, rec ? rec.why : "back", rec ? rec.at : Date.now()).run();
    await loadAway(env, true);
  } else {
    const m = { ...(await loadAway(env, true)) };
    if (rec) m[store] = rec; else delete m[store];
    await env.MEMBERS.put("away", JSON.stringify(m));
    memo = m; memoAt = Date.now();
  }
  // Apps read the hidden list from a 5-minute copy (guardHidden): drop it so they see this soon.
  if (typeof caches !== "undefined") await caches.default.delete(new Request("https://peer-craft.com/api/guard/hidden?v=2")).catch(() => {});
}

const paused = rec => !!rec && String(rec.why).startsWith("paused");
/** The owner's pause button. Ending it puts back what the seller had chosen (open or closed). */
export async function pauseShop(env, store, on) {
  const had = (await loadAway(env, true))[store];
  if (on === paused(had)) return;
  const closed = !!had && (had.why === "closed" || had.why === "paused+closed");
  await setAway(env, store, on ? { at: Date.now(), why: closed ? "paused+closed" : "paused" } : closed ? { at: Date.now(), why: "closed" } : null);
}

export async function awayKey(env, request, owns) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "") || !HEX.test(b.hash || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const k = "awaykey:" + b.store;
  if ((await env.MEMBERS.get(k)) !== b.hash) await env.MEMBERS.put(k, b.hash);
  return json({ ok: true });
}

export async function awaySet(env, request, owns, ctx) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  let why = "";
  if (typeof b.token === "string" && b.token.length >= 20) {
    const want = await env.MEMBERS.get("awaykey:" + b.store);
    if (want && want === (await sha(b.token))) why = "uninstall";
  } else if (typeof b.secret === "string" && (await owns(b.store, b.secret))) why = "closed";
  if (!why) return json({ error: "not your shop" }, 403);
  const had = (await loadAway(env, true))[b.store];
  if (paused(had)) {
    if (why === "closed" && had.why === "paused") await setAway(env, b.store, { at: had.at, why: "paused+closed" });
    return json({ ok: true, why });
  }
  if (!had || had.why !== why) await setAway(env, b.store, { at: Date.now(), why });
  if (!had && why === "uninstall" && env.RESEND_API_KEY && env.OWNER_EMAIL) {
    const name = await shopName(env, b.store);
    const mail = send(env, env.OWNER_EMAIL, `Bir satıcı PeerCraft'ı kaldırdı: ${name || "isimsiz dükkân"}`,
      `<p>${esc(name || b.store)} dükkânının sahibi PeerCraft uygulamasını bilgisayarından kaldırdı.</p>` +
      `<p>Dükkân siteden ve diğer uygulamalardan gizlendi, silinmedi. Satıcı PeerCraft'ı yeniden kurup açarsa dükkân kendiliğinden geri gelir.</p>` +
      `<p>Daha önce sipariş verenlerin sipariş sayfaları ve indirmeleri çalışmaya devam ediyor.</p>`).catch(() => {});
    if (ctx) ctx.waitUntil(mail); else await mail;
  }
  return json({ ok: true, why });
}

export async function awayState(env, request, owns) {
  const b = await body(request);
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const rec = (await loadAway(env, true))[b.store];
  return json({ away: rec ? { ...rec, why: paused(rec) ? "paused" : rec.why } : null });
}

export async function awayBack(env, request, owns) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const had = (await loadAway(env, true))[b.store];
  if (paused(had)) return json({ error: "paused" }, 409);
  if (had) await setAway(env, b.store, null);
  return json({ ok: true, was: had || null });
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function shopName(env, store) {
  try {
    const n = (await loadMembers(env)).stores[store]?.name;
    return typeof n === "string" ? n.replace(/[\r\n]+/g, " ").slice(0, 80) : "";
  } catch { return ""; }
}
