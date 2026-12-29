// Late orders: money back when a seller doesn't send (rule Özge approved on Dec 29, 2026).
//
// The rule, for physical website orders paid by card on the shop's own Stripe (Stripe Connect):
// - ship-by date = order time + the listing's making time (processing days), or a new date the
//   seller agreed with the buyer (the buyer sees it on the order page);
// - the seller gets an e-mail on the ship-by day, 3 days and 7 days after it, if the order is
//   still not marked as sent ("did you forget to mark it?");
// - 10 days after the ship-by date, still not marked as sent: the whole order is refunded from the
//   shop's Stripe to the buyer's card (refundOrder in stripeconnect.js), and the seller is told.
//   Only that order: when one card payment paid several orders, the others are not touched.
// - the ship-by date is fixed the first time it is known (a later change of the making time
//   doesn't move it); only a new date agreed with the buyer does.
// It only works for shops that accepted the rule in the app (when connecting Stripe, or later in
// Settings), and only for listings whose making time the app reported. Digital orders are sent at
// once and never count. Other payments (PayPal, iyzico, own card link, pickup) can't be refunded by
// us: the buyer's order page shows how to ask for the money back there.
//
// D1 (binding VISITS):
//   late_rule  (store, at, days = {listing id: making days})                    one row per shop
//   late_watch (ref, box = the order code locked with the Worker's key, acct, store, at,
//               newdate, moves, sent = reminders sent (bits), state: watch | refunded)
// The order code is the buyer's key to their order page, so it is kept locked (AES-GCM, key
// from STRIPE_CONNECT_KEY), and the row goes as soon as the order is sent, cancelled or refunded.
//   POST /api/late/rule    { store, secret, accept?: bool, days?: {id: n} } -> { accepted, at }
//   POST /api/late/newdate { store, secret, ref, date (ms) }                -> { ok, shipBy }
//   POST /api/late/state   { store, secret, refs: [ref] }                  -> { refunded: [ref], dates: {ref: ms} }
//   GET  /api/late/<code>                                                   -> { rule, shipBy?, moved?, refunded? }
import { orderRef } from "./orderref.js";

const DAY = 86400e3, GRACE = 10, REMIND = [0, 3, 7], MAX_MOVES = 2, MAX_AHEAD = 90 * DAY, KEEP = 150 * DAY;
const ID = /^[A-Za-z0-9_-]{20,120}$/, REF = /^[0-9a-f]{64}$/, CODE = /^[0-9a-f]{32,128}$/;
const DDL = [
  "CREATE TABLE IF NOT EXISTS late_rule (store TEXT PRIMARY KEY, at INTEGER NOT NULL, days TEXT NOT NULL DEFAULT '{}')",
  "CREATE TABLE IF NOT EXISTS late_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL, at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS late_watch (ref TEXT PRIMARY KEY, box TEXT NOT NULL, acct TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, newdate INTEGER NOT NULL DEFAULT 0, moves INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'watch', shipby INTEGER NOT NULL DEFAULT 0)",
];
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...cors } });
export const latePreflight = () => new Response(null, { headers: cors });

let made = false;
async function db(env) {
  if (!env.VISITS) return null;
  if (!made) { await env.VISITS.batch(DDL.map(q => env.VISITS.prepare(q))); made = true; }
  return env.VISITS;
}
async function body(request) { try { const t = await request.text(); return t.length <= 64000 ? JSON.parse(t) : null; } catch { return null; } }
const b64 = b => btoa(String.fromCharCode(...b));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function lockKey(env) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(String(env.STRIPE_CONNECT_KEY || "")), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: new TextEncoder().encode("peercraft-late"), info: new TextEncoder().encode("order code") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function lock(env, code) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await lockKey(env), new TextEncoder().encode(code)));
  return b64(iv) + "." + b64(c);
}
async function unlock(env, box) {
  try {
    const [iv, c] = box.split(".").map(unb64);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, await lockKey(env), c));
  } catch { return ""; }
}

/** After a Stripe payment (connectWebhook): watch each paid order until it is sent. */
export async function watchPaid(env, codes, acct) {
  const d = await db(env);
  if (!d || !env.STRIPE_CONNECT_KEY) return;
  for (const c of codes) {
    if (!CODE.test(c)) continue;
    await d.prepare("INSERT OR IGNORE INTO late_watch (ref, box, acct, at) VALUES (?1, ?2, ?3, ?4)").bind(orderRef(c), await lock(env, c), acct, Date.now()).run();
  }
}

