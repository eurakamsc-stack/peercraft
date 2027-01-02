// Gift cards for one shop, like Etsy's, but the money never passes through PeerCraft.
//
// A buyer pays for a gift card on the shop's own Stripe account (Stripe Connect, as for orders),
// so the money is the shop's from the start. PeerCraft only keeps the card's balance, so that the
// person who receives it can pay with it later in the same shop. Cards never expire and have no
// fees (as Québec, Ontario and most places require). The shop is the one who sells the card.
//
//   POST /api/gift/buy      {store, amount (cents), email, to_email?, to_name?, from_name?, note?, lang?} -> {url} (Stripe page)
//   GET  /api/gift/session/<checkout session id> -> {ready, code, amount, cur, store, name}  (the page after paying)
//   POST /api/gift/check    {code} -> {ok, store, cur, balance}
//   POST /api/gift/list     {store, secret} -> {cards: [{tail, amount, balance, cur, at}]}  (the seller's app)
//   checkout() in stripeconnect.js takes {gift: code} and pays all or part of a basket with it.
//
// The shop turns gift cards on in the app (look.gift = {on, amounts}, see shoplook.js); it needs
// Stripe connected. D1 (binding VISITS) tables below; KV giftbuy:<session> (who it is for, 2 days)
// and giftcode:<session> (the code, 30 days, for the page after paying).
import { send } from "./mail.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const SESSION = /^cs_(test|live)_[A-Za-z0-9]{10,200}$/;
export const ZERO = ["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"];
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const giftPreflight = () => new Response(null, { headers: cors });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
/** Stripe's smallest charge, in cents (zero-decimal currencies count whole units × 100). */
export const minCents = cur => (ZERO.includes(String(cur).toUpperCase()) ? 5000 : 50);
/** Cents -> the amount Stripe wants. */
export const unitOf = (cents, cur) => (ZERO.includes(String(cur).toUpperCase()) ? Math.round(cents / 100) : cents);
/** Gift card amounts a shop may offer: whole amounts from 5 to 500 (in cents here). */
export const okAmount = c => Number.isInteger(c) && c >= 500 && c <= 50000 && c % 100 === 0;

const DDL = [
  "CREATE TABLE IF NOT EXISTS gifts (id TEXT PRIMARY KEY, store TEXT NOT NULL, acct TEXT NOT NULL, cur TEXT NOT NULL, amount INTEGER NOT NULL, balance INTEGER NOT NULL, at INTEGER NOT NULL, session TEXT NOT NULL UNIQUE, tail TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS gifts_store ON gifts (store, at)",
  // A part of a card held for a Stripe page that is open (state held), then paid or given back.
  "CREATE TABLE IF NOT EXISTS gift_uses (id TEXT PRIMARY KEY, gift TEXT NOT NULL, cents INTEGER NOT NULL, at INTEGER NOT NULL, state TEXT NOT NULL, acct TEXT NOT NULL DEFAULT '', session TEXT NOT NULL DEFAULT '')",
];
let made = false;
export async function db(env) {
  if (!env.VISITS) return null;
  if (!made) { await env.VISITS.batch(DDL.map(q => env.VISITS.prepare(q))); made = true; }
  return env.VISITS;
}

// Codes look like PC7K-M2QX-9HTR-4WBN: 16 letters and digits (80 random bits) without 0/O, 1/I/L, U.
const ABC = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newCode() {
  const r = crypto.getRandomValues(new Uint8Array(16));
  const s = "PC" + [...r].slice(0, 14).map(b => ABC[b % ABC.length]).join("");
  return s.match(/.{4}/g).join("-");
}
/** What the buyer typed -> the code as stored (upper case, no spaces or dashes), or "". */
export const cleanCode = v => { const s = String(v || "").toUpperCase().replace(/[\s-]/g, ""); return /^PC[2-9A-HJKMNP-TV-Z]{14}$/.test(s) ? s : ""; };
const idOf = code => sha("gift:" + code);

