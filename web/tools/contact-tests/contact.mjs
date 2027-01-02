// node web/tools/contact-tests/contact.mjs : checks the Contact us form backend (src/contact.js) with a fake D1. Messages stay in the panel; no e-mail.
import { fakeD1 } from "../guard-tests/d1.mjs";
import { sendContact, ownerContact } from "../../src/contact.js";
const sent = [];
globalThis.fetch = async (url, o) => { sent.push(JSON.parse(o.body)); return { ok: true }; };
const env = { VISITS: fakeD1(), RESEND_API_KEY: "x", OWNER_EMAIL: "owner@example.com" };
const req = (b, h = {}) => new Request("https://peer-craft.com/api/contact", { method: "POST", body: JSON.stringify(b),
  headers: { "user-agent": "Mozilla/5.0 Chrome", "sec-fetch-site": "same-origin", "cf-connecting-ip": "1.2.3.4", ...h } });
const ok = { name: "Ada <b>", email: "ada@example.com", text: "Hello, how do I open a shop?", topic: "sell", lang: "en", ms: 9000 };
let fails = 0; const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const st = async b => (await sendContact(env, req(b))).status;
check(await st(ok) === 200, "good message accepted");
check(sent.length === 0, "no e-mail sent (panel only)");
check(await st({ ...ok, hp: "spam" }) === 200 && sent.length === 0, "honeypot: silently dropped");
check(await st({ ...ok, ms: 500 }) === 200 && sent.length === 0, "too fast: silently dropped");
check(await st({ ...ok, email: "nope" }) === 400, "bad e-mail refused");
check(await st({ ...ok, name: "" }) === 400, "no name refused");
check(await st({ ...ok, text: "hi" }) === 400, "short text refused");
check((await sendContact(env, req(ok, { "user-agent": "curl/8" }))).status === 400, "non-browser refused");
check(await st(ok) === 200 && await st(ok) === 200, "2nd and 3rd in the hour accepted");
check(await st(ok) === 429, "4th in the hour refused");
check((await sendContact(env, req(ok, { "cf-connecting-ip": "5.6.7.8" }))).status === 200, "other address still accepted");
check(await st({ ...ok, email: "çağ@example.com" }) === 429, "(same ip still limited)");
const own = (b) => ownerContact(env, new Request("https://x/api/owner/contact", b ? { method: "POST", body: JSON.stringify(b) } : {}), async () => null);
let j = await (await own()).json();
check(j.list.length === 4 && !("ip" in j.list[0]), "owner list without ip code");
j = await (await own({ id: j.list[0].id, status: "answered" })).json();
check(j.list.some(r => r.status === "answered"), "mark answered");
j = await (await own({ id: j.list[0].id, remove: true })).json();
check(j.list.length === 3, "delete");
const deny = await ownerContact(env, new Request("https://x/api/owner/contact"), async () => new Response("no", { status: 401 }));
check(deny.status === 401, "owner check enforced");
// Daily limits: one connection, and all together.
{
  const db = env.VISITS._db, sendAs = (ip, b = ok) => sendContact(env, req(b, { "cf-connecting-ip": ip }));
  const age = () => db.prepare("UPDATE contact SET at = at - 2 * 3600000").run(); // two hours later, same day
  db.prepare("DELETE FROM contact").run();
  let n = 0;
  for (let h = 0; h < 4; h++) { for (let i = 0; i < 3; i++) if ((await sendAs("3.3.3.3")).status === 200) n++; age(); }
  check(n === 6, "one connection: 6 messages a day at most (got " + n + ")");
  db.prepare("DELETE FROM contact").run();
  await sendAs("2001:db8:5:6::1"); await sendAs("2001:db8:5:6:1::2"); await sendAs("2001:db8:5:6:ffff::3");
  check((await sendAs("2001:db8:5:6:abcd::4")).status === 429 && (await sendAs("2001:db8:5:7::1")).status === 200, "addresses of one IPv6 home connection count as one");
  db.prepare("DELETE FROM contact").run();
  // 40 connections fill the day's usual number...
  for (let h = 0; h < 2; h++) { for (let k = 0; k < 40; k++) for (let i = 0; i < 3; i++) await sendAs("10.0." + k + ".1"); age(); }
  check(db.prepare("SELECT COUNT(*) AS n FROM contact").get().n === 200, "usual number for a day: 200");
  check((await sendAs("10.0.0.1")).status === 429, "past it: a connection that already wrote today waits");
  check((await sendAs("77.1.1.1")).status === 200, "past it: a new visitor's message is still taken");
  check((await sendAs("77.1.1.1")).status === 429, "(once)");
}
process.exit(fails ? 1 : 0);
