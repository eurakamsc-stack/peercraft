import { send } from "./mail.js";
import { loadMembers } from "./members.js";
import { anonWriteOk, anonWrote } from "./budget.js";

// Tells the owner about new downloads and new shops (var OWNER_EMAIL, secret RESEND_API_KEY).
// KV (binding MEMBERS):
//   dl:<ms>:<rand>   one download; metadata { o: win|mac|linux, c: country }. No name, no address.
//   rl:dl:<hash>     the same visitor counts once an hour
//   dlmail:<day>     how many download e-mails went out that day
//   newshop:<store>  the owner was told about this shop
//   GET /api/owner/downloads  totals for the owner page (Bearer OWNER_KEY)
const HOUR = 3600, DAY = 86400_000, MAILS_PER_DAY = 10;
const OS = { win: "Windows", mac: "Mac", linux: "Linux" };
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless|monitor|scan/i;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const country = c => {
  if (!/^[A-Z]{2}$/.test(c || "") || c === "XX") return "";
  try { return new Intl.DisplayNames(["tr"], { type: "region" }).of(c) || c; } catch { return c; }
};
const mail = (title, text) => `<!doctype html><html><body style="margin:0;background:#f3eee7;font-family:Helvetica,Arial,sans-serif;color:#1b1b1b">
<div style="max-width:560px;margin:0 auto;padding:32px 14px"><div style="background:#141414;border-radius:18px 18px 0 0;padding:22px 28px;font-size:22px;font-weight:800;color:#fff"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></div>
<div style="background:#fff;border-radius:0 0 18px 18px;padding:28px"><h1 style="margin:0 0 12px;font-size:22px">${title}</h1><p style="margin:0 0 22px;font-size:15px;line-height:1.6">${text}</p>
<a href="https://peer-craft.com/owner/" style="display:inline-block;background:#ff5b1f;color:#fff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:999px">Yönetim sayfasını aç</a></div></div></body></html>`;
const canMail = env => !!(env.RESEND_API_KEY && env.OWNER_EMAIL);

async function hash(s) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...h.slice(0, 12)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function noteDownload(env, request, os) {
  if (!env.MEMBERS || request.method !== "GET") return;
  const h = request.headers, ua = h.get("user-agent") || "";
  if (!/^Mozilla\//.test(ua) || BOT.test(ua) || /prefetch|prerender/i.test((h.get("sec-purpose") || "") + (h.get("purpose") || ""))) return;
  // The download itself always works; past today's visitor budget it is just not counted.
  const ip = h.get("cf-connecting-ip") || "";
  if (!(await anonWriteOk(env, ip))) return;
  const rk = "rl:dl:" + await hash((h.get("cf-connecting-ip") || "") + "|" + os);
  if (await env.MEMBERS.get(rk)) return;
  await env.MEMBERS.put(rk, "1", { expirationTtl: HOUR });
  const now = Date.now(), c = request.cf?.country || "";
  await env.MEMBERS.put(`dl:${now}:${crypto.randomUUID().slice(0, 6)}`, "", { metadata: { o: os, c } });
  await anonWrote(env, ip);
  if (!canMail(env)) return;
  const dk = "dlmail:" + new Date(now).toISOString().slice(0, 10), n = Number(await env.MEMBERS.get(dk)) || 0;
  if (n >= MAILS_PER_DAY) return;
  await env.MEMBERS.put(dk, String(n + 1), { expirationTtl: 2 * DAY / 1000 });
  const where = country(c);
  await send(env, env.OWNER_EMAIL, `PeerCraft indirildi: ${OS[os] || os}${where ? ", " + where : ""}`,
    mail("Biri PeerCraft'ı indirdi", `Bilgisayar: <b>${esc(OS[os] || os)}</b>${where ? `<br>Ülke: <b>${esc(where)}</b>` : ""}<br><br>İndirirken isim sormadığımız için kim olduğunu bilmiyoruz. Dükkân açarsa ayrıca haber gelir.${n + 1 === MAILS_PER_DAY ? "<br><br>Bugün için son indirme e-postası bu. Gerisini yönetim sayfasında görürsün." : ""}`));
}

// Every 5 minutes: shops first seen on the site in the last two days.
export async function tellNewShops(env) {
  if (!env.MEMBERS || !canMail(env)) return;
  const m = await loadMembers(env);
  for (const [id, r] of Object.entries(m.stores)) {
    if (!(r.first > Date.now() - 2 * DAY)) continue;
    const k = "newshop:" + id;
    if (await env.MEMBERS.get(k)) continue;
    await env.MEMBERS.put(k, "1", { expirationTtl: 4 * DAY / 1000 });
    await send(env, env.OWNER_EMAIL, `Yeni dükkân: ${String(r.name || "isimsiz").replace(/[\r\n]+/g, " ").slice(0, 80)}`,
      mail("PeerCraft'ta yeni bir dükkân açıldı", `<b>${esc(r.name || "İsimsiz dükkân")}</b> ilk ürününü siteye koydu.<br><a href="https://peer-craft.com/shop/#/s/${encodeURIComponent(id)}" style="color:#ff5b1f">Dükkâna bak</a><br><br>Kurucu satıcılardan birinin dükkânıysa <a href="https://peer-craft.com/owner/" style="color:#ff5b1f">yönetim panelinde</a> "Kurucu satıcılar" bölümünden seç: ömür boyu ücretsiz olur.`));
  }
}

export async function ownerDownloads(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const rows = [];
  let cursor;
  for (let i = 0; i < 20; i++) {
    const p = await env.MEMBERS.list({ prefix: "dl:", cursor });
    for (const k of p.keys) rows.push({ at: Number(k.name.split(":")[1]), os: OS[k.metadata?.o] || "", where: country(k.metadata?.c) });
    if (p.list_complete) break;
    cursor = p.cursor;
  }
  const since = d => rows.filter(r => r.at > Date.now() - d * DAY).length;
  return json({ total: rows.length, week: since(7), month: since(30), last: rows.slice(-30).reverse() });
}
