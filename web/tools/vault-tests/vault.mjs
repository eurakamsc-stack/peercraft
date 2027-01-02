// node web/tools/vault-tests/vault.mjs : checks the locked shop copies (src/vault.js) with a fake D1.
import { fakeD1 } from "../guard-tests/d1.mjs";
import { MAX_IDS, MAX_SIZE, PENDING, PENDING_EMPTY, SHOP_MAX, TOTAL, PART, vaultBegin, vaultCleanup, vaultDone, vaultGet, vaultPart, vaultRemove, vaultTake } from "../../src/vault.js";
const env = { VISITS: fakeD1() };
let fails = 0; const check = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const hex = c => c.repeat(64);
const ID = hex("a"), TOK = hex("b"), STORE = "uhCEk" + "x".repeat(48), SECRET = "s".repeat(64);
const owns = async (st, sec) => st === STORE && sec === SECRET;
const post = (path, b) => new Request("https://peer-craft.com/api/vault/" + path, { method: "POST", body: JSON.stringify(b) });
const begin = async b => vaultBegin(env, post("begin", b), owns);
const put = (gen, n, data, tok = TOK, id = ID) => vaultPart(env, new Request(`https://x/api/vault/part?id=${id}&gen=${gen}&n=${n}`, { method: "PUT", body: data, headers: { "x-vault-token": tok } }), new URL(`https://x/api/vault/part?id=${id}&gen=${gen}&n=${n}`));
const copy = "QUJD".repeat(Math.ceil((PART + 100) / 4)).slice(0, PART + 100); // two parts
const parts = [copy.slice(0, PART), copy.slice(PART)];
const ok = { id: ID, token: TOK, store: STORE, secret: SECRET, size: copy.length, parts: 2 };

