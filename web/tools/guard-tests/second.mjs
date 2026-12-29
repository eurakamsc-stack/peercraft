// Second look at "child" / "sexual" photo findings (Dec 29): ordinary photos (a dressed child with a
// necklace, a model's neckline) go up; real findings, unclear answers and AI failures still wait.
// Harmless stand-ins only: photo names like "KIDOK" tell the mock AI what to answer.
import { fakeD1 } from "./d1.mjs";
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const G = await import("../../src/guard.js");
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const F = { nude: false, underwear: false, pose: false, young: false, text: false };
const ans = { KIDOK: { ...F, young: true }, NECKOK: F, KIDBAD: { ...F, young: true, nude: true }, KIDSWIM: { ...F, young: true, underwear: true },
  ADULTNUDE: { ...F, nude: true }, KIDTEXT: { ...F, young: true, text: true } };
const first = { KIDOK: "child", NECKOK: "sexual", KIDBAD: "child", KIDSWIM: "child", ADULTNUDE: "sexual", KIDTEXT: "child", KIDNOANS: "child", KIDTWO: "child", KIDLATE: "sexual" };
let mails = [], confirmCalls = 0;
const env = { GUARD_MODE: "1", GUARD_AI: "1", OWNER_KEY: "k", GUARD_AI_PER_RUN: "50", VISITS: fakeD1(), RESEND_API_KEY: "x", OWNER_EMAIL: "o@x",
  MEMBERS: { _m: new Map(), get: async function (k, o) { const v = this._m.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; }, put: async function (k, v) { this._m.set(k, v); } },
  AI: { run: async (m, inp) => {
    const t = JSON.stringify(inp), tag = (t.match(/base64,([A-Z]+)/) || [])[1];
    if (t.includes('\\"nude\\"')) { confirmCalls++;
      if (tag === "KIDNOANS") throw new Error("no answer");
      if (tag === "KIDTWO") return { response: JSON.stringify(F) + " " + JSON.stringify({ ...F, nude: true }) };
      return { response: JSON.stringify(ans[tag] || { ...F, nude: true }) }; }
    return { response: tag && first[tag] ? `{"bad":["${first[tag]}"]}` : '{"bad":[]}' }; } } };
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => { if (String(u).includes("resend")) { mails.push(JSON.parse(o.body)); return new Response("{}"); } return realFetch(u, o); };

// unit: what the second look keeps
const K = G.confirmKeeps;
ok(K(null, ["child"]).join() === "child", "no answer: the first finding stands");
ok(K({ ...F, young: true }, ["child"]).length === 0, "dressed child: dropped");
ok(K(F, ["sexual"]).length === 0, "neckline, no nudity: dropped");
ok(K({ ...F, young: true, nude: true }, ["sexual"]).includes("child"), "young + nude is child even if the first look said only sexual");
ok(K({ ...F, nude: true }, ["child"]).includes("child"), "nude, age unclear, first said child: stays child");
ok(K({ ...F, young: true, underwear: true }, ["child"]).includes("child"), "young person in underwear/swimwear: still waits");
ok(K({ ...F, pose: true }, ["sexual"]).includes("sexual"), "sexual pose: stays");
ok(K({ ...F, text: true }, ["sexual"]).includes("sexual"), "sexual text: stays");

// whole scan
const shop = id => ({ id, name: "Shop " + id, currency: "USD" });
const items = Object.keys(first).map((tag, i) => ({ id: "it" + tag, title: "Name necklace " + i, description: "Handmade beaded necklace", price_fiat: "20", photos: 1, store: shop("s" + tag), updated_at: 1 }));
items.push({ id: "itKIDTEXT2", title: "Kids necklace", description: "Handmade", photos: 1, store: shop("sKIDTEXT2"), updated_at: 1 });
env.MEMBERS._m.set("pub:list", JSON.stringify({ dna: "d", at: Date.now(), body: JSON.stringify(items) }));
const node = async (fn, x) => fn === "web_product_photo" ? "data:image/jpeg;base64," + x.id.replace(/^it/, "").replace(/\d+$/, "") : fn === "web_store_banner" ? "" : null;
for (let i = 0; i < 3; i++) await G.guardScan(env, node);
const g = await G.loadGuard(env, true);
const st = tag => g.items["it" + tag];
ok(st("KIDOK").s === "ok" && !st("KIDOK").child, "child wearing a necklace goes up (" + st("KIDOK").s + ")");
ok(st("NECKOK").s === "ok", "necklace on a neckline goes up (" + st("NECKOK").s + ")");
ok(g.shops.sKIDOK.s === "ok" && !g.shops.sKIDOK.child, "its shop is not hidden");
ok(st("KIDBAD").s === "wait" && st("KIDBAD").child, "real finding still waits as child");
ok(g.shops.sKIDBAD.s === "wait" && g.shops.sKIDBAD.child, "and still hides its shop");
ok(st("ADULTNUDE").s === "wait" && st("ADULTNUDE").why.includes("sexual"), "nudity still waits");
ok(st("KIDSWIM").s === "wait", "young person in swimwear/underwear still waits for a person");
ok(st("KIDTEXT").s === "wait", "sexual text still waits");
ok(st("KIDNOANS").s === "wait" && st("KIDNOANS").child, "second look not answering: still waits");
ok(st("KIDTWO").s === "wait", "two different answers: still waits");
const urgent = mails.filter(m => /ACİL/.test(m.subject));
ok(urgent.length === 1 && !JSON.stringify(mails).includes("Name necklace"), "one urgent mail (the real ones), no listing words in mails");
ok(confirmCalls >= 9, "every child/sexual photo finding got a second look (" + confirmCalls + ")");
