// The long listing list (web/src/nodelist.js): node web/tools/list-tests/nodelist.mjs
import assert from "node:assert/strict";
import { nodeList } from "../../src/nodelist.js";
const kv = {}, env = { MEMBERS: { get: async k => (kv[k] ? JSON.parse(kv[k]) : null), put: async (k, v) => { kv[k] = v; } } };
const shop = id => ({ id, name: "Shop " + id, sale_percent: 10, sale_until: id === "a" ? 1 : 0 });
let items = Array.from({ length: 450 }, (_, i) => ({ id: "p" + i, title: "t" + i, mark: "1", store: i % 2 ? "a" : "b" })), stores = { a: "1", b: "1" }, asked = [], dead = false;
const ask = async (fn, x) => {
  asked.push(fn);
  if (fn === "web_list_state") return { products: items.map(p => [p.id, p.mark]), stores: Object.entries(stores) };
  if (dead) return null;
  if (fn === "web_products") return items.filter(p => x.includes(p.id)).map(p => ({ id: p.id, title: p.title, store: shop(p.store) }));
  if (fn === "web_get_store") return { ...shop(x), name: "New " + x };
};
let l = await nodeList(env, "net", ask);
assert.equal(l.length, 450); assert.deepEqual(l.map(p => p.id), items.map(p => p.id)); assert.equal(l[0].store.name, "Shop b");
assert.equal(l[1].store.sale_percent, 0, "a sale that is over is not shown"); assert.equal(l[0].store.sale_percent, 10);
asked = []; await nodeList(env, "net", ask); assert.deepEqual(asked, ["web_list_state"], "nothing changed: one question");
items[3] = { ...items[3], title: "changed", mark: "2" }; items.splice(5, 1); stores.b = "2"; asked = [];
l = await nodeList(env, "net", ask); assert.deepEqual(asked.sort(), ["web_get_store", "web_list_state", "web_products"]);
assert.equal(l[3].title, "changed"); assert.equal(l.length, 449); assert.equal(l[0].store.name, "New b");
dead = true; items[4] = { ...items[4], mark: "3" }; l = await nodeList(env, "net", ask); assert.equal(l.length, 449, "no answer: the older copy stays"); dead = false;
delete stores.b; l = await nodeList(env, "net", ask); assert.ok(l.every(p => p.store.id === "a"), "a hidden shop's listings are gone"); stores.b = "2";
assert.equal(await nodeList(env, "net", async () => null), null, "an older node: the old way");
asked = []; assert.equal(await nodeList(env, "net", ask), null); assert.equal(asked.length, 0);
console.log("node list ok");
