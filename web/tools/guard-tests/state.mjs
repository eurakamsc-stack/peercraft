import fs from "fs";
import { fakeD1 } from "./d1.mjs";
crypto.subtle.timingSafeEqual = (a, b) => a.every((x, i) => x === b[i]);
globalThis.caches = { default: { match: async () => null, put: async () => {} } };
const G = await import("../../src/guard.js");
const list = JSON.parse(fs.readFileSync(new URL("./list.json", import.meta.url)));
const kv = new Map(); let kvDown = false, aiDown = false, aiTexts = [];
const env = { GUARD_MODE: "1", GUARD_AI: "1", OWNER_KEY: "k", GUARD_AI_PER_RUN: "50", VISITS: fakeD1(), MEMBERS: {
  get: async (k, o) => { const v = kv.get(k); return v == null ? null : o?.type === "json" ? JSON.parse(v) : v; },
  put: async (k, v) => { if (kvDown) throw new Error("KV limit"); kv.set(k, v); } },
  AI: { run: async (m, inp) => { if (aiDown) throw new Error("down"); const t = JSON.stringify(inp); aiTexts.push(t); return { response: t.includes("SECRETTAIL") ? '{"bad":["drugs"]}' : '{"bad":[]}' }; } } };
const node = async (fn, x) => fn === "web_product_photo" ? "data:image/jpeg;base64,AAAA" + x.id + x.n : fn === "web_store_banner" ? "" : null;
const put = l => kv.set("pub:list", JSON.stringify({ dna: "d", at: Date.now(), body: JSON.stringify(l) }));
const ok = (c, m) => { console.log(c ? "PASS" : "FAIL", m); if (!c) process.exitCode = 1; };
const own = (body, path = "/api/owner/guard") => new Request("https://x" + path, { method: body ? "POST" : "GET", headers: { authorization: "Bearer k", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
const report = (id, ip, kind = "item") => G.reportSend(env, new Request("https://x/api/guard/report", { method: "POST", headers: { "cf-connecting-ip": ip }, body: JSON.stringify({ kind, id, reason: "child", text: "x" }) }));
put(list);
for (let i = 0; i < 6; i++) await G.guardScan(env, node);
// approve all shops so listings show
let g = await G.loadGuard(env, true);
for (const id of Object.keys(g.shops)) await G.ownerGuard(env, own({ kind: "shop", id, action: "ok" }), node);
const shown = async () => (await G.guardList(env, list)).map(p => p.id);
ok((await shown()).length === list.length, "all shown after shop OK: " + (await shown()).length + "/" + list.length);

// 1. race: the scan works on an old copy while the owner hides one listing and a visitor reports another
const a = list[0], b = list[1];
const slowNode = async (fn, x) => { if (!slowNode.done) { slowNode.done = true;
  await G.ownerGuard(env, own({ kind: "item", id: a.id, action: "block" }), node);
  await report(b.id, "9.9.9.1"); }
  return node(fn, x); };
const L2 = list.map(p => p.id === list[2].id ? { ...p, title: p.title + " new words", updated_at: (p.updated_at || 0) + 1 } : p);
put(L2);
await G.guardScan(env, slowNode);
g = JSON.parse(kv.get("guard"));
ok(slowNode.done, "owner and visitor acted while the check was running");
ok(g.items[a.id].s === "block", "owner's hide kept after the check saved");
ok(g.items[b.id].s === "wait" && g.items[b.id].child && g.reports.some(r => r.id === b.id), "visitor's child report kept after the check saved");

// fresh state for the report tests
kv.delete("guard"); env.VISITS._db.exec("DELETE FROM guard_ops; DELETE FROM guard_state"); put(list);
for (let i = 0; i < 6; i++) await G.guardScan(env, node);
g = await G.loadGuard(env, true);
for (const id of Object.keys(g.shops)) await G.ownerGuard(env, own({ kind: "shop", id, action: "ok" }), node);
const okd = JSON.parse(kv.get("guard")); for (const r of Object.values(okd.shops)) r.at = Date.now() - 8 * 86_400_000; kv.set("guard", JSON.stringify(okd));
env.VISITS._db.exec("DELETE FROM guard_ops; DELETE FROM guard_state");
// 2. one report hides the listing, not the clean shop; a second listing reported by someone else hides the shop
put(list);
const shopOf = p => p.store.id;
const c = list.find(p => ![a.id, b.id].includes(p.id) && list.filter(q => shopOf(q) === shopOf(p)).length >= 5);
await report(c.id, "8.8.8.1");
let ids = await shown();
ok(!ids.includes(c.id), "reported listing hidden");
ok(list.filter(p => shopOf(p) === shopOf(c) && p.id !== c.id).every(p => ids.includes(p.id)), "rest of a clean shop still shown after one report");
const d = list.find(p => shopOf(p) === shopOf(c) && p.id !== c.id);
await report(d.id, "8.8.8.1");

ids = await shown();
ok(list.filter(p => shopOf(p) === shopOf(c) && ![c.id, d.id].includes(p.id)).some(p => ids.includes(p.id)), "same visitor reporting a 2nd listing does not hide the shop");
const e = list.find(p => shopOf(p) === shopOf(c) && ![c.id, d.id].includes(p.id));
await report(e.id, "7.7.7.1");
ids = await shown();
ok(!list.filter(p => shopOf(p) === shopOf(c)).some(p => ids.includes(p.id)), "another visitor reporting another listing hides the whole shop");
// a report on the shop itself hides it at once
const f = list.find(p => ![shopOf(c), shopOf(a), shopOf(b)].includes(shopOf(p)));
if (f) { await report(shopOf(f), "6.6.6.1", "shop"); ids = await shown(); ok(!ids.includes(f.id), "report on a shop hides the shop"); }
// edited after a child report: still waits
const L3 = list.map(p => p.id === c.id ? { ...p, title: "Totally new title", updated_at: 99 } : p); put(L3);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[c.id].s === "wait" && g.items[c.id].by === "report", "seller's edit does not undo a child report");
put(list);

// 3. KV writes used up: decisions still saved (D1 copy) and read back
kvDown = true;
const h = list.find(p => (g.items[p.id] || {}).s === "ok");
const r3 = await G.ownerGuard(env, own({ kind: "item", id: h.id, action: "block" }), node).catch(e => ({ status: 500, e }));
ok(r3.status === 200, "owner hide answered while KV is full");
const g3 = await G.loadGuard(env, true);
ok(g3.items[h.id].s === "block", "hide read back from D1 while KV is full");
kvDown = false;

// 4. AI down: new listing is kept off and retried; goes to the owner after 6 h
aiDown = true;
const nw = { ...list[3], id: "uhCkk" + "N".repeat(48), title: "Fresh mug", updated_at: 5 };
put([...list, nw]);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[nw.id].s === "check", "AI down: new listing kept off, retried (" + g.items[nw.id].s + ")");
g.items[nw.id].failAt = Date.now() - 7 * 3_600_000; kv.set("guard", JSON.stringify(g));
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[nw.id].s === "wait", "after 6 h of AI down it goes to the owner (" + g.items[nw.id].s + ")");
aiDown = false;