const daysOf = r => { try { const v = JSON.parse(r?.days || "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } };

/** The seller's app: accept the rule (or take it back) and report its listings' making times. */
export async function lateRule(env, request, owns) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const days = {};
  for (const [k, v] of Object.entries(b.days && typeof b.days === "object" ? b.days : {}).slice(0, 2000))
    if (ID.test(k) && Number.isInteger(v) && v >= 1 && v <= 120) days[k] = v;
  let r = await d.prepare("SELECT * FROM late_rule WHERE store = ?1").bind(b.store).first();
  if (b.accept === false) { await d.prepare("DELETE FROM late_rule WHERE store = ?1").bind(b.store).run(); return json({ accepted: false }); }
  if (b.accept === true && !r) {
    await d.prepare("INSERT INTO late_rule (store, at, days) VALUES (?1, ?2, ?3)").bind(b.store, Date.now(), JSON.stringify(days)).run();
    r = { at: Date.now() };
  } else if (r && b.days) await d.prepare("UPDATE late_rule SET days = ?2 WHERE store = ?1").bind(b.store, JSON.stringify(days)).run();
  return json({ accepted: !!r, at: r?.at || 0 });
}

/** Ship-by time of a watched order, or 0 when the rule can't apply (no making time known). */
function shipByOf(row, status, rule) {
  if (row.newdate) return row.newdate;
  // Fixed the first time it is known: a making time changed later must not move a paid order's date.
  if (row.shipby) return row.shipby;
  const days = daysOf(rule)[status.product_id];
  if (!days) return 0;
  return Math.floor(Number(status.placed_at) / 1000) + days * DAY;
}

/** The seller agreed a new date with the buyer: the 10 days count from it (twice at most). */
export async function lateNewDate(env, request, owns, nodeCall) {
  const d = await db(env);
  if (!d) return json({ error: "off" }, 503);
  const b = await body(request);
  const date = Number(b?.date), now = Date.now();
  if (!b || !ID.test(b.store || "") || !REF.test(b.ref || "") || !Number.isFinite(date) || date < now || date > now + MAX_AHEAD) return json({ error: "bad request" }, 400);
  if (!(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const row = await d.prepare("SELECT * FROM late_watch WHERE ref = ?1 AND state = 'watch'").bind(b.ref).first();
  if (!row) return json({ error: "no such order" }, 404);
  if (!row.store) {
    const st = await nodeCall("web_order_status", await unlock(env, row.box));
    const pg = st && (await nodeCall("web_get_product", st.product_id));
    const store = pg?.product?.store?.id || "";
    if (store !== b.store) return json({ error: "not your order" }, 403);
  } else if (row.store !== b.store) return json({ error: "not your order" }, 403);
  if (row.moves >= MAX_MOVES) return json({ error: "moved too often" }, 409);
  await d.prepare("UPDATE late_watch SET newdate = ?2, moves = moves + 1, sent = 0, store = ?3 WHERE ref = ?1").bind(b.ref, Math.floor(date), b.store).run();
  return json({ ok: true, shipBy: Math.floor(date) });
}

/** The seller's app: which of its orders were refunded by the rule, and the new dates. */
export async function lateState(env, request, owns) {
  const d = await db(env);
  if (!d) return json({ refunded: [], dates: {} });
  const b = await body(request);
  if (!b || !ID.test(b.store || "") || !(await owns(b.store, b.secret))) return json({ error: "not your shop" }, 403);
  const refs = (Array.isArray(b.refs) ? b.refs : []).filter(x => REF.test(x)).slice(0, 100);
  const refunded = [], dates = {};
  for (const ref of refs) {
    const r = await d.prepare("SELECT state, newdate, store FROM late_watch WHERE ref = ?1").bind(ref).first();
    if (!r || (r.store && r.store !== b.store)) continue;
    if (r.state === "refunded") refunded.push(ref);
    if (r.newdate) dates[ref] = r.newdate;
  }
  return json({ refunded, dates });
}

/** The buyer's order page. */
export async function lateInfo(env, code) {
  const d = await db(env);
  if (!d || !CODE.test(code || "")) return json({ rule: false });
  const r = await d.prepare("SELECT * FROM late_watch WHERE ref = ?1").bind(orderRef(code)).first();
  if (!r) return json({ rule: false });
  const rule = r.store ? await d.prepare("SELECT 1 FROM late_rule WHERE store = ?1").bind(r.store).first() : null;
  return json({ rule: !!rule, ...(r.shipby ? { shipBy: r.shipby, refundOn: r.shipby + GRACE * DAY } : {}), ...(r.newdate ? { moved: true } : {}), ...(r.state === "refunded" ? { refunded: true } : {}) });
}

/** Daily (cron). `mail(store, kind, info)` writes to the seller; `refund(acct, ref, cents)` gives this
 *  order's money back (cents = the order's own total). */
export async function lateCheck(env, nodeCall, mail, refund, now = Date.now()) {
  const d = await db(env);
  if (!d || !env.STRIPE_CONNECT_KEY) return;
  await d.prepare("DELETE FROM late_watch WHERE state = 'refunded' AND at < ?1").bind(now - KEEP).run();
  const rows = (await d.prepare("SELECT * FROM late_watch WHERE state = 'watch' ORDER BY at LIMIT 300").all()).results || [];
  for (const row of rows) {
    const gone = () => d.prepare("DELETE FROM late_watch WHERE ref = ?1").bind(row.ref).run();
    const code = await unlock(env, row.box);
    const st = code ? await nodeCall("web_order_status", code) : null;
    if (!st) { if (now - row.at > KEEP) await d.prepare("DELETE FROM late_watch WHERE ref = ?1").bind(row.ref).run(); continue; }
    if (st.cancelled || st.status !== "placed" || st.kind === "digital") { await d.prepare("DELETE FROM late_watch WHERE ref = ?1").bind(row.ref).run(); continue; }
    let store = row.store;
    if (!store) {
      const pg = await nodeCall("web_get_product", st.product_id);
      store = pg?.product?.store?.id || "";
      if (!store) continue;
      await d.prepare("UPDATE late_watch SET store = ?2 WHERE ref = ?1").bind(row.ref, store).run();
    }
    const rule = await d.prepare("SELECT * FROM late_rule WHERE store = ?1").bind(store).first();
    // The rule only counts for orders placed after the seller accepted it.
    if (!rule || Number(st.placed_at) / 1000 < rule.at) { await gone(); continue; }
    const shipBy = shipByOf(row, st, rule);
    if (!shipBy) { if (now - row.at > KEEP) await gone(); continue; }
    if (shipBy !== row.shipby) await d.prepare("UPDATE late_watch SET shipby = ?2 WHERE ref = ?1").bind(row.ref, shipBy).run();
    const info = { title: st.title, shipBy, refundOn: shipBy + GRACE * DAY };
    if (now >= shipBy + GRACE * DAY) {
      // Only this order's own total: other orders of the same basket share the payment.
      const r = await refund(row.acct, row.ref, Math.round(Number(st.total_fiat || 0) * 100));
      if (r && !r.error) {
        await d.prepare("UPDATE late_watch SET state = 'refunded', box = '' WHERE ref = ?1").bind(row.ref).run();
        await mail(store, "refunded", info).catch(() => {});
      }
      continue;
    }
    // The latest reminder due and not sent yet (one e-mail a day at most).
    const due = REMIND.map((k, i) => (now >= shipBy + k * DAY && !(row.sent & (1 << i)) ? i : -1)).filter(i => i >= 0);
    if (due.length) {
      const i = due[due.length - 1];
      await mail(store, "remind", { ...info, n: REMIND[i] }).catch(() => {});
      await d.prepare("UPDATE late_watch SET sent = ?2 WHERE ref = ?1").bind(row.ref, row.sent | due.reduce((m, j) => m | (1 << j), 0)).run();
    }
  }
}

/** Can the site's Stripe key make refunds at all? Asks Stripe to refund a payment that doesn't exist:
 *  "no such payment" means yes, "no permission" means no. No money moves. At most once an hour. */
export async function refundProbe(env, now = Date.now()) {
  const d = await db(env);
  if (!d || !env.STRIPE_CONNECT_KEY) return json({ refunds: null });
  const old = await d.prepare("SELECT v, at FROM late_meta WHERE k = 'probe'").first();
  if (old && now - old.at < 3600e3) return json({ refunds: old.v === "yes" ? true : old.v === "no" ? false : null, at: old.at });
  let v = "unknown";
  try {
    const r = await fetch("https://api.stripe.com/v1/refunds", { method: "POST",
      headers: { authorization: "Bearer " + env.STRIPE_CONNECT_KEY, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ payment_intent: "pi_peercraftprobe00000000000" }) });
    const j = await r.json().catch(() => ({})), e = j.error || {};
    if (r.status === 401 || r.status === 403 || /permission/i.test(e.message || "")) v = "no";
    else if (r.status === 404 || e.code === "resource_missing" || /no such/i.test(e.message || "")) v = "yes";
  } catch {}
  await d.prepare("INSERT OR REPLACE INTO late_meta (k, v, at) VALUES ('probe', ?1, ?2)").bind(v, now).run();
  return json({ refunds: v === "yes" ? true : v === "no" ? false : null, at: now });
}
