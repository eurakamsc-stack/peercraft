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
  if (i === 0) {
    // Light listings: small marked photos for lists; a light copy can't be saved over the real one.
    const { default: sharp } = await import("sharp");
    const big = async seed => "data:image/jpeg;base64," + (await sharp(Buffer.from(Array.from({ length: 600 * 400 * 3 }, (_, k) => (k * seed * 2654435761) >>> 24)),
      { raw: { width: 600, height: 400, channels: 3 } }).jpeg({ quality: 95 }).toBuffer()).toString("base64");
    const cover = await big(3), img = await big(7);
    const q = await zome(cookie, "create_product", { store_hash: sh, title: "Big photos", description: "Photos", price_hot: "", category: "accessories", cover_image: cover, kind: "physical", shipping_hot: "", stock: 1, ships_to: [], processing_days: 3, price_fiat: "9", shipping_fiat: "0", images: [img, img], options: [], section: "", featured: false });
    const h = q.signed_action.hashed.hash;
    const fullR = await zome(cookie, "get_latest_product", h), lightR = await zome(cookie, "get_latest_product_light", h);
    const fv = decode(fullR.entry.Present.entry), lv = decode(lightR.entry.Present.entry);
    ok(fv.cover_image === cover && lv.cover_image.length < cover.length / 3 && /;pc=uhCkk[^.]+\.0;base64,/.test(lv.cover_image) && /\.2;base64,/.test(lv.images[1]),
      `light listing: ${encode(fullR).length} bytes -> ${encode(lightR).length}`);
    const save = await zome(cookie, "update_product", { original_product_hash: h, previous_product_hash: h, updated_product: { ...lv, store_hash: sh } }).catch(e => ({ e: e.message }));
    ok(save?.e, "a light copy is refused by the network: " + String(save?.e).slice(0, 80));
    const both = await zome(cookie, "get_latest_products_light", [h, h]);
    ok(both.length === 2 && decode(both[1].entry.Present.entry).title === "Big photos", "one request for many light listings");
    await zome(cookie, "update_product", { original_product_hash: h, previous_product_hash: h, updated_product: { ...fv, title: "Big photos 2" } });
    const after = await zome(cookie, "get_latest_products_light", [h]);
    ok(decode(after[0].entry.Present.entry).title === "Big photos 2", "a change shows at once in the light list");
  }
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
// Change of e-mail: both codes needed, the old address stops working, the shop stays.
{
  const was = (await j("/sell/api/me", undefined, cookies[0])).d, next = `moved-${Date.now()}@example.com`;
  const sign = async (email, agree) => { const c = await j("/sell/api/code", { email }); const l = await j("/sell/api/login", { email, code: c.d.code, agree }); return { d: l.d, cookie: (l.r.headers.get("set-cookie") || "").split(";")[0] }; };
  const second = await sign(was.email);
  ok((await j("/sell/api/email", { email: next })).r.status === 401, "e-mail change needs a sign-in");
  ok((await j("/sell/api/email", { email: was.email }, cookies[0])).d.error === "email", "same address refused");
  let m = await j("/sell/api/email", { email: next }, cookies[0]);
  ok((await j("/sell/api/emailok", { old: m.d.new, new: m.d.new }, cookies[0])).d.error === "code", "the new address's code alone is not enough");
  ok((await j("/sell/api/emailok", { old: m.d.old, new: "" }, cookies[0])).d.error === "code", "the old address's code alone is not enough");
  ok((await j("/sell/api/emailok", { old: m.d.old, new: m.d.new }, cookies[0])).r.ok, "both codes: changed");
  const me = await j("/sell/api/me", undefined, cookies[0]);
  ok(me.d.email === next && me.d.agent === was.agent, "same shop, new address, still signed in here");
  ok((await j("/sell/api/me", undefined, second.cookie)).r.status === 401, "other browsers are signed out");
  ok((await sign(was.email)).d?.error === "agree", "the old address no longer opens the shop");
  const again = await sign(next);
  ok((await j("/sell/api/me", undefined, again.cookie)).d.agent === was.agent, "the new address opens it");
  if (N > 1) {
    const two = (await j("/sell/api/me", undefined, cookies[1])).d.email;
    m = await j("/sell/api/email", { email: two }, cookies[0]);
    ok(m.r.ok && (await j("/sell/api/emailok", { old: m.d.old, new: m.d.new }, cookies[0])).d.error === "used", "an address with its own shop is refused");
  }
}
// Shops made in other rooms (other conductors) reach this seller over the network.
let seen = 0;
for (let i = 0; i < 30 && seen < N; i++) { seen = (await zome(cookies[cookies.length - 1], "get_all_stores")).length; if (seen < N) await new Promise(r => setTimeout(r, 2000)); }
ok(seen >= N, `the last seller sees ${seen} shops (made ${N})`);
const h = await j("/sell/api/health");
console.log("health", h.d);
console.log(fails ? `${fails} FAILED` : "all passed");
process.exit(fails ? 1 : 0);
