// Order e-mails. Nothing is sent until a sending service is set up:
//   secret RESEND_API_KEY (resend.com, domain peer-craft.com verified there)
//   var    MAIL_FROM, e.g. "PeerCraft <orders@peer-craft.com>"
//
// - Buyer: after an order placed on peer-craft.com, a confirmation with the link to
//   their order page (the link is their order key; they typed this e-mail themselves).
// - Seller: opts in from the app (Settings > Order e-mails) with an e-mail address
//   that must be confirmed by clicking a link. The seller e-mail only says that a new
//   order arrived and which listing: no buyer details (those stay in the app).
//
// KV (binding MEMBERS): notify:<store> = {email, stop}   notifytok:<token> = {store, email}
import { ipKey } from "./budget.js";
const ID = /^[A-Za-z0-9_-]{20,120}$/;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const mailPreflight = () => new Response(null, { headers: cors });
const on = env => !!(env.RESEND_API_KEY && env.MEMBERS);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const token = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, "0")).join("");
const mask = e => e.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + "•".repeat(Math.min(6, b.length)) + c);

const TXT = {
  en: {
    buySubj: "Your PeerCraft order: {t}", buyHi: "Thank you for your order!",
    buyBody: "You ordered <b>{t}</b>{q}. The seller has your order and will confirm your payment. Follow your order here, and keep this e-mail: the link is the only key to your order.",
    buyIyzi: "Card payment is on iyzico's secure page. Not paid yet? Open your order page: the payment button is there (or the seller puts it there soon).",
    buyBtn: "See my order", buyFoot: "The payment went straight to the seller. Questions about your order? Reply to the seller from the order page.",
    selSubj: "New order: {t}", selBody: "You have a new order for <b>{t}</b>{q} on peer-craft.com. Open the PeerCraft app to see the buyer's details and confirm the payment.",
    selStop: "Don't want these e-mails? Stop them", verSubj: "Confirm your e-mail for PeerCraft orders",
    verBody: "Click the button to get an e-mail when someone orders from your shop <b>{s}</b> on peer-craft.com. If you didn't ask for this, ignore this e-mail.",
    verBtn: "Confirm my e-mail", ok: "Done. Order e-mails will go to {e}.", stopped: "Done. You won't get order e-mails any more.", bad: "This link has expired. Ask again from the app.",
  },
  tr: {
    buySubj: "PeerCraft siparişin: {t}", buyHi: "Siparişin için teşekkürler!",
    buyBody: "<b>{t}</b>{q} sipariş ettin. Satıcı siparişini aldı ve ödemeni onaylayacak. Siparişini buradan takip edebilirsin. Bu e-postayı sakla: bu bağlantı siparişinin tek anahtarı.",
    buyIyzi: "Kart ödemesi iyzico'nun güvenli sayfasında yapılır. Henüz ödemedin mi? Sipariş sayfanı aç: ödeme düğmesi orada (ya da satıcı yakında oraya koyar).",
    buyBtn: "Siparişimi gör", buyFoot: "Ödeme doğrudan satıcıya gitti. Siparişinle ilgili sorun varsa sipariş sayfasından satıcıya yazabilirsin.",
    selSubj: "Yeni sipariş: {t}", selBody: "peer-craft.com'dan <b>{t}</b>{q} için yeni bir siparişin var. Alıcının bilgilerini görmek ve ödemeyi onaylamak için PeerCraft uygulamasını aç.",
    selStop: "Bu e-postaları istemiyor musun? Durdur", verSubj: "PeerCraft sipariş e-postalarını onayla",
    verBody: "peer-craft.com'da <b>{s}</b> mağazandan biri sipariş verince e-posta almak için düğmeye bas. Bunu sen istemediysen bu e-postayı görmezden gel.",
    verBtn: "E-postamı onayla", ok: "Tamam. Sipariş e-postaları {e} adresine gidecek.", stopped: "Tamam. Artık sipariş e-postası almayacaksın.", bad: "Bu bağlantının süresi dolmuş. Uygulamadan tekrar iste.",
  },
};
const tx = lang => TXT[lang] || TXT.en;
const fillT = (s, m) => s.replace(/\{(\w)\}/g, (_, k) => m[k] ?? "");

