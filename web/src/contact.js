import { dayOf, isPerson } from "./visits.js";
import { send } from "./mail.js";

// "Contact us": messages sent from peer-craft.com/contact/ to the PeerCraft team.
// Kept in D1 (binding VISITS, table contact) and, when e-mail is set up, sent to OWNER_EMAIL
// with the sender as reply-to, so Özge can answer from her mailbox. Only the owner reads them.
//   POST /api/contact          { name, email, topic, text, lang, from?, hp?, ms? } -> { ok }
//   GET/POST /api/owner/contact  owner list; POST { id, status } or { id, remove: true } (Bearer OWNER_KEY)
// Spam protection without paid services or KV writes: browser-only (isPerson), a hidden field
// robots fill in (hp), a minimum time on the page (ms), 3 messages per hour per internet address
// (kept only as a scrambled code), 200 messages and 40 e-mails a day in total.
// Messages are deleted after 365 days.
export const TOPICS = ["sell", "order", "pay", "report", "press", "other"];
const STATUS = ["new", "answered", "closed"];
const PER_HOUR = 3, PER_DAY = 200, MAILS_PER_DAY = 40, KEEP_DAYS = 365;
const TABLE = "CREATE TABLE IF NOT EXISTS contact (id TEXT PRIMARY KEY, at INTEGER NOT NULL, day TEXT NOT NULL, ip TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, topic TEXT NOT NULL, lang TEXT NOT NULL, src TEXT NOT NULL DEFAULT '', text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', mailed INTEGER NOT NULL DEFAULT 0)";
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const TOPIC_TR = { sell: "Satış / dükkân", order: "Sipariş", pay: "Ödeme", report: "Sorun bildirme", press: "Basın / iş birliği", other: "Diğer" };

const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, n);
const line = (s, n) => clean(s, n).replace(/\s+/g, " ");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function ipCode(ip, day) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pc-contact|" + day + "|" + ip));
  return [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}

export async function sendContact(env, request) {
  if (!env.VISITS) return json({ error: "not set up" }, 503);
  if (!isPerson(request)) return json({ error: "bad request" }, 400);
  const raw = await request.text();
  let b; try { b = raw.length <= 16000 ? JSON.parse(raw) : null; } catch {}
  if (!b || typeof b !== "object") return json({ error: "bad request" }, 400);
  // Robots: answer as if it worked, keep nothing.
  if (clean(b.hp, 200) || !(Number(b.ms) >= 2500)) return json({ ok: true });
  const name = line(b.name, 80), email = clean(b.email, 120).toLowerCase(), text = clean(b.text, 4000);
  const topic = TOPICS.includes(b.topic) ? b.topic : "other", lang = /^[a-z]{2}$/.test(b.lang) ? b.lang : "en";
  const src = b.from === "app" ? "app" : "";
  if (!name) return json({ error: "name" }, 400);
  if (!EMAIL.test(email)) return json({ error: "email" }, 400);
  if (text.length < 10) return json({ error: "text" }, 400);
  await env.VISITS.prepare(TABLE).run();
  const now = Date.now(), day = dayOf(now), ip = await ipCode(request.headers.get("cf-connecting-ip") || "none", day);
  const counts = await env.VISITS.prepare("SELECT (SELECT COUNT(*) FROM contact WHERE ip = ?1 AND at > ?2) AS mine, (SELECT COUNT(*) FROM contact WHERE day = ?3) AS today, (SELECT COUNT(*) FROM contact WHERE day = ?3 AND mailed = 1) AS mails")
    .bind(ip, now - 3600e3, day).first();
  if (counts.mine >= PER_HOUR || counts.today >= PER_DAY) return json({ error: "slow" }, 429);
  const mailOn = !!(env.RESEND_API_KEY && env.OWNER_EMAIL) && counts.mails < MAILS_PER_DAY;
  const id = crypto.randomUUID();
  await env.VISITS.prepare("INSERT INTO contact (id, at, day, ip, name, email, topic, lang, src, text, mailed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)")
    .bind(id, now, day, ip, name, email, topic, lang, src, text, mailOn ? 1 : 0).run();
  await env.VISITS.prepare("DELETE FROM contact WHERE at < ?1").bind(now - KEEP_DAYS * 86400e3).run();
  if (mailOn) {
    // Resend refuses addresses with non-ASCII letters (see founders invite, Dec 25): reply-to only when plain.
    const replyTo = /^[\x21-\x7e]+$/.test(email) ? email : undefined;
    const html = `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.55;color:#111;max-width:600px">
<p style="margin:0 0 4px;color:#666;font-size:13px">peer-craft.com/contact · ${esc(TOPIC_TR[topic])} · ${esc(lang.toUpperCase())}${src ? " · uygulamadan" : ""}</p>
<p style="margin:0 0 14px"><b>${esc(name)}</b> &lt;${esc(email)}&gt;</p>
<div style="white-space:pre-wrap;background:#f6f6f3;border-radius:10px;padding:14px 16px">${esc(text)}</div>
<p style="color:#666;font-size:13px;margin-top:16px">Cevaplamak için bu e-postaya yanıt ver: cevabın doğrudan ${esc(name)} kişisine gider. Mesaj sahip panelinde de "Bize yazanlar" bölümünde.</p></div>`;
    try { await send(env, env.OWNER_EMAIL, `PeerCraft iletişim: ${TOPIC_TR[topic]} · ${name.slice(0, 60)}`, html, replyTo); } catch {}
  }
  return json({ ok: true });
}

export async function ownerContact(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  if (!env.VISITS) return json({ list: [] });
  await env.VISITS.prepare(TABLE).run();
  if (request.method === "POST") {
    const { id, status, remove } = await request.json().catch(() => ({}));
    if (remove === true) await env.VISITS.prepare("DELETE FROM contact WHERE id = ?1").bind(String(id)).run();
    else if (STATUS.includes(status)) await env.VISITS.prepare("UPDATE contact SET status = ?2 WHERE id = ?1").bind(String(id), status).run();
    else return json({ error: "bad status" }, 400);
  }
  const { results } = await env.VISITS.prepare("SELECT id, at, name, email, topic, lang, src, text, status FROM contact ORDER BY at DESC LIMIT 500").all();
  return json({ list: results });
}
