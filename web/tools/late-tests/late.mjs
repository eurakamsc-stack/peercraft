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
await run(T0 + 19 * DAY);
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
// ---- an order's promise is fixed when it is paid; the check is fair and patient ----
{
  const L = await import("../../src/late.js?second");
  // A table made before the newer columns existed gets them.
  const old = fakeD1();
  old._db.exec("CREATE TABLE late_watch (ref TEXT PRIMARY KEY, box TEXT NOT NULL, acct TEXT NOT NULL, store TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, newdate INTEGER NOT NULL DEFAULT 0, moves INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'watch', shipby INTEGER NOT NULL DEFAULT 0)");
  const e = { VISITS: old, STRIPE_CONNECT_KEY: "rk_test_y" }, db = old._db;
  const N = Date.now(), S2 = "uhCEk" + "t".repeat(48), P2 = "uhCkk" + "q".repeat(48);
  const own2 = async (st, sec) => st === S2 && sec === SEC;
  const ords = {}, sentMails = [], paid = [];
  let calls = 0, refundAnswer = null;
  const node2 = async (fn, x) => { calls++; return fn === "web_order_status" ? ords[x] ?? null : fn === "web_get_product" ? { product: { store: { id: S2 } } } : null; };
  const mail2 = async (store, kind, info) => { sentMails.push({ store, kind, n: info.n }); };
  const refund2 = async (acct, r, cents) => { if (refundAnswer) return refundAnswer; paid.push(r); return { refunded: cents }; };
  const go = (t, budget) => L.lateCheck(e, node2, mail2, refund2, t, budget);
  const mk = (ch, i = 0) => (ch.repeat(60) + String(i).padStart(4, "0"));
  const order = (c, extra = {}) => { ords[c] = { product_id: P2, title: "T", kind: "physical", status: "placed", placed_at: N * 1000, cancelled: false, total_fiat: "10.00", ...extra }; return c; };
  const meta = c => ({ store: S2, prodOf: { [c]: P2 } });
  const rowOf = c => db.prepare("SELECT * FROM late_watch WHERE ref = ?").get(orderRef(c));
  const info = async c => (await L.lateInfo(e, c)).json();

  await L.lateRule(e, post({ store: S2, secret: SEC, accept: true, days: { [P2]: 3 } }), own2);
  db.prepare("UPDATE late_rule SET at = ?").run(N - DAY);
  check(db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('late_watch') WHERE name IN ('days','due','fails','told')").get().n === 4, "older table: new columns added");
  // 1. paid while the rule is on; the same day the making time is raised and the rule taken back.
  const a1 = order(mk("1"));
  await L.watchPaid(e, [a1], "acct_2", meta(a1));
  check(rowOf(a1).days === 3 && rowOf(a1).store === S2, "payment keeps the shop and the listing's making time with the order");
  await L.lateRule(e, post({ store: S2, secret: SEC, days: { [P2]: 120 } }), own2);
  check((await (await L.lateRule(e, post({ store: S2, secret: SEC, accept: false }), own2)).json()).accepted === false, "seller takes the rule back");
  await go(N + DAY);
  check(rowOf(a1)?.shipby === N + 3 * DAY, "paid order keeps its date after the making time was raised and the rule taken back");
  let j = await info(a1);
  check(j.rule && j.shipBy === N + 3 * DAY && j.refundOn === N + 13 * DAY, "buyer's page still shows the date and the refund day");
  // An order paid after the rule was taken back is not watched.
  const a2 = order(mk("2"));
  await L.watchPaid(e, [a2], "acct_2", meta(a2));
  await go(N + DAY);
  check(!rowOf(a2) && !(await info(a2)).rule, "order paid after the rule was taken back: not under the rule");
  // Accepting again later doesn't drop the earlier order either.
  await L.lateRule(e, post({ store: S2, secret: SEC, accept: true, days: { [P2]: 120 } }), own2);
  await go(N + 3 * DAY);
  check(sentMails.filter(m => m.kind === "remind").length === 1 && rowOf(a1), "rule accepted again later: the earlier order is still watched (reminder sent)");
  await go(N + 12 * DAY);
  check(paid.length === 0, "day 12: not yet");
  await go(N + 13 * DAY);
  check(paid.length === 1 && paid[0] === orderRef(a1) && (await info(a1)).refunded, "day 13: refunded as promised");

  // 2. new date: limited, and the buyer's page shows it with the first date.
  const b1 = order(mk("3"));
  await L.watchPaid(e, [b1], "acct_2", meta(b1));          // 120 days now
  db.prepare("UPDATE late_watch SET days = 5 WHERE ref = ?").run(orderRef(b1));
  await go(N + 13 * DAY + 1);
  check(rowOf(b1).shipby === N + 5 * DAY, "second order: ship-by day 5");
  const first = Date.now() - 5 * DAY;                      // (as if its ship-by day was 5 days ago)
  db.prepare("UPDATE late_watch SET shipby = ? WHERE ref = ?").run(first, orderRef(b1));
  const nd = (date) => L.lateNewDate(e, post({ store: S2, secret: SEC, ref: orderRef(b1), date }), own2, node2);
  check((await nd(Date.now() + 44 * DAY)).status === 400, "new date more than 45 days after the first date: refused");
  check((await nd(Date.now() + 30 * DAY)).status === 200, "new date inside the limit: accepted");
  j = await info(b1);
  check(j.moved && j.was === first && j.shipBy > first && j.refundOn === j.shipBy + 10 * DAY, "buyer's page: moved, new date, and the first date");
  await nd(Date.now() + 31 * DAY);
  check((await nd(Date.now() + 32 * DAY)).status === 409 && rowOf(b1).shipby === first, "third move refused; the first date is kept");
  db.prepare("DELETE FROM late_watch").run();

  // 3. many open orders: every run stays inside its outside requests, and all get their turn.
  const T3 = N + 20 * DAY, many = [];
  db.prepare("UPDATE late_rule SET days = ?").run(JSON.stringify({ [P2]: 3 }));
  for (let i = 0; i < 40; i++) { const c = order(mk("a", i), { placed_at: (T3 - 3 * DAY) * 1000 }); many.push(c); await L.watchPaid(e, [c], "acct_2", meta(c)); db.prepare("UPDATE late_watch SET at = ? WHERE ref = ?").run(T3 - 3 * DAY + i, orderRef(c)); }
  sentMails.length = 0; let worst = 0, runs = 0;
  while (sentMails.length < 40 && runs < 40) { calls = 0; const m0 = sentMails.length; await go(T3 + runs * 3600e3, 24); worst = Math.max(worst, calls * 2 + sentMails.length - m0); runs++; }
  check(sentMails.length === 40 && runs <= 24, "40 orders due the same day: all reminded within the day's hourly runs (" + runs + " runs)");
  check(worst <= 24, "no run uses more outside requests than its number (most: " + worst + ")");
  calls = 0; await go(T3 + 30 * 3600e3, 24);
  check(calls === 0, "rows that are not due cost nothing");
  // The newest order is not starved by older rows that can't finish.
  for (const c of many.slice(0, 30)) delete ords[c];        // the node doesn't know these any more
  const fresh = order(mk("b"), { placed_at: (T3 + 2 * DAY) * 1000 });
  await L.watchPaid(e, [fresh], "acct_2", meta(fresh));
  sentMails.length = 0;
  for (let h = 0; h < 30; h++) await go(T3 + 5 * DAY + h * 3600e3, 24);
  check(sentMails.some(m => m.kind === "remind" && m.n === 0), "a new order still gets its turn while older rows keep failing");
  const failing = db.prepare("SELECT MIN(fails) AS lo, MAX(fails) AS hi FROM late_watch WHERE fails > 0").get();
  check(failing.hi <= 3, "rows that can't be checked are tried less and less often (" + failing.hi + " tries in 30 runs)");
  // The owner hears once.
  sentMails.length = 0;
  for (let dd = 6; dd < 16; dd++) await go(T3 + dd * DAY, 24);
  const told = sentMails.filter(m => m.kind === "stuck");
  check(told.length <= 10 && told.every(t => t.store === "") && told.reduce((a, t) => a + t.n, 0) === 30, "owner told once about each row that keeps failing, one e-mail a day at most (" + told.map(t => t.n).join(",") + ")");
  db.prepare("DELETE FROM late_watch").run(); db.prepare("DELETE FROM late_meta").run();

  // 4. a refund that keeps failing: backs off, the owner is told, then it stops; others go on.
  const T4 = N + 60 * DAY;
  const f1 = order(mk("c"), { placed_at: (T4 - 20 * DAY) * 1000 }), f2 = order(mk("d"), { placed_at: (T4 - 20 * DAY) * 1000 });
  await L.watchPaid(e, [f1], "acct_bad", meta(f1)); await L.watchPaid(e, [f2], "acct_2", meta(f2));
  const realRefund = refund2; paid.length = 0; sentMails.length = 0;
  let tries = 0;
  const pick = async (acct, r, cents) => { if (acct === "acct_bad") { tries++; return { error: "Stripe error", status: 502 }; } return realRefund(acct, r, cents); };
  const go4 = t => L.lateCheck(e, node2, mail2, pick, t, 24);
  await go4(T4);
  check(paid.length === 1 && paid[0] === orderRef(f2), "one refund fails: the other order is still refunded");
  for (let h = 1; h < 24; h++) await go4(T4 + h * 3600e3);
  check(tries === 1, "failed refund: not tried again every hour");
  for (let dd = 1; dd <= 80; dd++) await go4(T4 + dd * DAY);
  check(tries === 10 && rowOf(f1).state === "stuck" && rowOf(f1).box === "", "after 10 tries it stops (" + tries + ")");
  check(sentMails.filter(m => m.kind === "stuck").length === 1, "owner told once about the failed refund");
  j = await info(f1);
  check(!j.rule && !j.shipBy && !j.refunded, "buyer's page then shows how to ask for the money back, not a date");
  // Already given back in full by the seller: finished quietly.
  const g1 = order(mk("e"), { placed_at: (T4 - 20 * DAY) * 1000 });
  await L.watchPaid(e, [g1], "acct_2", meta(g1));
  sentMails.length = 0; refundAnswer = { error: "nothing left to give back", status: 409 };
  await go(T4 + 81 * DAY);
  check(rowOf(g1).state === "refunded" && sentMails.length === 0, "payment already given back by the seller: closed, no second note");
  refundAnswer = null;
  // No making time: dropped after two weeks, not kept for months.
  db.prepare("UPDATE late_rule SET days = '{}', at = ?").run(N - DAY);
  const n1 = order(mk("f"));
  await L.watchPaid(e, [n1], "acct_2", {});
  const at = rowOf(n1).at;
  await go(at + 13 * DAY);
  check(!!rowOf(n1), "listing with no making time: waits");
  await go(at + 15 * DAY);
  check(!rowOf(n1), "and is dropped after 14 days");
}
if (fails) process.exit(1);
