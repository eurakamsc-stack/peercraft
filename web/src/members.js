// Web showcase membership ("web vitrini"): the app stays free; being shown on
// peer-craft.com costs a monthly price after a free trial. The price follows how many
// listings the shop has on the site (TIERS); the app itself has no listing limit.
// Shops the site first saw before TIERS_FROM keep the flat $5 whatever their size: the
// pricing page promised "shops that join early keep their price".
//
// Everything lives in one KV value (binding MEMBERS, key "members"):
//   { stores: { <storeId>: { name, first, paid_until, sub, cust, plan, status, note, front_until } },
//     subs: { <stripeSubscriptionId>: <storeId> } }
// first       ms when the shop was first seen on the site (trial starts then)
// paid_until  ms until which the shop is paid (0 = never paid)
// web         true when the shop is run in the browser (src/sell.js syncWebShops)
// size        the TIERS step the shop is in (its "max"), written only when it changes
// front_until ms until which the shop's items stand in the "Featured" row of the site
//
// Variables (wrangler.jsonc "vars", all optional):
//   MEMBER_LINK_MONTH / MEMBER_LINK_YEAR  Stripe Payment Links (subscriptions)
//   MEMBER_LINK_MONTH_500 / MEMBER_LINK_MONTH_1000  Payment Links of the bigger steps ($10, $20);
//                                         while empty, the app says "payment opens soon"
//   MEMBER_LINK_WEB_100 / _500 / _1000    Payment Links of browser shops ($9.99, $14.99, $24.99)
//   MEMBER_PORTAL                         Stripe customer portal link (cancel / card change)
//   MEMBERSHIP_ENFORCE "1"                hide shops whose trial ended and who have not paid
//   TRIAL_DAYS                            default 90
// Secrets (Cloudflare dashboard > Worker > Settings > Variables, type Secret):
//   STRIPE_WEBHOOK_SECRET  signing secret of the Stripe webhook to /api/stripe-webhook
//   OWNER_KEY              password of the owner page /owner/
const KEY = "members";
const DAY = 86_400_000;
const GRACE = 3 * DAY;

export const TIERS = [{ max: 100, price: 5 }, { max: 500, price: 10 }, { max: 1000, price: 20 }];
// Shops run in the browser (src/sell.js, rec.web): the same steps, dearer because the shop runs on
// our server (owner, Jan 2 2027). Founding sellers are free for life either way (status "free").
export const WEB_TIERS = [{ max: 100, price: 9.99 }, { max: 500, price: 14.99 }, { max: 1000, price: 24.99 }];
export const TIERS_FROM = Date.UTC(2027, 0, 2);
/** The step for this many listings (above the last step: the last one, the owner talks to them). */
export const tierFor = n => TIERS.find(t => n <= t.max) || TIERS[TIERS.length - 1];
/** The step a shop pays: early app shops always the first one. */
export const tierOf = rec => rec?.web ? WEB_TIERS.find(t => t.max === rec.size) || WEB_TIERS[0] : !rec || rec.first < TIERS_FROM ? TIERS[0] : TIERS.find(t => t.max === rec.size) || TIERS[0];

export async function loadMembers(env) {
  if (!env.MEMBERS) return { stores: {}, subs: {} };
  const v = await env.MEMBERS.get(KEY, { type: "json" });
  return v && v.stores ? { subs: {}, ...v } : { stores: {}, subs: {} };
}
export async function saveMembers(env, m) {
  if (env.MEMBERS) await env.MEMBERS.put(KEY, JSON.stringify(m));
}
const trialDays = env => Number(env.TRIAL_DAYS || 90);

export function statusOf(env, rec, now = Date.now()) {
  if (!rec) return { status: "new", trial_ends: now + trialDays(env) * DAY, paid_until: 0 };
  const trial_ends = rec.first + trialDays(env) * DAY;
  const paid_until = rec.paid_until || 0;
  let status = "expired";
  if (rec.status === "free") status = "free"; // given free by the owner
  else if (paid_until + GRACE > now) status = rec.status === "canceled" ? "canceled" : "active";
  else if (trial_ends > now) status = "trial";
  return { status, trial_ends, paid_until };
}
export const shown = (env, rec) => !env.MEMBERSHIP_ENFORCE || env.MEMBERSHIP_ENFORCE === "0" || statusOf(env, rec).status !== "expired";