/** A card by what the buyer typed (null = none), after giving back parts held for unpaid pages. */
export async function findGift(env, code, stripeKey) {
  const c = cleanCode(code), d = await db(env);
  if (!c || !d) return null;
  const id = await idOf(c);
  await releaseHeld(env, stripeKey, id).catch(() => {});
  return await d.prepare("SELECT * FROM gifts WHERE id = ?").bind(id).first();
}

/** Takes up to `want` cents off a card (never below 0). -> cents taken (0 when the balance moved meanwhile). */
export async function takeFrom(env, id, cents) {
  const d = await db(env);
  const r = await d.prepare("UPDATE gifts SET balance = balance - ?1 WHERE id = ?2 AND balance >= ?1").bind(cents, id).run();
  return r.meta && r.meta.changes === 1 ? cents : 0;
}
export async function giveBack(env, id, cents) {
  const d = await db(env);
  await d.prepare("UPDATE gifts SET balance = MIN(amount, balance + ?1) WHERE id = ?2").bind(cents, id).run();
}
export async function noteUse(env, use) {
  const d = await db(env);
  await d.prepare("INSERT INTO gift_uses (id, gift, cents, at, state, acct, session) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(use.id, use.gift, use.cents, Date.now(), use.state, use.acct || "", use.session || "").run();
}
export async function setUse(env, id, fields) {
  const d = await db(env);
  await d.prepare("UPDATE gift_uses SET state = ?, session = COALESCE(NULLIF(?, ''), session) WHERE id = ?").bind(fields.state, fields.session || "", id).run();
}

/** Parts held for Stripe pages that were never paid go back on the card (pages close after 30 minutes). */
export async function releaseHeld(env, stripeKey, giftId = null) {
  const d = await db(env);
  if (!d) return;
  const old = Date.now() - 35 * 60 * 1000;
  const q = giftId
    ? d.prepare("SELECT * FROM gift_uses WHERE state = 'held' AND at < ? AND gift = ?").bind(old, giftId)
    : d.prepare("SELECT * FROM gift_uses WHERE state = 'held' AND at < ? LIMIT 50").bind(old);
  const { results } = await q.all();
  for (const u of results || []) {
    let state = "back";
    if (u.session && u.acct && stripeKey) {
      const r = await fetch("https://api.stripe.com/v1/checkout/sessions/" + encodeURIComponent(u.session), { headers: { authorization: "Bearer " + stripeKey, "stripe-account": u.acct } });
      if (!r.ok) continue; // ask again later rather than give back something that was paid
      const s = await r.json();
      if (s.status === "complete" || s.payment_status === "paid") state = "paid";
      else if (s.status === "open") continue;
    }
    const r = await d.prepare("UPDATE gift_uses SET state = ? WHERE id = ? AND state = 'held'").bind(state, u.id).run();
    if (state === "back" && r.meta && r.meta.changes === 1) await giveBack(env, u.gift, u.cents);
  }
}

// ---- buying a card ----

export async function giftBuy(env, request, node, origin) {
  if (!env.STRIPE_CONNECT_KEY || !env.MEMBERS || !(await db(env))) return json({ error: "not set up" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const amount = Number(b && b.amount), email = str(b && b.email, 200), to = str(b && b.to_email, 200);
  if (!b || !ID.test(b.store || "") || !okAmount(amount) || !EMAIL.test(email) || (to && !EMAIL.test(to))) return json({ error: "bad request" }, 400);
  const look = await env.MEMBERS.get("look:" + b.store, { type: "json" }).catch(() => null);
  const g = look && look.gift;
  if (!g || !g.on || !(g.amounts || []).includes(amount)) return json({ error: "this shop sells no such gift card" }, 404);
  const a = await env.MEMBERS.get("stripeacct:" + b.store, { type: "json" });
  if (!a || !a.acct) return json({ error: "shop not connected" }, 409);
  const st = await node("web_get_store", b.store);
  if (!st || st.id !== b.store || !st.currency || st.vacation) return json({ error: "shop not available" }, 409);
  const cur = st.currency, name = `Gift card · ${String(st.name || "").slice(0, 120)}`;
  const form = new URLSearchParams({
    mode: "payment", customer_email: email,
    success_url: `${origin}/shop/?gift={CHECKOUT_SESSION_ID}#/gift/done`, cancel_url: `${origin}/shop/#/s/${encodeURIComponent(b.store)}`,
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": cur.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(unitOf(amount, cur)), "line_items[0][price_data][product_data][name]": name,
    "metadata[peercraft]": "1", "metadata[pcgift]": "1", "metadata[store]": b.store, "metadata[amount]": String(amount),
    "payment_intent_data[description]": "PeerCraft " + name,
  });
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST",
    headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "stripe-account": a.acct, "content-type": "application/x-www-form-urlencoded" }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url || !SESSION.test(j.id || "")) return json({ error: (j.error && j.error.message) || "Stripe error" }, 502);
  await env.MEMBERS.put("giftbuy:" + j.id, JSON.stringify({ email, to, to_name: str(b.to_name, 80), from_name: str(b.from_name, 80), note: str(b.note, 500),
    lang: str(b.lang, 5) || "en", store: b.store, shop: String(st.name || "").slice(0, 120) }), { expirationTtl: 2 * 86400 });
  return json({ url: j.url });
}

const TXT = {
  en: { subj: "A gift card for {s}", hello: "{f} sent you a gift card for the shop <b>{s}</b> on PeerCraft.", self: "Here is your gift card for the shop <b>{s}</b> on PeerCraft.",
    worth: "It is worth <b>{a}</b>. It never expires.", how: "Pick something in the shop, and type this code at checkout:", btn: "Visit the shop",
    copy: "Your gift card is paid", copyB: "We sent the gift card for <b>{s}</b> ({a}) to {t}. Its code, in case you need it:", foot: "The gift card is sold by the shop; the money went to the shop. Questions? Ask the shop." },
  tr: { subj: "{s} için hediye kartı", hello: "{f} sana PeerCraft'taki <b>{s}</b> dükkânı için bir hediye kartı gönderdi.", self: "PeerCraft'taki <b>{s}</b> dükkânı için hediye kartın burada.",
    worth: "Değeri <b>{a}</b>. Süresi dolmaz.", how: "Dükkândan bir şey seç ve ödemede bu kodu yaz:", btn: "Dükkâna git",
    copy: "Hediye kartın ödendi", copyB: "<b>{s}</b> hediye kartını ({a}) {t} adresine gönderdik. Gerekirse kodu:", foot: "Hediye kartını dükkân satar; para dükkâna gitti. Sorun mu var? Dükkâna sor." },
  fr: { subj: "Une carte-cadeau pour {s}", hello: "{f} vous offre une carte-cadeau pour la boutique <b>{s}</b> sur PeerCraft.", self: "Voici votre carte-cadeau pour la boutique <b>{s}</b> sur PeerCraft.",
    worth: "Elle vaut <b>{a}</b>. Elle n'expire jamais.", how: "Choisissez un article dans la boutique et entrez ce code au paiement :", btn: "Voir la boutique",
    copy: "Votre carte-cadeau est payée", copyB: "Nous avons envoyé la carte-cadeau pour <b>{s}</b> ({a}) à {t}. Son code, au besoin :", foot: "La carte-cadeau est vendue par la boutique; l'argent est allé à la boutique. Une question? Demandez à la boutique." },
};
const money = (cents, cur) => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur }).format(cents / 100); } catch { return (cents / 100).toFixed(2) + " " + cur; } };
const mailPage = body => `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:0 auto;padding:24px;font-size:15px;line-height:1.55;color:#111"><p style="font-weight:800;font-size:20px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></p>${body}</div>`;

