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
// · paidref:<web_ref>:<acct> = {at} (what the seller's app looks up)
import { verify } from "./members.js";
import { orderRef } from "./orderref.js";

const ID = /^[A-Za-z0-9_-]{20,120}$/;
const CODE = /^[0-9a-f]{32,128}$/;
const ZERO = ["BIF", "CLP", "DJF", "GNF", "JPY", "KMF", "KRW", "MGA", "PYG", "RWF", "UGX", "VND", "VUV", "XAF", "XOF", "XPF"];
const cors = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const connectPreflight = () => new Response(null, { headers: cors });
const ready = env => !!(env.STRIPE_CONNECT_CLIENT_ID && env.STRIPE_CONNECT_KEY && env.MEMBERS);
const sha = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const page = (title, text) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f7f4ef"><div style="max-width:440px;text-align:center;padding:24px"><h1 style="font-size:26px">${title}</h1><p style="font-size:17px;line-height:1.5">${text}</p></div></body>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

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
  if (cents < (ZERO.includes(cur.toUpperCase()) ? 5000 : 50)) return json({ error: "amount too small" }, 400);
  const unit = ZERO.includes(cur.toUpperCase()) ? Math.round(cents / 100) : cents;
  const name = (titles[0] + (titles.length > 1 ? ` (+${titles.length - 1})` : "")).slice(0, 200);
  const back = `${origin}/shop/#/order/${codes[0]}`;
  const form = new URLSearchParams({
    mode: "payment", success_url: `${origin}/shop/?paid=1#/order/${codes[0]}`, cancel_url: back,
    "line_items[0][quantity]": "1", "line_items[0][price_data][currency]": cur.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(unit), "line_items[0][price_data][product_data][name]": name,
    "metadata[peercraft]": "1", "metadata[codes]": codes.map(c => c.slice(0, 64)).join(","),
    "payment_intent_data[description]": "PeerCraft: " + name,
  });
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
  if (!r.ok || !j.url) return json({ error: (j.error && j.error.message) || "Stripe error" }, 502);
  return json({ url: j.url });
}

// POST /api/stripe/connect/webhook (Connect webhook): mark the orders of a paid session as paid.
export async function connectWebhook(env, request) {
  if (!env.STRIPE_CONNECT_WEBHOOK || !env.MEMBERS) return json({ error: "not set up" }, 503);
  const body = await request.text();
  if (!(await verify(env.STRIPE_CONNECT_WEBHOOK, request.headers.get("stripe-signature"), body))) return json({ error: "bad signature" }, 400);
  const ev = JSON.parse(body), o = (ev.data && ev.data.object) || {};
  if ((ev.type === "checkout.session.completed" || ev.type === "checkout.session.async_payment_succeeded") && o.payment_status === "paid" && o.metadata && o.metadata.peercraft) {
    for (const c of String(o.metadata.codes || "").split(",").filter(x => /^[0-9a-f]{32,64}$/.test(x)))
      await env.MEMBERS.put("paid:" + (await sha(c)), JSON.stringify({ at: Date.now() }), { expirationTtl: 400 * 86400 });
    // Per Stripe account: a payment made to some other shop's account must never mark this shop's order.
    if (/^acct_[A-Za-z0-9]+$/.test(ev.account || "")) for (const c of String(o.metadata.codes || "").split(",").filter(x => /^[0-9a-f]{32,64}$/.test(x)))
      await env.MEMBERS.put(`paidref:${orderRef(c)}:${ev.account}`, JSON.stringify({ at: Date.now() }), { expirationTtl: 400 * 86400 });
  }
  return json({ ok: true });
}

// GET /api/stripe/paid/<code> -> {paid}
export async function paidStatus(env, code) {
  if (!CODE.test(code || "")) return json({ error: "bad request" }, 400);
  return json({ paid: !!(await env.MEMBERS.get("paid:" + (await sha(code.slice(0, 64))))) });
}

// POST /api/stripe/paid-orders {store, secret, refs:[web_ref]} -> {connected, paid:[web_ref]}
// The seller's app asks which of its website orders Stripe has confirmed as paid.
export async function paidOrders(env, request, owns) {
  let b; try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const refs = (Array.isArray(b.refs) ? b.refs : []).filter(x => /^[0-9a-f]{64}$/.test(x)).slice(0, 40);
  const a = await env.MEMBERS.get("stripeacct:" + b.store, { type: "json" });
  if (!a || !a.acct) return json({ connected: false, paid: [] });
  const hit = await Promise.all(refs.map(r => env.MEMBERS.get(`paidref:${r}:${a.acct}`)));
  return json({ connected: true, paid: refs.filter((_, i) => hit[i]) });
}
