// Searched words in a seller's statistics (web/src/shopstats.js). Run: node web/tools/list-tests/words.mjs
import { DatabaseSync } from "node:sqlite";
import { cleanWords, noteShopView, shopStats } from "../../src/shopstats.js";
let bad = 0; const t = (ok, name) => { console.log(ok ? "ok  " : "FAIL", name); if (!ok) bad++; };
const S = "s".repeat(40), P = "p".repeat(40), db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE shopviews (day TEXT, store TEXT, product TEXT, kind TEXT, source TEXT, n INTEGER, PRIMARY KEY (day, store, product, kind, source))");
const st = sql => { const q = args => { const a = Object.fromEntries(args.map((v, i) => [`?${i + 1}`, v])); return { run: async () => db.prepare(sql).run(a), all: async () => ({ results: db.prepare(sql).all(a) }) }; }; return { bind: (...a) => q(a) }; };
let left = 99;
const env = { VISITS: { prepare: st, batch: l => Promise.all(l.map(x => x.all())) }, MEMBERS: { get: async () => ({ body: JSON.stringify([{ id: P, store: { id: S } }]) }) }, ANON_POST: { limit: async () => ({ success: left-- > 0 }) } };
const view = q => noteShopView(env, new Request("https://x/api/shopview", { method: "POST", headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36" }, body: JSON.stringify({ kind: "view", product: P, q }) }));
for (const q of ["Silver  Ring", "silver ring", "gümüş yüzük", "me@mail.com", "+1 514 555 0199", "https://a.b", "x", "y".repeat(50), undefined]) await view(q);
left = 0; await view("too many");
const r = await (await shopStats(env, new Request("https://x", { method: "POST", body: JSON.stringify({ store: S, secret: "", days: 30 }) }), async () => true)).json();
t(JSON.stringify(r.words) === JSON.stringify([{ k: "silver ring", n: 2 }, { k: "gümüş yüzük", n: 1 }]), "words counted, personal-looking text and a flood left out: " + JSON.stringify(r.words));
t(r.days.reduce((a, d) => a + d.views, 0) === 10 && r.products[P].views === 10, "views still counted once each");
t(r.sources.length === 0, "words are not mixed with visit sources");
t(cleanWords("size 2024") === "size 2024", "short numbers stay");
process.exit(bad ? 1 : 0);