/** Connect webhook, checkout.session.completed for a gift card: makes the card and e-mails it. */
export async function issueGift(env, session, acct, origin) {
  const m = session.metadata || {}, amount = Number(m.amount);
  if (!m.pcgift || !ID.test(m.store || "") || !okAmount(amount) || !SESSION.test(session.id || "")) return;
  if (Number(session.amount_total) !== unitOf(amount, session.currency)) return; // paid what the card is worth
  // Only a payment into the shop's own connected Stripe account makes a card for that shop.
  const shopAcct = await env.MEMBERS.get("stripeacct:" + m.store, { type: "json" }).catch(() => null);
  if (!shopAcct || !shopAcct.acct || shopAcct.acct !== acct) return;
  const d = await db(env);
  if (!d || await d.prepare("SELECT id FROM gifts WHERE session = ?").bind(session.id).first()) return; // Stripe may send twice
  const code = newCode(), plain = cleanCode(code), cur = String(session.currency || "").toUpperCase();
  const r = await d.prepare("INSERT OR IGNORE INTO gifts (id, store, acct, cur, amount, balance, at, session, tail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(await idOf(plain), m.store, acct, cur, amount, amount, Date.now(), session.id, plain.slice(-4)).run();
  if (!r.meta || r.meta.changes !== 1) return;
  await env.MEMBERS.put("giftcode:" + session.id, JSON.stringify({ code, amount, cur, store: m.store }), { expirationTtl: 30 * 86400 });
  const who = (await env.MEMBERS.get("giftbuy:" + session.id, { type: "json" })) || { email: session.customer_email || "", lang: "en", store: m.store, shop: "" };
  if (!env.RESEND_API_KEY) return;
  const T = TXT[who.lang] || TXT.en, a = money(amount, cur), s = esc(who.shop || "PeerCraft"), to = who.to || who.email;
  const shopLink = `${origin}/shop/#/s/${encodeURIComponent(m.store)}`;
  const card = `<p>${(who.to ? T.hello.replace("{f}", esc(who.from_name || who.email)) : T.self).replace("{s}", s)}</p>${who.note && who.to ? `<p style="white-space:pre-wrap;border-left:3px solid #ff5b1f;padding-left:12px">${esc(who.note)}</p>` : ""}
<p>${T.worth.replace("{a}", esc(a))}</p><p>${T.how}</p><p style="font-size:24px;font-weight:800;letter-spacing:2px;font-family:ui-monospace,monospace">${esc(code)}</p>
<p style="margin:20px 0"><a href="${shopLink}" style="background:#111;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${T.btn}</a></p><p style="color:#666;font-size:13px">${T.foot}</p>`;
  if (to) await send(env, to, T.subj.replace("{s}", who.shop || "PeerCraft"), mailPage(card));
  if (who.to && who.email && who.to !== who.email)
    await send(env, who.email, T.copy, mailPage(`<p>${T.copyB.replace("{s}", s).replace("{a}", esc(a)).replace("{t}", esc(who.to))}</p><p style="font-size:20px;font-weight:800;font-family:ui-monospace,monospace">${esc(code)}</p><p style="color:#666;font-size:13px">${T.foot}</p>`));
}

// GET /api/gift/session/<id>: the page Stripe sends the buyer back to shows the code.
export async function giftSession(env, id) {
  if (!SESSION.test(id || "") || !env.MEMBERS) return json({ error: "bad request" }, 400);
  const v = await env.MEMBERS.get("giftcode:" + id, { type: "json" });
  if (!v) return json({ ready: false });
  const who = await env.MEMBERS.get("giftbuy:" + id, { type: "json" }).catch(() => null);
  return json({ ready: true, code: v.code, amount: v.amount, cur: v.cur, store: v.store, name: (who && who.shop) || "", sent_to: (who && (who.to || who.email)) || "" });
}

// POST /api/gift/check {code}
export async function giftCheck(env, request) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const g = await findGift(env, b && b.code, env.STRIPE_CONNECT_KEY);
  if (!g) return json({ ok: false }, 404);
  return json({ ok: true, store: g.store, cur: g.cur, balance: g.balance, amount: g.amount });
}

// POST /api/gift/list {store, secret}: the seller's sold cards (never the codes).
export async function giftList(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const d = await db(env);
  if (!d) return json({ cards: [] });
  await releaseHeld(env, env.STRIPE_CONNECT_KEY).catch(() => {});
  const { results } = await d.prepare("SELECT tail, amount, balance, cur, at FROM gifts WHERE store = ? ORDER BY at DESC LIMIT 200").bind(b.store).all();
  return json({ cards: results || [] });
}