function page(title, body) {
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<body style="margin:0;background:#f6f6f3;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#111">
<div style="max-width:560px;margin:0 auto;padding:28px 20px"><p style="font-weight:800;font-size:20px;margin:0 0 18px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></p>
<div style="background:#fff;border:1px solid #e6e6e3;border-radius:14px;padding:22px 22px;font-size:15px;line-height:1.55">${body}</div></div></body>`;
}
const button = (href, label) => `<p style="margin:20px 0"><a href="${esc(href)}" style="background:#111;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${esc(label)}</a></p>`;

export async function send(env, to, subject, html, replyTo) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM || "PeerCraft <orders@peer-craft.com>", to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }),
  });
  return res.ok;
}

// GET /api/notify/<store>: what the seller's app shows.
export async function notifyInfo(env, id) {
  if (!ID.test(id)) return json({ error: "bad id" }, 400);
  const rec = env.MEMBERS ? await env.MEMBERS.get("notify:" + id, { type: "json" }) : null;
  return json({ enabled: on(env), email: rec ? mask(rec.email) : "" });
}

// POST /api/notify/start {store, secret, email, lang}: sends the confirmation e-mail.
// Only the shop's own app may do this: it proves the shop with its secret (owns, shoplook.js).
export async function notifyStart(env, request, ensureStore, origin, owns) {
  if (!on(env)) return json({ error: "off" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const { store, email, lang = "en" } = b || {};
  if (!ID.test(store || "") || !EMAIL.test(email || "")) return json({ error: "bad request" }, 400);
  if (!owns || !(await owns(store, b.secret))) return json({ error: "not your shop" }, 403);
  const limitKey = "notifylim:" + store;
  if (await env.MEMBERS.get(limitKey)) return json({ error: "wait" }, 429);
  const st = await ensureStore(store);
  if (!st) return json({ error: "unknown shop" }, 404);
  const tok = token();
  await env.MEMBERS.put("notifytok:" + tok, JSON.stringify({ store, email, lang }), { expirationTtl: 86400 });
  await env.MEMBERS.put(limitKey, "1", { expirationTtl: 120 });
  const T = tx(lang);
  const ok = await send(env, email, T.verSubj, page(T.verSubj,
    `<p>${fillT(T.verBody, { s: esc(st.name || "") })}</p>${button(`${origin}/api/notify/confirm?t=${tok}`, T.verBtn)}`));
  return ok ? json({ ok: true }) : json({ error: "send failed" }, 502);
}

// GET /api/notify/confirm?t=  and  GET /api/notify/stop?s=<store>&k=<stop key>
export async function notifyConfirm(env, url) {
  const html = (t, b) => new Response(page(t, `<p>${b}</p>`), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  if (!env.MEMBERS) return html("PeerCraft", "Not available.");
  const tok = url.searchParams.get("t") || "";
  const rec = /^[0-9a-f]{48}$/.test(tok) ? await env.MEMBERS.get("notifytok:" + tok, { type: "json" }) : null;
  if (!rec) return html("PeerCraft", TXT.en.bad + "<br>" + TXT.tr.bad);
  await env.MEMBERS.put("notify:" + rec.store, JSON.stringify({ email: rec.email, stop: token(), lang: rec.lang }));
  await env.MEMBERS.delete("notifytok:" + tok);
  const T = tx(rec.lang);
  return html("PeerCraft", fillT(T.ok, { e: esc(rec.email) }));
}
export async function notifyStop(env, url) {
  const html = b => new Response(page("PeerCraft", `<p>${b}</p>`), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
  const store = url.searchParams.get("s") || "", k = url.searchParams.get("k") || "";
  const rec = env.MEMBERS && ID.test(store) ? await env.MEMBERS.get("notify:" + store, { type: "json" }) : null;
  if (!rec || !k || rec.stop !== k) return html(TXT.en.bad);
  await env.MEMBERS.delete("notify:" + store);
  return html(tx(rec.lang).stopped);
}

// Called (in the background) after the node accepted a web order.
// input = the WebOrderInput the buyer's page sent; product = web_get_product's answer.
export async function orderMails(env, origin, input, product, lang) {
  if (!on(env) || !input || !product) return;
  const p = product.product || product;
  const title = String(p.title || "").slice(0, 120);
  const qty = Number(input.quantity) > 1 ? ` × ${Number(input.quantity)}` : "";
  const jobs = [];
  if (EMAIL.test(input.email || "") && /^[0-9a-f]{32,128}$/.test(input.code || "")) {
    const T = tx(lang);
    // iyzico shops (sellers in Türkiye): the payment link comes later, on the order page.
    const iyzi = input.method === "card" && String(p.store?.card_link || "").startsWith("https://peer-craft.com/pay/iyzico");
    jobs.push(send(env, input.email, fillT(T.buySubj, { t: title }), page(T.buySubj,
      `<p style="font-size:18px;font-weight:700;margin-top:0">${T.buyHi}</p><p>${fillT(T.buyBody, { t: esc(title), q: esc(qty) })}</p>${iyzi ? `<p>🔒 ${T.buyIyzi}</p>` : ""}${button(`${origin}/shop/#/order/${input.code}`, T.buyBtn)}<p style="color:#666;font-size:13px">${T.buyFoot}</p>`)));
  }
  const store = p.store && p.store.id;
  const rec = store ? await env.MEMBERS.get("notify:" + store, { type: "json" }) : null;
  if (rec && rec.email) {
    const T = tx(rec.lang);
    jobs.push(send(env, rec.email, fillT(T.selSubj, { t: title }), page(T.selSubj,
      `<p style="margin-top:0">${fillT(T.selBody, { t: esc(title), q: esc(qty) })}</p><p style="color:#666;font-size:13px"><a href="${origin}/api/notify/stop?s=${encodeURIComponent(store)}&k=${rec.stop}" style="color:#666">${T.selStop}</a></p>`)));
  }
  await Promise.allSettled(jobs);
}

// Sign-in code for a shop in the browser (src/sell.js). The code never goes in the subject line:
// phones show that on a locked screen.
Object.assign(TXT.en, { codeSubj: "Your PeerCraft sign-in code", codeBody: "Type this code on the sign-in page. It works for 10 minutes.", codeNot: "Didn't ask for this? Ignore this e-mail and give the code to nobody. PeerCraft never asks for it." });
Object.assign(TXT.tr, { codeSubj: "PeerCraft giriş kodun", codeBody: "Bu kodu giriş sayfasına yaz. 10 dakika geçerlidir.", codeNot: "Bunu sen istemediysen bu e-postayı görmezden gel ve kodu kimseye verme. PeerCraft bu kodu asla sormaz." });
const CODE_FR = { codeSubj: "Votre code de connexion PeerCraft", codeBody: "Saisissez ce code sur la page de connexion. Il est valable 10 minutes.", codeNot: "Vous n'avez rien demandé ? Ignorez ce courriel et ne donnez le code à personne. PeerCraft ne vous le demandera jamais." };
// Change of e-mail: one code to the old address, one to the new.
const MOVE = {
  en: { subj: "Changing your PeerCraft e-mail", old: "Someone signed in to your browser shop asked to change its e-mail address. If it was you, type this code in the \"old address\" box. It works for 10 minutes.", new: "Type this code in the \"new address\" box to use this address for your PeerCraft browser shop. It works for 10 minutes.", oldNot: "Wasn't you? Give this code to nobody. Without it your address stays as it is." },
  tr: { subj: "PeerCraft e-posta adresin değişiyor", old: "Tarayıcı dükkânına giriş yapmış biri e-posta adresini değiştirmek istedi. Bu sensen bu kodu \"eski adres\" kutusuna yaz. 10 dakika geçerlidir.", new: "PeerCraft tarayıcı dükkânında bu adresi kullanmak için bu kodu \"yeni adres\" kutusuna yaz. 10 dakika geçerlidir.", oldNot: "Sen değil miydin? Bu kodu kimseye verme. Bu kod olmadan adresin değişmez." },
  fr: { subj: "Changement de votre courriel PeerCraft", old: "Une personne connectée à votre boutique dans le navigateur a demandé à changer son adresse courriel. Si c'est vous, saisissez ce code dans la case « ancienne adresse ». Il est valable 10 minutes.", new: "Saisissez ce code dans la case « nouvelle adresse » pour utiliser cette adresse avec votre boutique PeerCraft. Il est valable 10 minutes.", oldNot: "Ce n'était pas vous ? Ne donnez ce code à personne. Sans lui, votre adresse ne change pas." },
};
export async function sellCodeMail(env, m, mail = send) {
  if (!EMAIL.test(m?.to || "") || !/^\d{6}$/.test(m?.code || "")) return false;
  const T = m.lang === "fr" ? CODE_FR : tx(m.lang);
  const C = (m.kind === "old" || m.kind === "new") && (MOVE[m.lang] || MOVE.en);
  const subj = C ? C.subj : T.codeSubj, body = C ? C[m.kind] : T.codeBody, not = C && m.kind === "old" ? C.oldNot : T.codeNot;
  return mail(env, m.to, subj, page(subj,
    `<p style="margin-top:0">${body}</p><p style="font-size:32px;font-weight:800;letter-spacing:6px;margin:18px 0">${m.code}</p><p style="color:#666;font-size:13px">${not}</p>`));
}

// Orders placed in the PeerCraft app (buyer and seller both in the app) never pass through this
// site, so the seller with order e-mails on would hear nothing while their app is closed. After
// such an order the buyer's app tells the site which listing and which order (api.ts placeOrder):
//   POST /api/notify/apporder { product, order } -> { ok }
// The site can't see app orders, so the e-mail only says "a buyer ordered <listing> from the
// app, open the app to see it", with no buyer details. Limits, so a stranger can't flood a seller
// or use up the day for the other shops (only e-mails are limited; the order itself never passes here):
// one e-mail per order id; a shop gets at most APP_PER_DAY a day; one internet connection causes
// at most APP_PER_IP a day, APP_IP_SHOP of them for one shop; past ALL_PER_DAY for all shops
// together (most of the mail service's free daily sending is kept for website orders) only a
// shop's first one of the day still goes, up to ALL_HARD.
// Only e-mails really sent are counted (D1, binding VISITS, table app_orders): no KV writes. Kept 2 days.
const APP_PER_DAY = 30, APP_PER_IP = 6, APP_IP_SHOP = 3, ALL_PER_DAY = 60, ALL_HARD = 90;
const APP_DDL = "CREATE TABLE IF NOT EXISTS app_orders (id TEXT PRIMARY KEY, store TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL)";
Object.assign(TXT.en, { appSubj: "New order: {t}", appBody: "A buyer ordered <b>{t}</b> in the PeerCraft app. Open the PeerCraft app to see the order and the buyer's details." });
Object.assign(TXT.tr, { appSubj: "Yeni sipariş: {t}", appBody: "Bir alıcı PeerCraft uygulamasından <b>{t}</b> sipariş etti. Siparişi ve alıcının bilgilerini görmek için PeerCraft uygulamasını aç." });
/** `getProduct(id)`: web_get_product through the node (null when the listing isn't shown). */
export async function appOrderMail(env, request, getProduct, origin) {
  if (!on(env) || !env.VISITS) return json({ ok: true });
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.product || "") || !ID.test(b.order || "") || b.product === b.order) return json({ error: "bad request" }, 400);
  const d = env.VISITS, now = Date.now(), since = now - 86400e3;
  await d.prepare(APP_DDL).run();
  if (await d.prepare("SELECT 1 FROM app_orders WHERE id = ?1").bind(b.order).first()) return json({ ok: true });
  const ipRaw = ipKey(request.headers.get("cf-connecting-ip") || "");
  const who = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pc-apporder|" + ipRaw)))].slice(0, 10).map(x => x.toString(16).padStart(2, "0")).join("");
  const mine = await d.prepare("SELECT COUNT(*) AS n FROM app_orders WHERE who = ?1 AND at > ?2").bind(who, since).first();
  if (Number(mine?.n) >= APP_PER_IP) return json({ error: "slow" }, 429);
  const pg = await getProduct(b.product);
  const p = pg && (pg.product || pg);
  const store = p && p.store && p.store.id;
  if (!store || !ID.test(store)) return json({ ok: true });
  const rec = await env.MEMBERS.get("notify:" + store, { type: "json" });
  if (!rec || !rec.email) return json({ ok: true });
  const n = await d.prepare("SELECT (SELECT COUNT(*) FROM app_orders WHERE store = ?1 AND at > ?3) AS shop, (SELECT COUNT(*) FROM app_orders WHERE store = ?1 AND who = ?2 AND at > ?3) AS both, (SELECT COUNT(*) FROM app_orders WHERE at > ?3) AS everyone")
    .bind(store, who, since).first();
  if (n.shop >= APP_PER_DAY || n.both >= APP_IP_SHOP || n.everyone >= ALL_HARD || (n.everyone >= ALL_PER_DAY && n.shop > 0)) return json({ ok: true });
  const put = await d.prepare("INSERT OR IGNORE INTO app_orders (id, store, who, at) VALUES (?1, ?2, ?3, ?4)").bind(b.order, store, who, now).run();
  if (put?.meta && put.meta.changes === 0) return json({ ok: true });
  await d.prepare("DELETE FROM app_orders WHERE at < ?1").bind(now - 2 * 86400e3).run();
  const T = tx(rec.lang), title = String(p.title || "").slice(0, 120);
  await send(env, rec.email, fillT(T.appSubj, { t: title }), page(T.appSubj,
    `<p style="margin-top:0">${fillT(T.appBody, { t: esc(title) })}</p><p style="color:#666;font-size:13px"><a href="${origin}/api/notify/stop?s=${encodeURIComponent(store)}&k=${rec.stop}" style="color:#666">${T.selStop}</a></p>`)).catch(() => {});
  return json({ ok: true });
}

// Late orders (late.js): reminders to send, and the note that an order was refunded by the rule.
Object.assign(TXT.en, {
  lateSubj: "Order to send: {t}", lateBody: "Your order for <b>{t}</b> was due to be sent on <b>{d}</b> and is not marked as sent yet. If you already sent it, open the PeerCraft app and mark it as sent. If you agreed a new date with the buyer, put it in the app. Not marked as sent by <b>{r}</b>, the buyer's card payment is refunded automatically.",
  refSubj: "Order refunded: {t}", refBody: "Your order for <b>{t}</b> was not marked as sent within your making time plus 10 days, so the buyer's card payment was refunded from your Stripe account, as in the PeerCraft rules you accepted.",
});
Object.assign(TXT.tr, {
  lateSubj: "Gönderilecek sipariş: {t}", lateBody: "<b>{t}</b> siparişinin <b>{d}</b> tarihinde gönderilmesi gerekiyordu ve henüz gönderildi olarak işaretlenmedi. Gönderdiysen PeerCraft uygulamasını açıp gönderildi olarak işaretle. Alıcıyla yeni bir tarihte anlaştıysan onu uygulamaya yaz. <b>{r}</b> tarihine kadar gönderildi olarak işaretlenmezse alıcının kart ödemesi kendiliğinden iade edilir.",
  refSubj: "Sipariş iade edildi: {t}", refBody: "<b>{t}</b> siparişin hazırlık süren + 10 gün içinde gönderildi olarak işaretlenmediği için alıcının kart ödemesi, kabul ettiğin PeerCraft kurallarına göre Stripe hesabından iade edildi.",
});
/** kind "remind" | "refunded"; info {title, shipBy, refundOn}. Only shops with order e-mails on. */
export async function lateMail(env, origin, store, kind, info) {
  if (!on(env)) return;
  const rec = await env.MEMBERS.get("notify:" + store, { type: "json" });
  if (!rec || !rec.email) return;
  const T = tx(rec.lang), loc = rec.lang === "tr" ? "tr-TR" : "en-GB";
  const day = ms => new Date(ms).toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const title = String(info.title || "").slice(0, 120);
  const subj = fillT(kind === "refunded" ? T.refSubj : T.lateSubj, { t: title });
  const text = fillT(kind === "refunded" ? T.refBody : T.lateBody, { t: esc(title), d: esc(day(info.shipBy)), r: esc(day(info.refundOn)) });
  await send(env, rec.email, subj, page(subj, `<p style="margin-top:0">${text}</p><p style="color:#666;font-size:13px"><a href="${origin}/api/notify/stop?s=${encodeURIComponent(store)}&k=${rec.stop}" style="color:#666">${T.selStop}</a></p>`));
}
/** To the owner (kind "stuck" in late.js): late orders the check could not look at or refund.
 *  Numbers only: no order, buyer or shop details. */
export async function lateOwnerMail(env, info) {
  if (!on(env) || !env.OWNER_EMAIL) return;
  const n = Number(info.n) || 0, stuck = Number(info.stuck) || 0;
  await send(env, env.OWNER_EMAIL, `Geç sipariş kontrolü: ${n} sipariş işlenemiyor`, page("Geç sipariş kontrolü",
    `<p style="margin-top:0">Geç sipariş kuralı <b>${n}</b> siparişi birkaç denemeye rağmen kontrol edemedi ya da iade edemedi.</p>` +
    (stuck ? `<p><b>${stuck}</b> tanesinde iade denemeleri bırakıldı; alıcının sipariş sayfası artık tarih yerine parasını nasıl geri isteyeceğini gösteriyor.</p>` : "") +
    `<p>Sık görülen nedenler: site düğümü siparişi tanımıyor (düğüm yeniden kurulduysa), dükkân Stripe bağlantısını kesmiş, ya da Stripe iadeyi reddetmiş. Diğer siparişlerin kontrolü sürüyor.</p>`));
}
