// "Tell me when it's back": buyers leave an e-mail on a sold-out item; when the item is
// in stock again (checked every hour from the node's public list) each gets one e-mail,
// then their address is deleted. Free for every shop.
//
//   POST /api/restock          { product, email, lang } -> { ok }
//   GET  /api/restock/count/<product>                  -> { n } (seller app: people waiting)
//   GET  /api/restock/stop?p=<product>&t=<token>       -> unsubscribe page
// KV (binding MEMBERS): restock:<product> = [{ e, lang, t, at }] (max 300, kept 180 days).
import { send } from "./mail.js";
import { guardList } from "./guard.js";
import { nodeList } from "./nodelist.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[A-Za-z]{2,24}$/;
const TTL = 180 * 86400;
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const restockPreflight = () => new Response(null, { headers: cors });

const TXT = {
  en: { subj: "Back in stock: {t}", hi: "Good news!", body: "<b>{t}</b> from {s} is back in stock. It may sell out again, so don't wait too long.", btn: "See the item", foot: "You asked to be told when this item was back. This is the only e-mail you'll get about it; your address is now deleted.", stop: "Done. You won't get an e-mail about this item." },
  tr: { subj: "Tekrar stokta: {t}", hi: "Güzel haber!", body: "{s} dükkânındaki <b>{t}</b> tekrar stokta. Yine tükenebilir, çok bekleme.", btn: "Ürünü gör", foot: "Bu ürün gelince haber verilmesini istemiştin. Bu konuda alacağın tek e-posta bu; adresin artık silindi.", stop: "Tamam. Bu ürünle ilgili e-posta almayacaksın." },
  fr: { subj: "De retour en stock : {t}", hi: "Bonne nouvelle !", body: "<b>{t}</b> de {s} est de nouveau en stock. Il peut repartir vite, n'attendez pas trop.", btn: "Voir l'article", foot: "Vous aviez demandé à être prévenu du retour de cet article. C'est le seul e-mail que vous recevrez à ce sujet ; votre adresse est maintenant effacée.", stop: "C'est fait. Vous ne recevrez pas d'e-mail pour cet article." },
};
const tx = l => TXT[l] || TXT.en;
const fill = (s, m) => s.replace(/\{(\w)\}/g, (_, k) => m[k] ?? "");
function mailHtml(l, title, shop, link, stop) {
  const T = tx(l);
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:560px;margin:0 auto;color:#111">
<div style="background:#1f3b33;color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;font-weight:800;font-size:20px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></div>
<div style="border:1px solid #e6e6e3;border-top:0;border-radius:0 0 14px 14px;padding:22px;font-size:15px;line-height:1.55">
<p style="font-size:20px;font-weight:700;margin:0 0 10px">${esc(T.hi)}</p><p>${fill(T.body, { t: esc(title), s: esc(shop) })}</p>
<p style="margin:20px 0"><a href="${esc(link)}" style="background:#111;color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${esc(T.btn)}</a></p>
<p style="color:#6b6b6b;font-size:13px">${esc(T.foot)}</p></div></div>`;
}

async function load(env, p) { const v = await env.MEMBERS.get("restock:" + p, { type: "json" }); return Array.isArray(v) ? v : []; }

export async function restockJoin(env, request) {
  if (!env.MEMBERS) return json({ error: "off" }, 503);
  let b; try { b = await request.json(); } catch { b = null; }
  const email = String(b?.email || "").trim().toLowerCase();
  if (!b || !ID.test(b.product || "") || !EMAIL.test(email)) return json({ error: "bad request" }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "";
  const rk = "rl:restock:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
  if (n >= 10) return json({ error: "slow" }, 429);
  await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  const list = await load(env, b.product);
  if (!list.some(x => x.e === email)) {
    if (list.length >= 300) return json({ error: "full" }, 409);
    const t = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, "0")).join("");
    list.push({ e: email, lang: String(b.lang || "en").slice(0, 5), t, at: Date.now() });
    await env.MEMBERS.put("restock:" + b.product, JSON.stringify(list), { expirationTtl: TTL });
  }
  return json({ ok: true });
}

export async function restockCount(env, p) {
  if (!env.MEMBERS || !ID.test(p)) return json({ n: 0 });
  return json({ n: (await load(env, p)).length });
}

export async function restockStop(env, url) {
  const p = url.searchParams.get("p") || "", t = url.searchParams.get("t") || "";
  if (env.MEMBERS && ID.test(p)) {
    const list = await load(env, p);
    const left = list.filter(x => x.t !== t);
    if (left.length !== list.length) await env.MEMBERS.put("restock:" + p, JSON.stringify(left), { expirationTtl: TTL });
  }
  const lang = (url.searchParams.get("l") || "en").slice(0, 2);
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PeerCraft</title><body style="font-family:system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 20px"><p style="font-weight:800;font-size:20px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></p><p>${esc(tx(lang).stop)}</p></body>`,
    { headers: { "content-type": "text/html; charset=utf-8" } });
}

// Hourly: e-mail everyone waiting for an item that is in stock again.
export async function restockCheck(env, origin = "https://peer-craft.com", ask) {
  if (!env.MEMBERS || !env.RESEND_API_KEY || !env.NODE_ORIGIN) return;
  const keys = (await env.MEMBERS.list({ prefix: "restock:" })).keys;
  if (!keys.length) return;
  const dna = (await (await fetch(new URL("/dna_hash", env.NODE_ORIGIN))).text()).trim();
  let all = ask ? await nodeList(env, dna, ask).catch(() => null) : null;
  if (!all) {
    const res = await fetch(new URL(`/gw/${dna}/peercraft/marketplace/web_list_products`, env.NODE_ORIGIN));
    if (!res.ok) return;
    all = await res.json();
  }
  // Only what the site shows (the safety check, guard.js): a hidden listing sends no mail.
  const byId = new Map((await guardList(env, all)).map(p => [p.id, p]));
  for (const k of keys) {
    const id = k.name.slice(8), p = byId.get(id);
    if (!p || !p.in_stock) continue;
    const list = await load(env, id);
    for (const x of list) {
      const link = `${origin}/shop/#/p/${encodeURIComponent(id)}`;
      try { await send(env, x.e, fill(tx(x.lang).subj, { t: p.title }), mailHtml(x.lang, p.title, p.store?.name || "", link, `${origin}/api/restock/stop?p=${id}&t=${x.t}`)); } catch {}
    }
    await env.MEMBERS.delete(k.name);
  }
}
