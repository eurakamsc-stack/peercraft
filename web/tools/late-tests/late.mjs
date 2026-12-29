// node web/tools/late-tests/late.mjs : the late-order money-back rule (src/late.js) with a fake D1, node and Stripe.
import { fakeD1 } from "../guard-tests/d1.mjs";
import { lateCheck, lateInfo, lateNewDate, lateRule, lateState, watchPaid } from "../../src/late.js";
import { orderRef } from "../../src/orderref.js";
const env = { VISITS: fakeD1(), STRIPE_CONNECT_KEY: "rk_test_x" };
const DAY = 86400e3, T0 = Date.now() - 8 * DAY;
const STORE = "uhCEk" + "s".repeat(48), PROD = "uhCkk" + "p".repeat(48), SEC = "x".repeat(64);
const code = "a".repeat(64), code2 = "b".repeat(64), code3 = "c".repeat(64), ref = orderRef(code), ref2 = orderRef(code2);
const orders = { [code]: { product_id: PROD, title: "Oyma kutu", kind: "physical", status: "placed", placed_at: T0 * 1000, cancelled: false },
  [code2]: { product_id: PROD, title: "Kolye", kind: "physical", status: "placed", placed_at: T0 * 1000, cancelled: false },
  [code3]: { product_id: PROD, title: "PDF", kind: "digital", status: "placed", placed_at: T0 * 1000, cancelled: false } };
const nodeCall = async (fn, x) => fn === "web_order_status" ? orders[x] ?? null : fn === "web_get_product" ? (x === PROD ? { product: { store: { id: STORE } } } : null) : null;
const owns = async (st, s) => st === STORE && s === SEC;
const mails = [], refunds = [];
const mail = async (store, kind, info) => mails.push({ kind, n: info.n, store });
const refund = async (acct, r) => { refunds.push(r); return { refunded: 100 }; };
const post = b => new Request("https://x/api/late/x", { method: "POST", body: JSON.stringify(b) });
let fails = 0; const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const run = t => lateCheck(env, nodeCall, mail, refund, t);

const code4 = "d".repeat(64);
orders[code4] = { ...orders[code], title: "Eski" };
await watchPaid(env, [code4], "acct_1");
await run(T0 + 30 * DAY);
check(refunds.length === 0 && mails.length === 0 && env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM late_watch").get().n === 0, "shop that didn't accept the rule: nothing happens");
check((await lateRule(env, post({ store: STORE, secret: "bad".repeat(10), accept: true }), owns)).status === 403, "someone else can't accept for the shop");
await lateRule(env, post({ store: STORE, secret: SEC, accept: true, days: {} }), owns);
await watchPaid(env, [code4], "acct_1");
await run(T0 + 30 * DAY);
check(refunds.length === 0 && env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM late_watch").get().n === 0, "order placed before the seller accepted: never counts");
// The rule was accepted a day before these orders.
env.VISITS._db.prepare("UPDATE late_rule SET at = ?").run(T0 - DAY);
await watchPaid(env, [code, code2, code3], "acct_1");
check(!JSON.stringify(env.VISITS._db.prepare("SELECT * FROM late_watch").all()).includes(code), "order codes are kept locked");
await run(T0 + 30 * DAY);
check(refunds.length === 0, "no making time known: no refund (never leans on a default)");
await lateRule(env, post({ store: STORE, secret: SEC, days: { [PROD]: 7 } }), owns);
check(env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM late_watch").get().n === 2, "digital order dropped");
await run(T0 + 3 * DAY);
check(mails.length === 0, "before ship-by: no reminder");
await run(T0 + 7 * DAY);
check(mails.length === 2 && mails.every(m => m.kind === "remind" && m.n === 0), "ship-by day: reminder for each order");
await run(T0 + 7 * DAY + 3600e3);
check(mails.length === 2, "same day again: no second e-mail");
// The seller agreed a new date for the second order.
const nd = await lateNewDate(env, post({ store: STORE, secret: SEC, ref: ref2, date: Date.now() + 20 * DAY }), owns, nodeCall);
check(nd.status === 200, "seller sets a new date");
check((await lateNewDate(env, post({ store: STORE, secret: SEC, ref: ref2, date: Date.now() + 200 * DAY }), owns, nodeCall)).status === 400, "new date too far refused");
await run(T0 + 10 * DAY);
check(mails.filter(m => m.n === 3).length === 1, "+3 days: one reminder (the moved order waits)");
orders[code].status = "shipped";
await run(T0 + 20 * DAY);
check(refunds.length === 0 && env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM late_watch WHERE ref = ?").get(ref).n === 0, "marked as sent: no refund, row gone");
// Second order: new date is now + 20 days; refund only 10 days after that.
const newdate = env.VISITS._db.prepare("SELECT newdate FROM late_watch WHERE ref = ?").get(ref2).newdate;
await run(newdate + 9 * DAY);
check(refunds.length === 0, "9 days after the new date: not yet");
await run(newdate + 10 * DAY);
check(refunds.length === 1 && refunds[0] === ref2 && mails.at(-1).kind === "refunded", "10 days after: refunded, seller told");
const info = await (await lateInfo(env, code2)).json();
check(info.refunded && info.moved && info.rule, "buyer page sees refunded");
const stt = await (await lateState(env, post({ store: STORE, secret: SEC, refs: [ref2] }), owns)).json();
check(stt.refunded.includes(ref2), "seller's app sees the refund");
await run(newdate + 30 * DAY);
check(refunds.length === 1, "never refunded twice");
// Refund permission check: no money moves, once an hour at most.
{
  const { refundProbe } = await import("../../src/late.js");
  const real = globalThis.fetch; let calls = 0, answer = 404;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ error: { code: answer === 404 ? "resource_missing" : undefined, message: answer === 404 ? "No such payment_intent" : "The provided key does not have the required permissions" } }), { status: answer }); };
  const t = Date.now();
  check((await (await refundProbe(env, t)).json()).refunds === true, "refund check: key may refund");
  answer = 403;
  check((await (await refundProbe(env, t + 60e3)).json()).refunds === true && calls === 1, "refund check: asked once an hour at most");
  check((await (await refundProbe(env, t + 2 * 3600e3)).json()).refunds === false, "refund check: key without refund permission");
  globalThis.fetch = real;
}
// A paid order keeps the ship-by date it got first: changing the making time later doesn't move it.
{
  const c5 = "e".repeat(64), P5 = PROD, T5 = Date.now();
  orders[c5] = { product_id: P5, title: "Yorgan", kind: "physical", status: "placed", placed_at: T5 * 1000, cancelled: false, total_fiat: "80.00" };
  const got = [];
  const run5 = t => lateCheck(env, nodeCall, mail, async (a, r, cents) => { got.push(cents); return { refunded: cents }; }, t);
  await lateRule(env, post({ store: STORE, secret: SEC, days: { [P5]: 28 } }), owns);
  await watchPaid(env, [c5], "acct_1");
  await run5(T5 + DAY);
  await lateRule(env, post({ store: STORE, secret: SEC, days: { [P5]: 3 } }), owns);
  await run5(T5 + 17 * DAY);
  check(got.length === 0, "making time shortened after payment: no early refund");
  await lateRule(env, post({ store: STORE, secret: SEC, days: { [P5]: 120 } }), owns);
  await run5(T5 + 38 * DAY);
  check(got.length === 1 && got[0] === 8000, "making time lengthened after payment: refund still on day 38, only this order's 80.00");
}
if (fails) process.exit(1);
