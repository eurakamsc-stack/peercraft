// Card payments with the exact amount: each shop connects its own Stripe account to PeerCraft
// (Stripe Connect, OAuth for existing Stripe accounts). The site then opens a Stripe Checkout page
// on the shop's own account with the order total. The money goes straight to the shop; PeerCraft
// takes no fee and never holds it.
//
// Setup (once, in the PeerCraft platform Stripe account, by the owner):
//   STRIPE_CONNECT_CLIENT_ID   (var)    ca_… from Settings > Connect > Onboarding options > OAuth
//   STRIPE_CONNECT_KEY         (secret) the platform's secret key (sk_live_…)
//   STRIPE_CONNECT_WEBHOOK     (secret) signing secret of a Connect webhook (checkout.session.completed)
//   Redirect URI in Stripe: https://peer-craft.com/api/stripe/connect/callback
//
// KV (MEMBERS): cstate:<state> = store (15 min) · stripeacct:<store> = {acct, at} · paid:<sha(code)> = {at}
// · paidref:<web_ref>:<acct> = {at, pi?, gift?, gcents?, cref?, gref?} (what the seller's app looks up:
//   the payment, the gift card and its part of this order, and what was given back on each)
import { verify } from "./members.js";
import { orderRef } from "./orderref.js";
import { watchPaid } from "./late.js";
import { db, findGift, giveBack, issueGift, minCents, noteUse, setUse, takeFrom, unitOf, ZERO } from "./giftcard.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const CODE = /^[0-9a-f]{32,128}$/;
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const connectPreflight = () => new Response(null, { headers: cors });
const ready = env => !!(env.STRIPE_CONNECT_CLIENT_ID && env.STRIPE_CONNECT_KEY && env.MEMBERS);
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const page = (title, text) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f7f4ef"><div style="max-width:440px;text-align:center;padding:24px"><h1 style="font-size:26px">${title}</h1><p style="font-size:17px;line-height:1.5">${text}</p></div></body>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// "Paid" marks are kept in D1 as well as KV: KV's free daily writes can run out, and a payment
// must never go unmarked because of that. D1 is read first; marks from before are only in KV.
const PAID_DDL = "CREATE TABLE IF NOT EXISTS paid_marks (k TEXT PRIMARY KEY, v TEXT NOT NULL, until INTEGER NOT NULL)";
let paidMade = false;
async function paidDb(env) {
  const d = await db(env).catch(() => null);
  if (d && !paidMade) { await d.prepare(PAID_DDL).run(); paidMade = true; }
  return d;
}
async function getPaid(env, key) {
  const d = await paidDb(env).catch(() => null);
  const row = d && (await d.prepare("SELECT v FROM paid_marks WHERE k = ? AND until > ?").bind(key, Date.now()).first().catch(() => null));
  if (row) return JSON.parse(row.v);
  return await env.MEMBERS.get(key, { type: "json" }).catch(() => null);
}
async function putPaid(env, key, value, ttl) {
  const v = JSON.stringify(value);
  let saved = false;
  const d = await paidDb(env).catch(() => null);
  if (d) saved = await d.prepare("INSERT OR REPLACE INTO paid_marks (k, v, until) VALUES (?, ?, ?)").bind(key, v, Date.now() + ttl * 1000).run().then(() => true, () => false);
  try { await env.MEMBERS.put(key, v, { expirationTtl: ttl }); saved = true; } catch (e) { if (!saved) throw e; }
}

// POST /api/stripe/connect/begin {store, secret} -> {url} to open in the browser.
export async function connectBegin(env, request, owns, origin) {
  if (!ready(env)) return json({ error: "not set up" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const state = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, "0")).join("");
  await env.MEMBERS.put("cstate:" + state, b.store, { expirationTtl: 900 });
  const u = new URL("https://connect.stripe.com/oauth/authorize");
  u.search = new URLSearchParams({ response_type: "code", client_id: env.STRIPE_CONNECT_CLIENT_ID, scope: "read_write", state, redirect_uri: origin + "/api/stripe/connect/callback" }).toString();
  return json({ url: u.toString() });
}

