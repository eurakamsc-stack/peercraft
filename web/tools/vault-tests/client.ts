// cd ui && npx vite-node ../web/tools/vault-tests/client.ts : the app side (ui/src/lib/vault.ts) against web/src/vault.js, fake D1, fake shop.
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, String(v)), removeItem: (k: string) => store.delete(k), key: (i: number) => [...store.keys()][i], get length() { return store.size; } };
const { fakeD1 } = await import("../guard-tests/d1.mjs");
const V = await import("../../src/vault.js");
const env = { VISITS: fakeD1() };
const SECRET = () => store.get("peercraft.moveSecret");
const me = new Uint8Array(39).fill(7);
const storeHash = new Uint8Array([132, 41, 36, ...new Array(36).fill(5)]);
const { encodeHashToBase64 } = await import("@holochain/client");
const SID = encodeHashToBase64(storeHash);
const owns = async (st: string, sec: string) => st === SID && sec === SECRET();
(globalThis as any).fetch = async (u: string, o: any = {}) => {
  const url = new URL(u), m = o.method || "GET", rest = url.pathname.slice(11);
  if (url.pathname === "/api/shop/key") return new Response(JSON.stringify({ ok: true }));
  const req = new Request(url, { method: m, body: o.body, headers: o.headers });
  if (rest === "begin") return V.vaultBegin(env, req, owns);
  if (rest === "part") return V.vaultPart(env, req, url);
  if (rest === "done") return V.vaultDone(env, req);
  if (rest === "remove") return V.vaultRemove(env, req);
  if (rest === "take" || rest === "untake") return V.vaultTake(env, req, rest === "take");
  return V.vaultGet(env, rest);
};
const prod = { store_hash: storeHash, title: "Necklace", description: "d", price_hot: "", category: "jewelry", cover_image: "data:image/jpeg;base64," + "A".repeat(5000), images: ["data:image/jpeg;base64,BBBB"], more_photos: [], videos: [], kind: "physical", price_fiat: "70" };
const api: any = {
  me: () => me, allStores: async () => [{ hash: storeHash, author: me, time: 1, value: { name: "Quartzel", sets: [] } }],
  getStore: async () => ({ hash: storeHash, author: me, time: 1, value: { name: "Quartzel", sets: [] } }),
  productsForStore: async () => [{ hash: new Uint8Array(39).fill(9), key: "uhCkk" + "p".repeat(48), value: prod }],
  mySales: async () => [], myMessages: async () => [], fileList: async () => [], media: async () => null, addNote: async () => {}, notesAbout: async () => [],
};
const vault = await import("../../../ui/src/lib/vault.ts");
let fails = 0; const check = (c: any, m: string) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const key = await vault.newKey();
check(/^([0-9A-Z]{4}-){7}[0-9A-Z]{4}$/.test(key), "key looks right: " + key);
check(await vault.readKey(key.toLowerCase().replace(/-/g, " ")) === key, "typed with spaces and small letters still reads");
const typo = key.slice(0, 5) + (key[5] === "2" ? "3" : "2") + key.slice(6);
check(await vault.readKey(typo) === null, "one wrong character is caught");
store.set("peercraft.moveSecretFor2", SID);
check(await vault.startVault(api, key) === "ok", "first copy sent");
check(await vault.saveVault(api) === "same", "nothing changed: nothing sent");
const rows = env.VISITS._db.prepare("SELECT data FROM vault_parts").all();
const all = rows.map((r: any) => r.data).join("");
check(!all.includes("Quartzel") && !atob(all).includes("Quartzel"), "the site can't read the shop name in the copy");
const b = await vault.fetchVault(key);
check(typeof b === "object" && b.store.name === "Quartzel" && b.products[0].title === "Necklace" && b.move_secret === SECRET(), "copy opens with the key, move secret inside");
// The same shop on another computer (ui/src/lib/samekey.ts), with a pretend desktop app.
const same = await import("../../../ui/src/lib/samekey.ts"), names = vault.parts;
let result: any = null, ordered: any;
(globalThis as any).__PEERCRAFT_KEYS__ = { pack: async () => ({ v: 1, pw: "p" }), order: async (k: any) => { ordered = k; return "ok"; }, result: async (f: boolean) => { const r = result; if (f) result = null; return r; } };
env.VISITS._db.prepare("UPDATE vault SET pat = 0").run();
check(await vault.saveVault(api) === "ok", "new copy, now with the shop's key");
const c = await vault.fetchVault(key) as any;
check(c.keys?.v === 1 && same.canComeBack(c), "the key is in the copy");
check(await same.movedAway(names) === 0, "the old computer goes on");
const oldPc = new Map(store); store.clear();
check(await same.comeBack(key, await names(key), c) === "ok" && ordered.v === 1, "new computer: the app gets the key");
result = { ok: true };
check((await vault.finishComeBack(api))?.shop === "Quartzel" && store.get("peercraft.vaultKey") === key && store.get("peercraft.moveSecret") === c.move_secret && result === null, "new computer: settings and secret follow");
check(await same.movedAway(names) === 0, "the new computer goes on");
const newPc = new Map(store); const use = (m: Map<string, string>) => { store.clear(); for (const [k, v] of m) store.set(k, v); };
use(oldPc); check(await same.movedAway(names) > 0, "the old computer stops");
await same.comeBack(key, await names(key), c); result = { ok: false };
check(await vault.finishComeBack(api) === null && same.comeBackFailed() && await same.movedAway(names) > 0, "did not work out: the other computer keeps the shop");
use(newPc); check(await same.movedAway(names) === 0, "and goes on");
const other = await vault.newKey();
check(await vault.fetchVault(other) === "none", "another key finds nothing");
check(await vault.stopVault() === true && await vault.fetchVault(key) === "none", "turn off deletes the copy");
process.exit(fails ? 1 : 0);
