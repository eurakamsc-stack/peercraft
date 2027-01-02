// node web/tools/sell-tests/sell.mjs : shops in the browser, the website's side (src/sell.js, members.js WEB_TIERS).
import { ownerBrowser, sellOpen, sellProxy, syncWebShops } from "../../src/sell.js";
import { memberInfo } from "../../src/members.js";
let fails = 0; const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const id = c => "uhCkk" + c.repeat(48), now = Date.now();
const kv = new Map([["members", JSON.stringify({ stores: { [id("a")]: { name: "A", first: now, size: 500 }, [id("b")]: { name: "B", first: now, web: true }, [id("c")]: { name: "C", first: 1, status: "free" } }, subs: {} })]]);
const env = { NODE_ORIGIN: "https://node.test", SELL_OPEN: "1", RESEND_API_KEY: "x", MEMBER_LINK_WEB_500: "https://pay.test/w500", MEMBER_LINK_MONTH: "https://pay.test/m",
  MEMBERS: { get: async k => { const v = kv.get(k); return v ? JSON.parse(v) : null; }, put: async (k, v) => kv.set(k, v) } };
let answer, asked = [];
globalThis.fetch = async (u, o) => { asked.push({ u: String(u), o }); if (answer instanceof Error) throw answer; return Response.json(answer); };
const go = (path, mail, o = {}) => { const r = new Request("https://peer-craft.com" + path, { method: "POST", body: "{}", headers: { "cf-connecting-ip": "1.2.3.4", authorization: "x", "x-pc-client": "9.9.9.9" }, ...o }); return sellProxy(r, env, new URL(r.url), mail); };
check(!sellOpen({}) && !sellOpen({ SELL_OPEN: "0" }) && sellOpen(env) && sellOpen({ TEST_SITE: "1" }), "closed unless the owner opens it");
const sent = [], mail = async (e, to, subj, html) => (sent.push({ to, subj, html }), true);
answer = { ok: true, mail: { to: "s@example.com", code: "123456", lang: "tr" } };
let r = await go("/sell/api/code", mail), t = await r.text();
check(r.ok && !t.includes("123456") && !t.includes("mail"), "the visitor never gets the code");
check(sent[0].to === "s@example.com" && sent[0].html.includes("123456") && !sent[0].subj.includes("123456") && sent[0].subj.includes("giriş"), "the code is e-mailed, not in the subject");
const h = asked[0].o.headers;
check(h.get("x-pc-client") === "1.2.3.4" && !h.get("authorization"), "the visitor's address is passed on and can't be faked");
r = await go("/sell/api/code", async () => false); t = await r.text();
check(r.status === 502 && !t.includes("123456"), "mail failed: says so, no code");
answer = { ok: true, mail: { to: "s@example.com", code: "<b>", lang: "en" } };
check((await go("/sell/api/code", mail)).status === 502 && sent.length === 1, "a strange code is not mailed");
answer = { ok: true, mail: { to: "s@example.com", code: "654321", lang: "en" } };
for (const p of ["/sell/api/cod%65", "/sell/api/code?x=1"]) check(!(await (await go(p, mail)).text()).includes("654321"), "no way around: " + p);
for (const p of ["/sell/api/accounts", "/sell/api/account%73", "/sell/api/pause", "/sell/api/paus%65", "/sell/api/shops", "/sell/api/shop%73", "/sell/api/shops/", "/sell//api/shops", "/sell//api/code"]) check((await go(p, mail)).status === 404, "inside address refused: " + p);
answer = { ok: true, mail: [{ to: "old@example.com", code: "111222", lang: "tr", kind: "old" }, { to: "new@example.com", code: "333444", lang: "tr", kind: "new" }] };
for (const p of ["/sell/api/email", "/sell/api/emai%6c", "/sell/api/email/", "/sell/api/email?x=1"]) { sent.length = 0; t = await (await go(p, mail)).text(); check(!/111222|333444|mail/.test(t) && sent.length === 2, "e-mail change, codes only by e-mail: " + p); }
check(sent[0].to === "old@example.com" && sent[0].html.includes("111222") && sent[0].html.includes("eski adres") && sent[1].to === "new@example.com" && sent[1].html.includes("333444") && sent[1].html.includes("yeni adres"), "each address gets its own code");
check((await go("/sell/api/email", async (e, to) => to !== "new@example.com")).status === 502, "one of the two mails failed: says so");
const own = async ok => ownerBrowser(env, new Request("https://x/"), async () => ok ? null : new Response("", { status: 401 }));
check((await own(false)).status === 401, "sign-up list: owner only");
answer = { max: 40, accounts: [{ email: "a@b.co", created: 1, seen: 2, shop: id("a") }, { email: "c@d.co", created: 5, seen: 5, shop: "" }] };
{ const l = await (await own(true)).json(); check(l.count === 2 && l.max === 40 && l.accounts[0].email === "c@d.co" && !l.accounts[0].shop && l.accounts[1].name === "A" && l.accounts[1].price === 14.99 && l.accounts[1].status === "trial", "sign-up list: with and without a shop"); }
kv.set("founders", JSON.stringify({ list: [{ id: 1, status: "accepted", email: "c@d.co" }] }));
const press = async b => ownerBrowser(env, new Request("https://peer-craft.com/api/owner/browser", { method: "POST", body: JSON.stringify(b) }), async () => null);
answer = { max: 40, accounts: [{ id: "k1", email: "a@b.co", created: 1, seen: 2, shop: id("a") }, { id: "k2", email: "c@d.co", created: 5, seen: 5, shop: "" }] };
{ let l = await (await press({ account: "k1", pause: true })).json(); check(l.accounts[1].paused && !l.accounts[0].paused && JSON.parse(kv.get("away"))[id("a")].why === "paused", "pause: account and its shop, nobody else");
  check(l.accounts[0].founder && !l.accounts[1].founder, "founder mark");
  l = await (await press({ account: "k1", pause: false })).json(); check(!l.accounts[1].paused && !JSON.parse(kv.get("away"))[id("a")], "pause ended");
  check((await press({ account: "zz", pause: true })).status === 404, "unknown account"); }
answer = new Error("down"); check((await go("/sell/api/me", mail)).status === 502, "service down");
await syncWebShops(env); check(JSON.parse(kv.get("members")).stores[id("b")].web, "service down: records stay");
answer = { shops: [id("a"), id("c")] }; await syncWebShops(env);
const m = JSON.parse(kv.get("members")).stores;
check(m[id("a")].web && !m[id("b")].web && m[id("c")].web, "browser shops noted, a moved shop is an app shop again");
const info = async i => (await memberInfo(env, i, async () => true)).json();
let i = await info(id("a")); check(i.tier.price === 14.99 && i.tier.link.startsWith("https://pay.test/w500?client_reference_id=") && !i.links.month, "browser shop, 101-500 listings: $14.99, own link");
i = await info(id("b")); check(i.tier.price === 5 && i.links.month, "app shop: $5");
i = await info(id("c")); check(i.status === "free" && i.tier.price === 9.99 && !i.links.month, "founder in the browser stays free; no app link");
console.log(fails ? fails + " FAILED" : "all ok"); process.exit(fails ? 1 : 0);
