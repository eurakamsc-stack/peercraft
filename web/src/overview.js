// First screen of the owner page.
// KV (binding MEMBERS): ord:<ms>:<rand>  one order placed on the site; metadata { s: shop id }.
//   No buyer, item or amount. Read by GET /api/owner/overview (Bearer OWNER_KEY).
import { loadMembers } from "./members.js";
import { movedMap } from "./shopmove.js";
import { loadAway } from "./away.js";

const DAY = 86400_000;
const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function noteOrder(env, store) {
  if (!env.MEMBERS || !store) return;
  await env.MEMBERS.put(`ord:${Date.now()}:${crypto.randomUUID().slice(0, 6)}`, "", { metadata: { s: store }, expirationTtl: 400 * 86400 });
}
async function all(env, prefix) {
  const out = [];
  let cursor;
  for (let i = 0; i < 20; i++) {
    const p = await env.MEMBERS.list({ prefix, cursor });
    out.push(...p.keys);
    if (p.list_complete) break;
    cursor = p.cursor;
  }
  return out;
}
async function nodeUp(env) {
  if (!env.NODE_ORIGIN) return false;
  try { return (await fetch(new URL("/dna_hash", env.NODE_ORIGIN), { signal: AbortSignal.timeout(8000) })).ok; } catch { return false; }
}

export async function ownerOverview(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const [up, m, moved, kept, orders, stripe, away] = await Promise.all([
    nodeUp(env), loadMembers(env), movedMap(env), env.MEMBERS.get("pub:list", { type: "json" }), all(env, "ord:"), all(env, "stripeacct:"), loadAway(env, true)]);
  let list = [];
  try { list = JSON.parse(kept?.body || "[]"); } catch {}
  const shops = {};
  const row = (id, name) => (shops[id] ||= { id, name: name || m.stores[id]?.name || "", first: m.stores[id]?.first || 0, items: 0, orders: 0, card: false });
  for (const p of list) if (p?.store?.id) row(p.store.id, p.store.name).items++;
  for (const id of Object.keys(m.stores)) if (!moved[id]) row(id);
  const paidBy = new Set(stripe.map(k => k.name.slice("stripeacct:".length)));
  const at = orders.map(k => ({ at: Number(k.name.split(":")[1]), s: k.metadata?.s }));
  for (const o of at) if (shops[o.s]) shops[o.s].orders++;
  for (const s of Object.values(shops)) { s.card = paidBy.has(s.id); if (away[s.id]) s.away = away[s.id].why; }
  const within = (a, n) => a.filter(x => x > Date.now() - n * DAY).length;
  const t = at.map(o => o.at), open = Object.values(shops).filter(s => s.items);
  return json({
    up, items: list.length, shops: Object.values(shops).sort((a, b) => b.first - a.first),
    open: open.length, newShops: within(open.map(s => s.first), 7),
    orders: { total: t.length, day: within(t, 1), week: within(t, 7) },
  });
}