// GET /api/stripe/connect/callback?code&state (Stripe sends the seller back here).
export async function connectCallback(env, url) {
  if (!ready(env)) return page("Not ready", "Card payments are not set up on PeerCraft yet.");
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code") || "";
  const store = /^[0-9a-f]{48}$/.test(state) ? await env.MEMBERS.get("cstate:" + state) : null;
  if (!store) return page("Link expired", "Please start again from the PeerCraft app (Settings, Payments).");
  await env.MEMBERS.delete("cstate:" + state);
  if (!code) return page("Not connected", "Stripe was not connected. You can try again from the PeerCraft app.");
  const r = await fetch("https://connect.stripe.com/oauth/token", { method: "POST",
    headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !/^acct_[A-Za-z0-9]+$/.test(j.stripe_user_id || "")) return page("Not connected", "Stripe did not accept the connection. Please try again.");
  await env.MEMBERS.put("stripeacct:" + store, JSON.stringify({ acct: j.stripe_user_id, at: Date.now() }));
  return page("✓ Stripe connected", "Buyers now pay the exact order total on your own Stripe page. You can close this window and go back to PeerCraft.");
}

// GET /api/stripe/connect/<store> -> {connected, ready}
export async function connectStatus(env, store) {
  if (!ID.test(store || "")) return json({ error: "bad request" }, 400);
  const v = ready(env) ? await env.MEMBERS.get("stripeacct:" + store, { type: "json" }) : null;
  return json({ ready: ready(env), connected: !!(v && v.acct) });
}

// POST /api/stripe/connect/disconnect {store, secret}
export async function connectStop(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const v = await env.MEMBERS.get("stripeacct:" + b.store, { type: "json" });
  if (v && v.acct && ready(env)) await fetch("https://connect.stripe.com/oauth/deauthorize", { method: "POST",
    headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.STRIPE_CONNECT_CLIENT_ID, stripe_user_id: v.acct }) }).catch(() => {});
  await env.MEMBERS.delete("stripeacct:" + b.store);
  return json({ ok: true });
}

const toCents = v => Math.round(Number(v || "0") * 100);
const units = o => (o.kind === "physical" ? Math.max(1, o.quantity || 1) : 1);
// Buy-more offers, sets, codes and free shipping count the whole basket, and each order only says
// what that basket was. So before anything is paid: do the orders really add up to it?
export function basketWhole(orders) {
  const items = orders.reduce((a, o) => a + units(o), 0), total = orders.reduce((a, o) => a + toCents(o.price_fiat) * units(o), 0);
  const ids = orders.map(o => o.product_id);
  return orders.every(o => {
    const gain = o.bundle_percent || o.discount_percent || o.discount_amount || o.ships_free;
    return !gain || ((o.basket_items || 0) <= items && toCents(o.basket_total) <= total && (o.basket_products || []).every(id => ids.includes(id)));
  });
}

