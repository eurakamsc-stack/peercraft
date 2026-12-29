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
// KV (binding MEMBERS): "away" = { <store>: { at, why } }, awaykey:<store> = sha256(token).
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

// The map, kept for 15 seconds per Worker copy (like the guard state), so pages do not read KV each time.
let memo = {}, memoAt = 0;
export async function loadAway(env, fresh = false) {
  if (!env.MEMBERS) return (memo = {});
  if (!fresh && Date.now() - memoAt < 15_000) return memo;
  const v = await env.MEMBERS.get("away", { type: "json" }).catch(() => null);
  memo = v && typeof v === "object" ? v : {};
  memoAt = Date.now();
  return memo;
}
/** true when the shop is hidden because its seller left (sync: uses the last loadAway). */
export const isAway = id => !!id && Object.prototype.hasOwnProperty.call(memo, id);
async function setAway(env, store, rec) {
  const m = { ...(await loadAway(env, true)) };
  if (rec) m[store] = rec; else delete m[store];
  await env.MEMBERS.put("away", JSON.stringify(m));
  memo = m; memoAt = Date.now();
  // Apps read the hidden list from a 5-minute copy (guardHidden): drop it so they see this soon.
  if (typeof caches !== "undefined") await caches.default.delete(new Request("https://peer-craft.com/api/guard/hidden?v=2")).catch(() => {});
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
  return json({ away: (await loadAway(env, true))[b.store] || null });
}

export async function awayBack(env, request, owns) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const had = (await loadAway(env, true))[b.store];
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