// 5. long description: the AI sees the end too
const pcs = G.pieces("x".repeat(20000) + " SECRETTAIL");
ok(pcs.length === 4 && pcs[3].includes("SECRETTAIL"), "long text: 4 parts, the last one is the end");
const lg = { ...list[4], id: "uhCkk" + "L".repeat(48), title: "Mug", description: "nice mug. ".repeat(900) + " SECRETTAIL", updated_at: 7 };
put([...list, lg]);
await G.guardScan(env, node); await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[lg.id].s === "wait" && g.items[lg.id].why.includes("drugs"), "text after 3,000 characters is read by the AI (" + g.items[lg.id].s + ")");

// 6. word-list-only near match: listing waits, the shop stays, the owner can read the text
aiTexts.length = 0;
const soft = { ...list[5], id: "uhCkk" + "S".repeat(48), title: "Kids sexy lingerie set", description: "x", updated_at: 11 };
put([...list, soft]);
await G.guardScan(env, node); await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[soft.id].s === "wait" && g.items[soft.id].child && g.items[soft.id].childSoft, "near match: waits as a child case (soft)");
ids = await shown();
ok(list.filter(p => shopOf(p) === shopOf(soft) && (g.items[p.id] || {}).s === "ok" && (g.shops[shopOf(p)] || {}).s === "ok").every(p => ids.includes(p.id)), "near match does not hide the shop");
const view = await G.ownerView(env, own(null, "/api/owner/guard/view?id=" + soft.id), async () => ({ title: soft.title, store: {} }));
ok(view.status === 200, "owner may read the text of a near match");
const pv = await G.ownerPhoto(env, own(null, "/api/owner/guard/photo?id=" + soft.id + "&n=0"), node);
ok(pv.status === 403, "but never its photos");
// 7. photos not all checked yet and the listing was edited: off the site at once
g = JSON.parse(kv.get("guard"));
const pe = list.find(p => g.items[p.id] && g.items[p.id].s === "ok" && g.items[p.id].by !== "owner");
g.items[pe.id].pall = false; kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
const L7 = list.map(p => p.id === pe.id ? { ...p, updated_at: (p.updated_at || 0) + 1000 } : p);
ok(!(await G.guardList(env, L7)).some(p => p.id === pe.id), "edited before its photos were all checked: hidden until checked");
// 8. a report for an id that is not a listing makes no record
const junk = "uhCkk" + "J".repeat(48);
await report(junk, "5.5.5.1");
g = JSON.parse(kv.get("guard"));
ok(!g.items[junk], "report for an unknown id makes no record");
// 9. hidden list: hashes, not ids
const hid = await (await G.guardHidden(env)).json();
ok(hid.v === 2 && hid.items.length > 0 && hid.items.every(x => /^[0-9a-z]{1,12}$/.test(x)) && hid.items.includes(G.hidHash(c.id)), "hidden list gives short hashes, not ids");
// 10. a photo the AI can't read (the AI answers other checks): after 3 runs the listing waits for
//     the owner instead of staying "in check"; once the owner says yes it is not sent again.
const badImg = "BADPHOTO";
const aiRun = env.AI.run;
let calls = 0;
env.AI.run = async (m, inp) => { calls++; if (JSON.stringify(inp).includes(badImg)) throw new Error("cannot read"); return aiRun(m, inp); };
const nodeBad = async (fn, x) => fn === "web_product_photo" && x.id === "uhCkk" + "P".repeat(48) ? "data:image/png;base64," + badImg : node(fn, x);
const bp = { ...list[6], id: "uhCkk" + "P".repeat(48), title: "Surreal art print set", description: "wall decor", photos: 1, updated_at: 21 };
put([...list, bp]);
for (let i = 0; i < 2; i++) await G.guardScan(env, nodeBad);
g = JSON.parse(kv.get("guard"));
ok(g.items[bp.id].s === "check", "unreadable photo, runs 1-2: still being checked (" + g.items[bp.id].s + ")");
await G.guardScan(env, nodeBad); await G.guardScan(env, nodeBad);
g = JSON.parse(kv.get("guard"));
ok(g.items[bp.id].s === "wait" && (g.items[bp.id].stuck || []).length === 1, "after 3 failed reads it waits for the owner (" + g.items[bp.id].s + ")");
const waitingNow = (await (await G.ownerGuard(env, own(null), node)).json()).waiting.map(r => r.id);
ok(waitingNow.includes(bp.id), "and it is on the owner's list");
await G.ownerGuard(env, own({ kind: "item", id: bp.id, action: "ok" }), node);
await new Promise(r => setTimeout(r, 5));
calls = 0;
await G.guardScan(env, nodeBad); await G.guardScan(env, nodeBad);
g = JSON.parse(kv.get("guard"));
ok(g.items[bp.id].s === "ok" && calls <= 1 && g.items[bp.id].pall, "owner said yes: the photo is not sent again (one text re-check) (" + g.items[bp.id].s + ", " + calls + " calls)");
await G.ownerGuard(env, own({ kind: "shop", id: bp.store.id, action: "ok" }), node);   // (an earlier case held this shop)
await G.loadGuard(env, true);
ok((await G.guardList(env, [...list, bp])).some(p => p.id === bp.id), "the approved listing is on the site: " + JSON.stringify(g.shops[bp.store.id] && g.shops[bp.store.id].s));
env.AI.run = aiRun;
// 11. AI down: one run makes at most 2 calls, and a listing with photos still reaches the owner after 6 h
aiDown = true; calls = 0;
const counting = env.AI.run; env.AI.run = async (m, inp) => { calls++; return counting(m, inp); };
const dn = { ...list[7], id: "uhCkk" + "D".repeat(48), title: "Ceramic bowl", photos: 3, updated_at: 31 };
put([...list, bp, dn]);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(calls <= 2 && g.items[dn.id].s === "check" && g.items[dn.id].failAt > 0, "AI down: the run stops after " + calls + " calls; the new listing is held with its time");
g.items[dn.id].failAt = Date.now() - 7 * 3_600_000; kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[dn.id].s === "wait", "a listing with photos goes to the owner after 6 h too (" + g.items[dn.id].s + ")");
env.AI.run = counting; aiDown = false;
// 12. a new listing held "in check" for over an hour is on the owner's list, and the owner's yes shows it
aiDown = true;
const hd = { ...list[8], id: "uhCkk" + "H".repeat(48), title: "Linen napkins", photos: 1, updated_at: 41 };
put([...list, bp, dn, hd]);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
let w = (await (await G.ownerGuard(env, own(null), node)).json()).waiting.map(r => r.id);
ok(g.items[hd.id].s === "check" && !w.includes(hd.id), "held for minutes: not on the owner's list yet");
g.items[hd.id].failAt = Date.now() - 2 * 3_600_000; kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
w = (await (await G.ownerGuard(env, own(null), node)).json()).waiting.map(r => r.id);
ok(w.includes(hd.id), "held over an hour: on the owner's list");
// The node's real answer shape: { product, cover_image, reviews }.
const page = p => p ? { product: p, cover_image: "", reviews: [] } : null;
const byHd = async (fn, x) => fn === "web_get_product" ? page(x === hd.id ? hd : null) : node(fn, x);
await G.ownerGuard(env, own({ kind: "shop", id: hd.store.id, action: "ok" }), async () => null);
await G.ownerGuard(env, own({ kind: "item", id: hd.id, action: "ok" }), byHd);
await G.loadGuard(env, true);
ok((await G.guardList(env, [...list, bp, dn, hd])).some(p => p.id === hd.id), "owner's yes on a held listing shows it at once (no check run needed)");
await new Promise(r => setTimeout(r, 5));
await G.guardScan(env, node); await G.loadGuard(env, true);
g = JSON.parse(kv.get("guard"));
ok((await G.guardList(env, [...list, bp, dn, hd])).some(p => p.id === hd.id), "owner said yes: on the site, also while the AI is down " + JSON.stringify([g.items[hd.id], g.shops[hd.store.id]]).slice(0, 600));
aiDown = false;
// 12b. a yes given while the fingerprint could not be read (before this fix) heals on the next run
aiDown = true;
const hz = { ...list[9], id: "uhCkk" + "Z".repeat(48), title: "Speckled bowl print", description: "pottery image", photos: 1, updated_at: 41 };
put([...list, bp, dn, hd, hz]);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
Object.assign(g.items[hz.id], { s: "ok", by: "owner", fp: "", fp2: "", ph: [], u: 41 });
kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
ok(!(await G.guardList(env, [...list, bp, dn, hd, hz])).some(p => p.id === hz.id), "old empty-fingerprint yes: not shown before the run");
await G.guardScan(env, node); await G.loadGuard(env, true);
ok((await G.guardList(env, [...list, bp, dn, hd, hz])).some(p => p.id === hz.id), "old empty-fingerprint yes: shown after the next run, AI down");
const hzE = { ...hz, title: hz.title + " edited", updated_at: 42 };
g = JSON.parse(kv.get("guard")); Object.assign(g.items[hz.id], { fp: "", fp2: "" }); kv.set("guard", JSON.stringify(g)); await G.loadGuard(env, true);
put([...list, bp, dn, hd, hzE]);
await G.guardScan(env, node); await G.loadGuard(env, true);
ok(!(await G.guardList(env, [...list, bp, dn, hd, hzE])).some(p => p.id === hz.id), "edited after the yes: not healed, checked again");
put([...list, bp, dn, hd]);
aiDown = false;
// 13. the owner's yes for a shop does not put online a held listing whose photos nobody saw: it goes
// on the owner's list at once; one with flagged words stays waiting; the owner's yes on the listing shows it
aiDown = true;
const sh13 = list[9].store;
const h1 = { ...list[9], id: "uhCkk" + "R".repeat(48), title: "Wooden spoon set", description: "olive wood", photos: 1, updated_at: 51 };
const h2 = { ...list[9], id: "uhCkk" + "T".repeat(48), title: "Glock pistol for sale", description: "9mm", photos: 0, updated_at: 52 };
const L13 = [...list, bp, dn, hd, h1, h2];
put(L13);
await G.guardScan(env, node);
g = JSON.parse(kv.get("guard"));
ok(g.items[h1.id].s === "check" && g.items[h2.id].s === "wait", "held: the spoon is in check, the pistol waits (" + g.items[h1.id].s + ", " + g.items[h2.id].s + ")");
const byId = async (fn, x) => fn === "web_get_product" ? page(L13.find(p => p.id === x)) : node(fn, x);
let ans13 = await (await G.ownerGuard(env, own({ kind: "shop", id: sh13.id, action: "ok" }), byId)).json();
await G.loadGuard(env, true);
let on = (await G.guardList(env, L13)).map(p => p.id);
ok(!on.includes(h1.id) && !on.includes(h2.id), "shop yes: a held listing with unseen photos does not go online with it");
ok(ans13.waiting.some(r => r.id === h1.id && r.ask), "it is on the owner's list at once, marked as not looked at yet");
ok(ans13.node === "off" && ans13.nodeHide === false, "shop decision without the node key: the answer says it was not passed to the node");
await new Promise(r => setTimeout(r, 5));
await G.guardScan(env, node); await G.loadGuard(env, true);
on = (await G.guardList(env, L13)).map(p => p.id);
ok(!on.includes(h1.id) && JSON.parse(kv.get("guard")).items[h1.id].s === "check", "and stays held for the check while the AI is not answering");
ans13 = await (await G.ownerGuard(env, own({ kind: "item", id: h1.id, action: "ok" }), byId)).json();
await G.loadGuard(env, true);
on = (await G.guardList(env, L13)).map(p => p.id);
ok(on.includes(h1.id) && !on.includes(h2.id) && !ans13.waiting.some(r => r.id === h1.id), "the owner's yes on the listing itself shows it; the pistol still waits");
await new Promise(r => setTimeout(r, 5));
await G.guardScan(env, node); await G.loadGuard(env, true);
on = (await G.guardList(env, L13)).map(p => p.id);
ok(on.includes(h1.id) && !on.includes(h2.id), "and stays so after the next check run");
const edited = L13.map(p => p.id === h1.id ? { ...p, title: p.title + " and more", updated_at: 60 } : p);
put(edited);
await G.guardScan(env, node); await G.loadGuard(env, true);
ok(!(await G.guardList(env, edited)).some(p => p.id === h1.id), "a later edit goes through the check again");
aiDown = false;
aiDown = true;
g = JSON.parse(kv.get("guard"));
ok(g.items[h1.id].s === "check" && g.items[h1.id].failAt > 0, "the edited listing is held with its time, so it reaches the owner too (" + g.items[h1.id].s + ")");
aiDown = false;
// 14. a brand-new shop with a clean listing goes up by itself (no owner step), mode 1
if (env.GUARD_MODE === "1") {
  const ns = { id: "uhCkk" + "Z".repeat(47) + "s", name: "Fresh Pottery" };
  const np = { ...list[10], id: "uhCkk" + "W".repeat(48), title: "Hand thrown mug", description: "stoneware", photos: 2, updated_at: 71, store: ns };
  put([...list, np]);
  await G.guardScan(env, node); await G.guardScan(env, node); await G.loadGuard(env, true);
  ok((await G.guardList(env, [...list, np])).some(p => p.id === np.id), "new shop, clean listing: on the site by itself");
}