// POST /api/stripe/checkout {codes:[order codes of one basket]} -> {url}. Amounts come from the
// node (the orders as placed), never from the browser.
export async function checkout(env, request, node, origin) {
  if (!ready(env)) return json({ error: "not set up" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const codes = Array.isArray(b && b.codes) ? [...new Set(b.codes)].slice(0, 8) : [];
  if (!codes.length || !codes.every(c => typeof c === "string" && CODE.test(c))) return json({ error: "bad request" }, 400);
  let store = "", cur = "", cents = 0;
  const titles = [], orders = [];
  for (const code of codes) {
    const o = await node("web_order_status", code);
    if (!o || o.method !== "card" || o.cancelled || !o.total_fiat) return json({ error: "order not found" }, 404);
    if (await getPaid(env, "paid:" + (await sha(code.slice(0, 64))))) return json({ error: "already paid" }, 409);
    const p = await node("web_get_product", o.product_id);
    const sid = p && p.product && p.product.store && p.product.store.id;
    if (!sid || (store && sid !== store) || (cur && o.currency !== cur)) return json({ error: "one shop per payment" }, 400);
    store = sid; cur = o.currency; cents += toCents(o.total_fiat); titles.push(o.title);
    const usual = [p.product.shipping_fiat, ...(p.product.ship_rates || []).map(r => r.price)].some(toCents);
    orders.push({ ...o, ships_free: o.kind === "physical" && usual && !toCents(o.shipping_fiat) });
  }
  if (!basketWhole(orders)) return json({ error: "basket incomplete" }, 409);
  const a = await env.MEMBERS.get("stripeacct:" + store, { type: "json" });
  if (!a || !a.acct) return json({ error: "shop not connected" }, 409);
  const name = (titles[0] + (titles.length > 1 ? ` (+${titles.length - 1})` : "")).slice(0, 200);
  const back = `${origin}/shop/#/order/${codes[0]}`;
  // A gift card of this shop (giftcard.js) pays what it can. Stripe can't take less than its
  // minimum, so the card leaves that much for the Stripe page when it doesn't pay everything.
  let gift = null, use = 0;
  if (b.gift) {
    gift = await findGift(env, b.gift, env.STRIPE_CONNECT_KEY);
    if (!gift || gift.store !== store || gift.acct !== a.acct || gift.cur !== cur.toUpperCase() || gift.balance <= 0) return json({ error: "gift card not valid here" }, 409);
    use = Math.min(gift.balance, cents);
    if (use < cents && cents - use < minCents(cur)) use = cents - minCents(cur);
    if (use <= 0) return json({ error: "amount too small" }, 400);
    if (!(await takeFrom(env, gift.id, use))) return json({ error: "gift card not valid here" }, 409);
  }
  // Each order's part of the card, in the same order as the codes (the last one takes the rounding).
  const shares = orders.map(o => (cents ? Math.floor((use * toCents(o.total_fiat)) / cents) : 0));
  if (shares.length) shares[shares.length - 1] += use - shares.reduce((a, x) => a + x, 0);
  if (gift && use === cents) {
    const useId = "u" + crypto.randomUUID();
    await noteUse(env, { id: useId, gift: gift.id, cents: use, state: "paid", acct: a.acct });
    await markPaid(env, codes.map(c => c.slice(0, 64)), a.acct, { gift: gift.id, shares });
    return json({ url: `${origin}/shop/?paid=1#/order/${codes[0]}`, paid: true });
  }
  if (cents - use < minCents(cur)) { if (gift) await giveBack(env, gift.id, use); return json({ error: "amount too small" }, 400); }
  const unit = unitOf(cents - use, cur);
  const form = new URLSearchParams({
    mode: "payment", success_url: `${origin}/shop/?paid=1#/order/${codes[0]}`, cancel_url: back,
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": cur.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(unit), "line_items[0][price_data][product_data][name]": name,
    "metadata[peercraft]": "1", "metadata[codes]": codes.map(c => c.slice(0, 64)).join(","),
    "payment_intent_data[description]": "PeerCraft: " + name,
  });
  // For the late-order rule (late.js): the shop and each order's listing, in the codes' order.
  const prods = orders.map(o => o.product_id).join(",");
  form.set("metadata[store]", store);
  if (prods.length <= 500) form.set("metadata[prods]", prods);
  const useId = gift ? "u" + crypto.randomUUID() : "";
  if (gift) {
    form.set("metadata[giftuse]", useId); form.set("metadata[gift]", gift.id); form.set("metadata[gshares]", shares.join(","));
    form.set("expires_at", String(Math.floor(Date.now() / 1000) + 31 * 60));
    form.set("line_items[0][price_data][product_data][description]", "Gift card used: " + (use / 100).toFixed(2) + " " + cur);
  }
  // Shops registered for sales tax (e.g. GST/QST over $30k in Québec): Stripe Tax on the shop's own
  // account adds the right tax for the buyer's address (the shop's registrations, its 0.5% fee).
  const look = await env.MEMBERS.get("look:" + store, { type: "json" }).catch(() => null);
  if (look && look.tax && look.taxids && Object.keys(look.taxids).length) {
    form.set("automatic_tax[enabled]", "true");
    form.set("line_items[0][price_data][tax_behavior]", "exclusive");
    form.set("billing_address_collection", "required");
  }
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", { method: "POST",
    headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "stripe-account": a.acct, "content-type": "application/x-www-form-urlencoded" }, body: form });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) {
    if (gift) await giveBack(env, gift.id, use);
    return json({ error: (j.error && j.error.message) || "Stripe error" }, 502);
  }
  if (gift) await noteUse(env, { id: useId, gift: gift.id, cents: use, state: "held", acct: a.acct, session: j.id });
  return json({ url: j.url, gift: use });
}