// Called whenever the site fetches the product list: notes new shops (their trial
// starts now) and, when enforcing, drops shops that are not shown.
export async function filterList(env, list) {
  if (!env.MEMBERS || !Array.isArray(list)) return list;
  const m = await loadMembers(env);
  let changed = false;
  const now = Date.now(), count = {};
  for (const p of list) {
    const st = p && p.store;
    if (!st || !st.id) continue;
    count[st.id] = (count[st.id] || 0) + 1;
    const rec = m.stores[st.id];
    if (!rec) { m.stores[st.id] = { name: st.name || "", first: now, paid_until: 0 }; changed = true; }
    else if (st.name && rec.name !== st.name) { rec.name = st.name; changed = true; }
  }
  for (const [id, n] of Object.entries(count)) {
    const size = tierFor(n).max;
    if ((m.stores[id].size || TIERS[0].max) !== size) { m.stores[id].size = size; changed = true; }
  }
  if (changed) await saveMembers(env, m);
  for (const p of list) if (p && p.store && m.stores[p.store.id]?.front_until > now) p.store.front = true;
  // The shop page says so: for these shops our server holds the key (privacy page).
  for (const p of list) if (p && p.store && m.stores[p.store.id]?.web) p.store.web = true;
  return list.filter(p => !p || !p.store || shown(env, m.stores[p.store.id]));
}

