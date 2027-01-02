// Website messages to shops ("Ask the seller", web/public/shop/ask.js).
// The buyer's browser locks the message for the shop's mailbox key; this only passes the locked
// envelope to the node's postbox (web/deploy/postbox.py) and sends short "you have a message"
// e-mails that never contain the message.
//
//   POST /api/ask           {store, to, from, n, c, notify?: {email, lang}} -> {thread}
//   POST /api/ask/answered  {store, thread}  (the shop's app, after answering) -> {ok}
//
// KV (MEMBERS): ask:<thread> = {email, lang, store}, kept 90 days, only when the buyer asks to be
//   told about answers · asksel:<store> / askans:<thread> = 1 for 10 minutes (one e-mail at a time)
// The seller's e-mail is the one they confirmed for order e-mails (notify:<store>, see mail.js).
import { send } from "./mail.js";

const ID = /^uhCkk[A-Za-z0-9_-]{48}$/;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const KEEP = 90 * 86400;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const askPreflight = () => new Response(null, { headers: cors });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const TXT = {
  en: { selSubj: "New message from a buyer", selBody: "A buyer on peer-craft.com wrote to your shop <b>{s}</b>. Open the PeerCraft app, Messages, From the website, to read and answer it. Only your app can open the message.",
    ansSubj: "{s} answered your message", ansBody: "The shop <b>{s}</b> answered your message on PeerCraft. Open it on the device you wrote from, or with the private link you saved.", ansBtn: "Open my messages",
    foot: "This e-mail does not contain the message: it is locked so that only you can read it." },
  tr: { selSubj: "Bir alıcıdan yeni mesaj", selBody: "peer-craft.com'daki bir alıcı <b>{s}</b> dükkânına yazdı. Okuyup cevaplamak için PeerCraft uygulamasında Mesajlar, Siteden bölümünü aç. Mesajı sadece senin uygulaman açabilir.",
    ansSubj: "{s} mesajına cevap verdi", ansBody: "<b>{s}</b> dükkânı PeerCraft'taki mesajına cevap verdi. Yazdığın cihazdan ya da sakladığın gizli linkle aç.", ansBtn: "Mesajlarımı aç",
    foot: "Bu e-posta mesajın içini içermez: mesaj sadece senin okuyabileceğin şekilde kilitlidir." },
  fr: { selSubj: "Nouveau message d'un acheteur", selBody: "Un acheteur sur peer-craft.com a écrit à votre boutique <b>{s}</b>. Ouvrez l'app PeerCraft, Messages, Depuis le site, pour le lire et répondre. Seule votre app peut ouvrir le message.",
    ansSubj: "{s} a répondu à votre message", ansBody: "La boutique <b>{s}</b> a répondu à votre message sur PeerCraft. Ouvrez-le sur l'appareil d'où vous avez écrit, ou avec le lien privé que vous avez gardé.", ansBtn: "Ouvrir mes messages",
    foot: "Cet e-mail ne contient pas le message : il est verrouillé pour que vous seul puissiez le lire." },
};
const tx = l => TXT[l] || TXT.en;
const page = body => `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:24px;font-size:15px;line-height:1.55;color:#111"><p style="font-weight:800;font-size:20px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></p>${body}</div>`;

// POST /api/ask
export async function askSend(env, request, ctx, shopOf) {
  if (!env.NODE_ORIGIN) return json({ error: "off" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "")) return json({ error: "bad request" }, 400);
  const env_ = { store: b.store, to: b.to, from: b.from, n: b.n, c: b.c };
  const res = await fetch(new URL("/postbox", env.NODE_ORIGIN), {
    method: "POST",
    headers: { "content-type": "application/json", "x-pc-client": request.headers.get("cf-connecting-ip") || "" },
    body: JSON.stringify(env_),
  });
  if (!res.ok) return json({ error: "postbox" }, res.status === 429 || res.status === 404 || res.status === 400 ? res.status : 502);
  const { thread } = await res.json();
  if (!ID.test(thread || "")) return json({ error: "postbox" }, 502);
  const tell = b.notify && EMAIL.test(b.notify.email || "") ? b.notify : null;
  if (env.MEMBERS) ctx.waitUntil((async () => {
    if (tell) await env.MEMBERS.put("ask:" + thread, JSON.stringify({ email: tell.email, lang: String(tell.lang || "en").slice(0, 5), store: b.store }), { expirationTtl: KEEP });
    await tellSeller(env, request, b.store, shopOf);
  })().catch(() => {}));
  return json({ thread });
}

async function tellSeller(env, request, store, shopOf) {
  if (!env.RESEND_API_KEY) return;
  const rec = await env.MEMBERS.get("notify:" + store, { type: "json" });
  if (!rec || !rec.email || await env.MEMBERS.get("asksel:" + store)) return;
  await env.MEMBERS.put("asksel:" + store, "1", { expirationTtl: 600 });
  const st = await shopOf(store);
  const T = tx(rec.lang), origin = new URL(request.url).origin;
  await send(env, rec.email, T.selSubj, page(`<p>${T.selBody.replace("{s}", esc(st && st.name || ""))}</p><p style="color:#666;font-size:13px">${T.foot}<br><a style="color:#666" href="${origin}/api/notify/stop?s=${encodeURIComponent(store)}&k=${rec.stop}">Stop</a></p>`));
}

// POST /api/ask/answered: the shop's app answered; tell the buyer if they asked for it.
// Sends only when the network really has a new answer under that conversation.
export async function askAnswered(env, request, notes, shopOf) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !ID.test(b.thread || "")) return json({ error: "bad request" }, 400);
  if (!env.MEMBERS || !env.RESEND_API_KEY) return json({ ok: false });
  const rec = await env.MEMBERS.get("ask:" + b.thread, { type: "json" });
  if (!rec || rec.store !== b.store || await env.MEMBERS.get("askans:" + b.thread)) return json({ ok: false });
  const list = await notes(b.thread);
  const recent = (list || []).some(n => Date.now() * 1000 - Number(n.created_at) < 3600e6);
  if (!recent) return json({ ok: false });
  await env.MEMBERS.put("askans:" + b.thread, "1", { expirationTtl: 600 });
  const st = await shopOf(b.store), T = tx(rec.lang), origin = new URL(request.url).origin, name = esc(st && st.name || "");
  const ok = await send(env, rec.email, T.ansSubj.replace("{s}", st && st.name ? st.name.slice(0, 60) : "PeerCraft"), page(`<p>${T.ansBody.replace("{s}", name)}</p>
<p style="margin:20px 0"><a href="${origin}/shop/#/m/${b.store}/${b.thread}" style="background:#111;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${T.ansBtn}</a></p><p style="color:#666;font-size:13px">${T.foot}</p>`));
  return json({ ok });
}