/** The orders of these codes are paid: for the buyer's order page and for the seller's app. */
async function markPaid(env, codes, acct, extra = {}) {
  const keep = 400 * 86400;
  for (const [i, c] of codes.entries()) {
    await putPaid(env, "paid:" + (await sha(c)), { at: Date.now(), ...(extra.gift ? { gift: true } : {}) }, keep);
    // Per Stripe account: a payment made to some other shop's account must never mark this shop's order.
    if (/^acct_[A-Za-z0-9]+$/.test(acct || "")) {
      const v = { at: Date.now(), n: codes.length, ...(extra.pi ? { pi: extra.pi } : {}), ...(extra.gift ? { gift: extra.gift, gcents: Number((extra.shares || [])[i]) || 0 } : {}) };
      await putPaid(env, `paidref:${orderRef(c)}:${acct}`, v, keep);
    }
  }
}

// POST /api/stripe/connect/webhook (Connect webhook): mark the orders of a paid session as paid.
export async function connectWebhook(env, request) {
  if (!env.STRIPE_CONNECT_WEBHOOK || !env.MEMBERS) return json({ error: "not set up" }, 503);
  const body = await request.text();
  if (!(await verify(env.STRIPE_CONNECT_WEBHOOK, request.headers.get("stripe-signature"), body))) return json({ error: "bad signature" }, 400);
  const ev = JSON.parse(body), o = (ev.data && ev.data.object) || {};
  if ((ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") && o.payment_status === "paid" && o.metadata && o.metadata.peercraft) {
    const acct = /^acct_[A-Za-z0-9]+$/.test(ev.account || "") ? ev.account : "";
    if (o.metadata.pcgift) { if (acct) await issueGift(env, o, acct, new URL(request.url).origin); return json({ ok: true }); }
    const codes = String(o.metadata.codes || "").split(",").filter(x => /^[0-9a-f]{32,64}$/.test(x));
    const gift = /^[0-9a-f]{64}$/.test(o.metadata.gift || "") ? o.metadata.gift : "";
    if (gift && o.metadata.giftuse) await setUse(env, o.metadata.giftuse, { state: "paid" }).catch(() => {});
    await markPaid(env, codes, acct, { pi: typeof o.payment_intent === "string" ? o.payment_intent : "", gift, shares: String(o.metadata.gshares || "").split(",") });
    if (acct) {
      const all = String(o.metadata.codes || "").split(","), prods = String(o.metadata.prods || "").split(",");
      await watchPaid(env, codes, acct, { store: String(o.metadata.store || ""), prodOf: Object.fromEntries(all.map((c, i) => [c, prods[i] || ""])) }).catch(() => {});
    }
  }
  return json({ ok: true });
}

// POST /api/stripe/refund {store, secret, ref, amount (cents)} -> {ok, refunded, gift}
// Only the seller's app (it proves the shop with its secret) gives money back, from the shop's own
// Stripe account to the buyer's card. A part paid with a gift card goes back onto that card.
// The app asks the seller to confirm first, and notes the refund on the order afterwards.
export async function refund(env, request, owns) {
  if (!ready(env)) return json({ error: "not set up" }, 503);
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const want = Number(b && b.amount);
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  if (!/^[0-9a-f]{64}$/.test(b.ref || "") || !Number.isInteger(want) || want <= 0 || want > 1e9) return json({ error: "bad request" }, 400);
  const a = await env.MEMBERS.get("stripeacct:" + b.store, { type: "json" });
  if (!a || !a.acct) return json({ error: "shop not connected" }, 409);
  const r = await refundRef(env, a.acct, b.ref, want);
  return r.error ? json({ error: r.error }, r.status) : json({ ok: true, refunded: r.refunded, gift: r.gift });
}

/** The late-order rule: gives back one order's money. When the payment paid only this order, all
 *  that is left on it (with any sales tax Stripe added); when it paid a basket, at most this order's
 *  own total (`cents`), so the basket's other orders are not refunded with it. */
export async function refundOrder(env, acct, ref, cents) {
  const v = await getPaid(env, `paidref:${ref}:${acct}`);
  if (v && v.n === 1) return refundRef(env, acct, ref, null);
  if (!(cents > 0)) return { error: "order total unknown", status: 409 };
  return refundRef(env, acct, ref, cents, true);
}

/** Gives back `want` cents of an order paid on the shop's Stripe (`want` null: all that is left).
 *  Used by the seller's Refund button and by the late-order rule (late.js). */
export async function refundRef(env, acct, ref, want = null, cap = false) {
  if (!ready(env)) return { error: "not set up", status: 503 };
  const key = `paidref:${ref}:${acct}`, v = await getPaid(env, key);
  if (!v) return { error: "this order was not paid on Stripe", status: 404 };
  const stripe = (path, init = {}) => fetch("https://api.stripe.com/v1/" + path, { ...init,
    headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "stripe-account": acct, "content-type": "application/x-www-form-urlencoded", ...(init.headers || {}) } });
  // Payments marked before refunds existed did not keep their payment: look for it in the shop's Stripe.
  if (!v.pi && !(v.gift && !v.cref && v.gcents)) v.pi = await findPayment(stripe, ref);
  let card = 0, cur = "", pi = null, left = 0;
  if (v.pi) {
    const r = await stripe("payment_intents/" + encodeURIComponent(v.pi) + "?expand[]=latest_charge");
    pi = await r.json().catch(() => null);
    if (!r.ok || !pi) return { error: "Stripe did not find the payment", status: 502 };
    cur = String(pi.currency || "").toUpperCase();
    // Stripe counts zero-decimal currencies (like JPY) in whole units; here everything is in cents.
    const whole = ZERO.includes(cur), c = u => (whole ? u * 100 : u), ch = pi.latest_charge || {};
    left = Math.max(0, c(ch.amount_captured || pi.amount_received || 0) - c(ch.amount_refunded || 0));
    card = want === null ? left : Math.min(want, left);
    if (whole) card -= card % 100;
  }
  const giftLeft = v.gift ? Math.max(0, (v.gcents || 0) - (v.gref || 0)) : 0;
  if (want === null) want = card + giftLeft;
  else if (cap) want = Math.min(want, card + giftLeft);
  if (want <= 0) return { error: "nothing left to give back", status: 409 };
  const onGift = Math.min(giftLeft, want - card);
  if (card + onGift < want) return { error: "more than this order can give back", status: 409 };
  if (card) {
    const r = await stripe("refunds", { method: "POST", headers: { "idempotency-key": `pc-refund-${ref}-${(v.cref || 0)}-${card}` },
      body: new URLSearchParams({ payment_intent: v.pi, amount: String(unitOf(card, cur)), "metadata[peercraft_ref]": ref }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) return { error: (j.error && j.error.message) || "Stripe error", status: 502 };
  }
  if (onGift) await giveBack(env, v.gift, onGift);
  await putPaid(env, key, { ...v, cref: (v.cref || 0) + card, gref: (v.gref || 0) + onGift }, 400 * 86400);
  return { refunded: card, gift: onGift, cur };
}

/** The payment of an order (by its web_ref) among the shop's last Stripe pages, or "". */
async function findPayment(stripe, ref) {
  let after = "";
  for (let page = 0; page < 5; page++) {
    const r = await stripe("checkout/sessions?limit=100&status=complete" + (after ? "&starting_after=" + encodeURIComponent(after) : ""));
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || !Array.isArray(j.data)) return "";
    for (const s of j.data) {
      const codes = String((s.metadata && s.metadata.codes) || "").split(",").filter(x => /^[0-9a-f]{32,64}$/.test(x));
      if (codes.some(c => orderRef(c) === ref) && typeof s.payment_intent === "string") return s.payment_intent;
    }
    if (!j.has_more || !j.data.length) return "";
    after = j.data[j.data.length - 1].id;
  }
  return "";
}

// GET /api/stripe/paid/<code> -> {paid}
export async function paidStatus(env, code) {
  if (!CODE.test(code || "")) return json({ error: "bad request" }, 400);
  const v = await getPaid(env, "paid:" + (await sha(code.slice(0, 64))));
  return json({ paid: !!v, gift: !!(v && v.gift) });
}

// POST /api/stripe/paid-orders {store, secret, refs:[web_ref]} -> {connected, paid:[web_ref]}
// The seller's app asks which of its website orders Stripe has confirmed as paid.
export async function paidOrders(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const refs = (Array.isArray(b.refs) ? b.refs : []).filter(x => /^[0-9a-f]{64}$/.test(x)).slice(0, 40);
  const a = await env.MEMBERS.get("stripeacct:" + b.store, { type: "json" });
  if (!a || !a.acct) return json({ connected: false, paid: [] });
  const hit = await Promise.all(refs.map(r => getPaid(env, `paidref:${r}:${a.acct}`)));
  return json({ connected: true, paid: refs.filter((_, i) => hit[i]) });
}