const json = (v, status = 200, extra = {}) => new Response(JSON.stringify(v), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store", ...extra } });
const cors = { "access-control-allow-origin": "*" };
const ID = /^[A-Za-z0-9_-]{20,120}$/;

// GET /api/member/<storeId>: what the seller's app shows in "Web showcase".
export async function memberInfo(env, id, ensureStore) {
  if (!ID.test(id)) return json({ error: "bad id" }, 400, cors);
  const m = await loadMembers(env);
  let rec = m.stores[id];
  if (!rec && env.MEMBERS && (await ensureStore(id))) {
    rec = m.stores[id] = { name: "", first: Date.now(), paid_until: 0 };
    await saveMembers(env, m);
  }
  const ref = `client_reference_id=${encodeURIComponent(id)}`;
  const link = u => (u ? u + (u.includes("?") ? "&" : "?") + ref : "");
  // Apps up to 1.0 write "$5" on the button themselves, so the bigger steps are never sent as
  // links.month: the price shown and the amount charged must not differ.
  const tier = tierOf(rec), base = tier === TIERS[0];
  return json({
    ...statusOf(env, rec), plan: rec?.plan || "", enforce: !!env.MEMBERSHIP_ENFORCE && env.MEMBERSHIP_ENFORCE !== "0",
    links: { month: base ? link(env.MEMBER_LINK_MONTH) : "", year: base ? link(env.MEMBER_LINK_YEAR) : "", portal: env.MEMBER_PORTAL || "" },
    tier: { max: tier.max, price: tier.price, link: base ? "" : link(env[(rec?.web ? "MEMBER_LINK_WEB_" : "MEMBER_LINK_MONTH_") + tier.max]) },
    web: !!rec?.web,
  }, 200, cors);
}

// Stripe signature check (Stripe-Signature: t=...,v1=...), HMAC-SHA256 of "t.body".
export async function verify(secret, header, body) {
  const parts = Object.fromEntries((header || "").split(",").map(x => x.split("=")));
  const sigs = (header || "").split(",").filter(x => x.startsWith("v1=")).map(x => x.slice(3));
  if (!parts.t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${body}`)));
  const hex = [...mac].map(b => b.toString(16).padStart(2, "0")).join("");
  const h = new TextEncoder().encode(hex);
  return sigs.some(s => s.length === hex.length && crypto.subtle.timingSafeEqual(new TextEncoder().encode(s), h));
}

// POST /api/stripe-webhook. Events to send: checkout.session.completed, invoice.paid,
// customer.subscription.updated, customer.subscription.deleted.
export async function stripeWebhook(env, request) {
  if (!env.STRIPE_WEBHOOK_SECRET || !env.MEMBERS) return json({ error: "not set up" }, 503);
  const body = await request.text();
  if (!(await verify(env.STRIPE_WEBHOOK_SECRET, request.headers.get("stripe-signature"), body)))
    return json({ error: "bad signature" }, 400);
  const ev = JSON.parse(body);
  const o = ev.data && ev.data.object || {};
  const m = await loadMembers(env);
  const now = Date.now();
  const rec = id => (m.stores[id] ||= { name: "", first: now, paid_until: 0 });
  if (ev.type === "checkout.session.completed" && o.mode === "subscription" && ID.test(o.client_reference_id || "")) {
    const r = rec(o.client_reference_id);
    r.sub = o.subscription || r.sub; r.cust = o.customer || r.cust; r.status = "active";
    r.paid_until = Math.max(r.paid_until || 0, now + 32 * DAY); // until the first invoice tells the real period
    if (r.sub) m.subs[r.sub] = o.client_reference_id;
  } else if (ev.type === "invoice.paid" || ev.type === "invoice.payment_succeeded") {
    const subId = o.subscription || o.parent?.subscription_details?.subscription;
    const id = subId && m.subs[subId];
    if (!id) return json({ ok: true, note: "unknown subscription" });
    const end = Math.max(0, ...((o.lines && o.lines.data) || []).map(l => (l.period && l.period.end) || 0)) * 1000;
    const r = rec(id);
    if (end) { r.paid_until = Math.max(r.paid_until || 0, end); r.plan = end - now > 60 * DAY ? "year" : "month"; }
    if (r.status !== "canceled") r.status = "active";
  } else if (ev.type === "customer.subscription.updated" || ev.type === "customer.subscription.deleted") {
    const id = m.subs[o.id];
    if (!id) return json({ ok: true, note: "unknown subscription" });
    const r = rec(id);
    if (ev.type === "customer.subscription.deleted" || o.cancel_at_period_end) r.status = "canceled";
    else if (o.status === "active") r.status = "active";
    const end = (o.items?.data?.[0]?.current_period_end || o.current_period_end || 0) * 1000;
    if (end && o.status === "active") r.paid_until = Math.max(r.paid_until || 0, end);
  } else return json({ ok: true, note: "ignored" });
  await saveMembers(env, m);
  return json({ ok: true });
}

// Owner page API: GET list, POST {store, action: "free" | "unfree" | "extend", days}.
// null when the request carries the owner key, else the error response.
export async function checkOwner(env, request) {
  const auth = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!env.OWNER_KEY) return json({ error: "OWNER_KEY not set" }, 503);
  if (!env.MEMBERS) return json({ error: "no storage" }, 503);
  const a = new TextEncoder().encode(auth), b = new TextEncoder().encode(env.OWNER_KEY);
  if (a.length !== b.length || !crypto.subtle.timingSafeEqual(a, b)) return json({ error: "wrong key" }, 401);
  return null;
}

export async function ownerApi(env, request) {
  const bad = await checkOwner(env, request);
  if (bad) return bad;
  const m = await loadMembers(env);
  if (request.method === "POST") {
    const { store, action, days } = await request.json();
    const r = m.stores[store];
    if (!r) return json({ error: "unknown shop" }, 404);
    if (action === "free") r.status = "free";
    else if (action === "unfree") delete r.status;
    else if (action === "extend") r.paid_until = Math.max(r.paid_until || 0, Date.now()) + Math.min(Number(days) || 0, 3660) * DAY;
    else return json({ error: "bad action" }, 400);
    await saveMembers(env, m);
  }
  const rows = Object.entries(m.stores).map(([id, r]) => ({ id, name: r.name, first: r.first, plan: r.plan || "", sub: !!r.sub, web: !!r.web, price: tierOf(r).price, ...statusOf(env, r) }));
  return json({ enforce: !!env.MEMBERSHIP_ENFORCE && env.MEMBERSHIP_ENFORCE !== "0", trial_days: trialDays(env),
    links: { month: !!env.MEMBER_LINK_MONTH, year: !!env.MEMBER_LINK_YEAR, portal: !!env.MEMBER_PORTAL, webhook: !!env.STRIPE_WEBHOOK_SECRET }, rows });
}
