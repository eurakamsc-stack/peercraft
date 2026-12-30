// Local check of seller-host against a running conductor (see README.md, "Try it locally").
//   node test.mjs [sellers]   default 2
import { encode, decode } from "@msgpack/msgpack";
const BASE = process.env.BASE || "http://127.0.0.1:8095";
const N = Number(process.argv[2] || 2);
const H = { origin: BASE, "content-type": "application/json" };
async function j(path, body, cookie) {
  const r = await fetch(BASE + path, { method: body === undefined ? "GET" : "POST", headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { r, d: await r.json().catch(() => null) };
}
async function zome(cookie, fn, payload = null) {
  const r = await fetch(BASE + "/sell/api/zome", { method: "POST", headers: { origin: BASE, cookie, "content-type": "application/msgpack" }, body: encode({ fn, payload }) });
  const d = decode(new Uint8Array(await r.arrayBuffer()));
  if (d.err) throw new Error(fn + ": " + d.err);
  return d.ok;
}
let fails = 0; const ok = (c, m) => { console.log((c ? "ok  " : "FAIL") + " " + m); if (!c) fails++; };
const cookies = [];
for (let i = 0; i < N; i++) {
  const email = `seller${i}-${Date.now()}@example.com`;
  const c = await j("/sell/api/code", { email });
  ok(c.r.ok && c.d.code, `code for ${email}`);
  const noAgree = await j("/sell/api/login", { email, code: c.d.code });
  ok(noAgree.d?.error === "agree", "first sign-in needs the agreement");
  const bad = await j("/sell/api/login", { email, code: "000000x", agree: true });
  ok(bad.d?.error === "code", "wrong code refused");
  const t0 = Date.now();
  const l = await j("/sell/api/login", { email, code: c.d.code, agree: true });
  ok(l.r.ok, `signed in, agent made in ${Date.now() - t0} ms`);
  const cookie = (l.r.headers.get("set-cookie") || "").split(";")[0];
  cookies.push(cookie);
  const me = await j("/sell/api/me", undefined, cookie);
  ok(me.d?.agent?.startsWith("uhCAk"), "me: " + me.d?.agent);
  const store = await zome(cookie, "create_store", { name: `Test shop ${i}`, description: "A browser shop", wallet_address: "", logo: "", currency: "USD" });
  ok(store?.signed_action, "create_store");
  const sh = store.signed_action.hashed.hash;
  const p = await zome(cookie, "create_product", { store_hash: sh, title: "Wool scarf", description: "Hand knitted wool scarf", price_hot: "", category: "accessories", cover_image: "", kind: "physical", shipping_hot: "", stock: 3, ships_to: [], processing_days: 3, price_fiat: "25", shipping_fiat: "5", images: [], options: [], section: "", featured: false }).catch(e => ({ e: e.message }));
  ok(p?.signed_action, "create_product " + (p?.e ? p.e.slice(0, 200) : ""));
  const mine = await zome(cookie, "get_all_stores");
  ok(Array.isArray(mine), "get_all_stores answers");
}
const none = await fetch(BASE + "/sell/api/zome", { method: "POST", headers: { origin: BASE }, body: encode({ fn: "get_all_stores" }) });
ok(none.status === 401, "no cookie = refused");
const foreign = await fetch(BASE + "/sell/api/zome", { method: "POST", headers: { origin: "https://evil.example", cookie: cookies[0] }, body: encode({ fn: "get_all_stores" }) });
ok(foreign.status === 403, "other website = refused");
const deny = await fetch(BASE + "/sell/api/zome", { method: "POST", headers: { origin: BASE, cookie: cookies[0] }, body: encode({ fn: "hide_store", payload: null }) });
ok(deny.status === 400, "node-only function refused");
const kv = await fetch(BASE + "/sell/api/kv", { method: "PUT", headers: { ...H, cookie: cookies[0] }, body: JSON.stringify({ "peercraft.lang": "tr", other: "x" }) });
const back = await j("/sell/api/kv", undefined, cookies[0]);
ok(kv.ok && back.d["peercraft.lang"] === "tr" && !back.d.other, "settings kept, only peercraft keys");
// Shops made in other rooms (other conductors) reach this seller over the network.
let seen = 0;
for (let i = 0; i < 30 && seen < N; i++) { seen = (await zome(cookies[cookies.length - 1], "get_all_stores")).length; if (seen < N) await new Promise(r => setTimeout(r, 2000)); }
ok(seen >= N, `the last seller sees ${seen} shops (made ${N})`);
const h = await j("/sell/api/health");
console.log("health", h.d);
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
