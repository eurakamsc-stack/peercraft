// node web/tools/vault-tests/vault.mjs : checks the locked shop copies (src/vault.js) with a fake D1.
import { fakeD1 } from "../guard-tests/d1.mjs";
import { PART, vaultBegin, vaultCleanup, vaultDone, vaultGet, vaultPart, vaultRemove } from "../../src/vault.js";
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
process.exit(fails ? 1 : 0);
