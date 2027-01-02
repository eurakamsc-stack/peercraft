// The whole list of listings, however long. web_list_products answers with the newest 200 only and reads
// every one of them each time. Here the node first says what is listed and what changed since last time
// (web_list_state), and only new or changed listings are read, in parts (web_products). What was read is
// kept in KV "raw:list" = { dna, stores: { id: [mark, shop] }, items: { id: [mark, listing without shop, shop id] } }.
// A node without these functions (an older release): null, and the caller uses web_list_products.
const PART = 25, AT_ONCE = 4, PER_RUN = 1500;
let noneAt = 0;
/** `ask(fn, input)`: the node's answer, or null. */
export async function nodeList(env, dna, ask) {
  if (!env.MEMBERS || Date.now() - noneAt < 600_000) return null;
  const now = await ask("web_list_state", null);
  if (!now || !Array.isArray(now.products) || !Array.isArray(now.stores)) { noneAt = Date.now(); return null; }
  const was = await env.MEMBERS.get("raw:list", { type: "json" }).catch(() => null);
  const kept = was && was.dna === dna ? was : { dna, stores: {}, items: {} };
  let changed = kept !== was;
  const mark = new Map(now.products), shops = new Map(now.stores);
  for (const id of Object.keys(kept.items)) if (!mark.has(id)) { delete kept.items[id]; changed = true; }
  const need = now.products.filter(([id, m]) => kept.items[id]?.[0] !== m).map(x => x[0]).slice(0, PER_RUN);
  const parts = []; for (let i = 0; i < need.length; i += PART) parts.push(need.slice(i, i + PART));
  const seen = new Map();
  for (let i = 0; i < parts.length; i += AT_ONCE) {
    await Promise.all(parts.slice(i, i + AT_ONCE).map(async ids => {
      const got = await ask("web_products", ids);
      if (!Array.isArray(got)) return; // no answer: the older copy stays, asked again next time
      const by = new Map(got.map(p => [p.id, p]));
      for (const id of ids) {
        const p = by.get(id);
        if (p) { const { store, ...rest } = p; seen.set(store.id, store); kept.items[id] = [mark.get(id), rest, store.id]; }
        else kept.items[id] = [mark.get(id), null, ""]; // listed but not shown (hidden shop, no shop)
        changed = true;
      }
    }));
  }
  const used = new Set(Object.values(kept.items).map(x => x[2]).filter(Boolean));
  for (const id of Object.keys(kept.stores)) if (!used.has(id)) { delete kept.stores[id]; changed = true; }
  for (const id of used) {
    const m = shops.get(id) ?? "";
    if (kept.stores[id]?.[0] === m && kept.stores[id][1]) continue;
    const st = seen.get(id) || (await ask("web_get_store", id));
    if (st && st.id === id) { kept.stores[id] = [m, st]; changed = true; }
  }
  if (changed) await env.MEMBERS.put("raw:list", JSON.stringify(kept));
  const t = Date.now(), out = [];
  for (const [id] of now.products) {
    const it = kept.items[id], st = it && it[1] && kept.stores[it[2]];
    // A hidden shop is not in the node's list of shops any more.
    if (!st || !shops.has(it[2])) continue;
    const store = { ...st[1] };
    if (store.sale_until > 0 && t > store.sale_until) store.sale_percent = 0;
    out.push({ ...it[1], store });
  }
  return out;
}
