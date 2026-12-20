// Moving a shop to a new computer when the old one is lost.
// A shop is tied to the key of the computer that made it. If that computer breaks, the
// seller restores a backup on a new computer, which makes a NEW shop. This lets the new
// shop take the old one's place: the old shop is hidden (site and apps) and its web
// membership moves over.
//
// Proof: when a shop starts, the app makes a random secret, keeps it (and puts it in
// every backup) and registers only its SHA-256 here, first come first served:
//   POST /api/shop/key   { store, hash }          -> KV shopkey:<store> = hash
//   POST /api/shop/move  { old, new, secret }     -> a move request; the owner approves it
//                                                    (owner page), seeing whether the secret matches
//   GET  /api/shop/moved                          -> { moved: { old: new } } (apps hide old shops)
//   GET/POST /api/owner/moves                     -> requests; POST { old, new, ok } (Bearer OWNER_KEY)
// The owner approves each move, so nobody can hide someone else's shop by registering first.
// KV (binding MEMBERS): shopkey:<store>, "moved" = { old: new }, "moverequests" = [{ old, new, match, at, oldName, newName, status }].
import { loadMembers } from "./members.js";
import { send } from "./mail.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const HEX = /^[0-9a-f]{64}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const movePreflight = () => new Response(null, { headers: cors });

async function sha(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function movedMap(env) {
  const v = env.MEMBERS ? await env.MEMBERS.get("moved", { type: "json" }) : null;
  return v && typeof v === "object" ? v : {};
}
async function body(request) { try { return await request.json(); } catch { return null; } }

export async function shopKey(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "") || !HEX.test(b.hash || "")) return json({ error: "bad request" }, 400);
  const k = "shopkey:" + b.store;
  const have = await env.MEMBERS.get(k);
  if (have) return json({ ok: have === b.hash });
  if (!(await storeExists(b.store))) return json({ error: "unknown shop" }, 404);
  await env.MEMBERS.put(k, b.hash);
  return json({ ok: true });
}

export async function shopMove(env, request, storeExists) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.old || "") || !ID.test(b.new || "") || b.old === b.new || typeof b.secret !== "string" || b.secret.length < 20)
    return json({ error: "bad request" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const rk = "rl:move:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
  if (n >= 10) return json({ error: "slow" }, 429);
  await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  const want = await env.MEMBERS.get("shopkey:" + b.old);
  const match = !!want && want === (await sha(b.secret));
  const st = await storeExists(b.new);
  if (!st) return json({ error: "unknown shop" }, 404);
  const old = await storeExists(b.old);
  const list = await requests(env);
  if (list.some(x => x.old === b.old && x.new === b.new && x.status === "new")) return json({ ok: true, pending: true });
  list.push({ old: b.old, new: b.new, match, at: Date.now(), oldName: (old && old.name) || "", newName: st.name || "", status: "new" });
  await env.MEMBERS.put("moverequests", JSON.stringify(list.slice(-500)));
  if (env.OWNER_EMAIL && env.RESEND_API_KEY) {
    try {
      await send(env, env.OWNER_EMAIL, `Dükkân taşıma isteği: ${st.name || b.new}`,
        `<p>Bir satıcı dükkânını yeni bilgisayara taşımak istiyor.</p><p>Yeni dükkân: <b>${esc(st.name || "")}</b><br>Eski dükkân: <b>${esc((old && old.name) || b.old)}</b><br>Yedekteki gizli anahtar ${match ? "<b style='color:#167a3a'>tutuyor ✓</b>" : "<b style='color:#b91c1c'>tutmuyor ✗</b>"}</p><p><a href="https://peer-craft.com/owner/">Yönetim sayfasında onayla</a></p>`);
    } catch (e) {}
  }
  return json({ ok: true, pending: true });
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
async function requests(env) {
  const v = await env.MEMBERS.get("moverequests", { type: "json" });
  return Array.isArray(v) ? v : [];
}

async function doMove(env, oldId, newId) {
  const moved = await movedMap(env);
  moved[oldId] = newId;
  // A shop moved before points to the newest one too.
  for (const [o, to] of Object.entries(moved)) if (to === oldId) moved[o] = newId;
  await env.MEMBERS.put("moved", JSON.stringify(moved));
  // The web membership (trial start, payments) goes with the shop.
  const m = await loadMembers(env);
  const rec = m.stores[oldId];
  if (rec) {
    const cur = m.stores[newId];
    m.stores[newId] = { ...rec, ...(cur && cur.name ? { name: cur.name } : {}), first: Math.min(rec.first || Date.now(), cur?.first || Date.now()) };
    delete m.stores[newId].moved_to;
    rec.moved_to = newId;
    for (const [sub, id] of Object.entries(m.subs || {})) if (id === oldId) m.subs[sub] = newId;
    await env.MEMBERS.put("members", JSON.stringify(m));
  }
  // The shop's look (colours, banners) goes too, unless the new shop already has one.
  // Listing links are dropped: listings get new ids in the new shop.
  const look = await env.MEMBERS.get("look:" + oldId, { type: "json" });
  if (look && !(await env.MEMBERS.get("look:" + newId))) {
    for (const im of look.banner?.images || []) {
      const { value, metadata } = await env.MEMBERS.getWithMetadata("lookimg:" + oldId + ":" + im.id, { type: "arrayBuffer" });
      if (value) await env.MEMBERS.put("lookimg:" + newId + ":" + im.id, value, { metadata });
      if (im.link && im.link.startsWith("p:")) im.link = "";
    }
    if (look.featured) look.featured.items = (look.featured.items || []).filter(x => !x.startsWith("p:"));
    await env.MEMBERS.put("look:" + newId, JSON.stringify(look));
  }
}

export async function ownerMoves(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const list = await requests(env);
  if (request.method === "POST") {
    const b = await body(request);
    const r = b && list.find(x => x.old === b.old && x.new === b.new && x.status === "new");
    if (!r) return json({ error: "unknown" }, 404);
    r.status = b.ok ? "done" : "rejected";
    if (b.ok) await doMove(env, r.old, r.new);
    await env.MEMBERS.put("moverequests", JSON.stringify(list));
  }
  return json({ requests: list });
}

export async function shopMoved(env) {
  return json({ moved: await movedMap(env) });
}