check((await begin({ ...ok, secret: "wrong".repeat(10) })).status === 403, "someone else's shop refused");
check((await begin({ ...ok, parts: 3 })).status === 400, "wrong number of parts refused");
check((await begin({ ...ok, size: 50_000_000, parts: Math.ceil(50_000_000 / PART) })).status === 413, "too big refused");
let r = await begin(ok);
check(r.status === 200, "begin accepted");
const { gen } = await r.json();
check((await vaultGet(env, ID)).status === 404, "nothing to read before the copy is finished");
check((await put(gen, 0, parts[0], hex("c"))).status === 403, "piece with a wrong write code refused");
check((await put(gen, 0, parts[0].slice(1))).status === 400, "piece of the wrong length refused");
check((await put(gen, 0, parts[0])).status === 200, "piece 1 in");
check((await vaultDone(env, post("done", { id: ID, token: TOK, gen }))).status === 409, "done refused while a piece is missing");
check((await put(gen, 1, parts[1])).status === 200, "piece 2 in");
check((await vaultDone(env, post("done", { id: ID, token: TOK, gen }))).status === 200, "done");
const meta = await (await vaultGet(env, ID)).json();
check(meta.parts === 2 && meta.size === copy.length, "meta readable");
const back = (await (await vaultGet(env, ID + "/0")).text()) + (await (await vaultGet(env, ID + "/1")).text());
check(back === copy, "copy reads back the same");
check((await begin({ ...ok, token: hex("c") })).status === 403, "another write code can't replace the copy");
check((await begin(ok)).status === 429, "new copy too soon refused");
// A second copy, cut halfway: the first one still reads back.
env.VISITS._db.prepare("UPDATE vault SET pat = 0").run();
r = await begin(ok); const gen2 = (await r.json()).gen;
await put(gen2, 0, parts[0]);
check((await (await vaultGet(env, ID + "/1")).text()) === parts[1], "unfinished new copy leaves the old one readable");
env.VISITS._db.prepare("UPDATE vault SET pat = 1").run();
await vaultCleanup(env);
check(env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM vault_parts").get().n === 2, "cleanup drops the unfinished pieces only");
check((await vaultRemove(env, post("remove", { id: ID, token: hex("c") }))).status === 403, "remove needs the write code");
check((await vaultRemove(env, post("remove", { id: ID, token: TOK }))).status === 200, "remove");
check((await vaultGet(env, ID)).status === 404 && env.VISITS._db.prepare("SELECT COUNT(*) AS n FROM vault_parts").get().n === 0, "all gone after remove");
// Which computer has the shop.
{
  const D1 = hex("1"), D2 = hex("2"), D3 = hex("3"), take = (dev, on = true, token = TOK) => vaultTake(env, post("take", { id: ID, token, dev }), on);
  const has = async () => (await (await vaultGet(env, ID)).json()).taken?.dev;
  const b = { ...ok, size: 4, parts: 1 }, g = (await (await begin(b)).json()).gen; await put(g, 0, "QUJD"); await vaultDone(env, post("done", { id: ID, token: TOK, gen: g }));
  check((await has()) === undefined, "nobody took the shop yet");
  check((await take(D1, true, hex("c"))).status === 403, "take needs the write code");
  await take(D1); check((await has()) === D1, "taken by the new computer");
  env.VISITS._db.prepare("UPDATE vault SET pat = 0").run();
  check((await begin(b)).status === 423 && (await begin({ ...b, dev: D2 })).status === 423, "the old computer's copies are refused");
  check((await begin({ ...b, dev: D1 })).status === 200, "the new computer's copies are taken");
  await take(D2); await take(D1, false); check((await has()) === D2, "only the one that has it can give it back");
  await take(D2, false); check((await has()) === D1, "given back to the one before");
  await take(D3); await vaultRemove(env, post("remove", { id: ID, token: TOK })); check((await has()) === D3, "the mark outlives the copy");
}
// Room is counted per shop.
{
  const db = env.VISITS._db, any = async () => true, h = n => n.toString(16).padStart(64, "0");
  const big = (i, store, size = MAX_SIZE) => vaultBegin(env, post("begin", { id: h(i), token: h(1000 + i), store, secret: SECRET, size, parts: Math.ceil(size / PART) }), any);
  const S = n => "uhCEk" + String(n).padStart(48, "0");
  let st = []; for (let i = 1; i <= 6; i++) st.push((await big(i, S(1))).status);
  check(st.filter(x => x === 200).length === 2 && st.slice(2).every(x => x === 413), "one shop: announced room stops at " + SHOP_MAX / 1e6 + " MB (" + st.join(",") + ")");
  check((await big(50, S(2), 1000)).status === 200, "another shop's copy is still taken");
  st = []; for (let i = 60; i < 66; i++) st.push((await big(i, S(3), 1000)).status);
  check(st.filter(x => x === 200).length === MAX_IDS && st.at(-1) === 409, "one shop: at most " + MAX_IDS + " keys' copies (" + st.join(",") + ")");
  check(SHOP_MAX * 4 <= TOTAL && TOTAL < 500_000_000, "all copies together stay under one free D1 database (500 MB), with room for a few full-size shops");
  // Announced and nothing sent: the room is free again after a short while.
  db.prepare("UPDATE vault SET pat = ?").run(Date.now() - PENDING_EMPTY - 1000);
  check((await big(70, S(4), 1000)).status === 200 && db.prepare("SELECT COUNT(*) AS n FROM vault WHERE store = ?").get(S(1)).n === 0, "announced copies with no piece sent give their room back");
  // Pieces coming in: kept until the longer limit.
  db.prepare("DELETE FROM vault").run(); db.prepare("DELETE FROM vault_parts").run();
  r = await big(80, S(5), PART + 100); const g80 = (await r.json()).gen;
  await put(g80, 0, parts[0], h(1080), h(80));
  db.prepare("UPDATE vault SET pat = ?").run(Date.now() - PENDING_EMPTY - 1000);
  await big(81, S(6), 1000);
  check((await put(g80, 1, parts[1], h(1080), h(80))).status === 200, "a copy whose pieces are coming in is not cut off");
  db.prepare("UPDATE vault SET pat = ? WHERE id = ?").run(Date.now() - PENDING - 1000, h(80));
  await big(82, S(7), 1000);
  check(db.prepare("SELECT COUNT(*) AS n FROM vault_parts WHERE id = ?").get(h(80)).n === 0, "but not for ever: after the longer limit its pieces go");
  // The shared total: many shops can't pass it, and a bigger database can be set.
  db.prepare("DELETE FROM vault").run();
  st = []; for (let i = 0; i < 12; i++) st.push((await big(100 + i, S(100 + i))).status);
  check(st.filter(x => x === 200).length === Math.floor(TOTAL / MAX_SIZE) && st.at(-1) === 507, "all shops together: full at the total (" + st.filter(x => x === 200).length + " full-size copies)");
  env.VAULT_TOTAL_MB = "2000";
  check((await big(200, S(200))).status === 200, "a bigger database: the total can be raised with VAULT_TOTAL_MB");
}
process.exit(fails ? 1 : 0);
