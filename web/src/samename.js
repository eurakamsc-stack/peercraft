// One shop name, one shop. The app refuses a name another seller already uses
// (ui/src/lib/shopname.ts), but there is no central register: two apps that pick the
// same name at the same moment, or offline, can both save it. Then the site keeps the
// name for the shop that had it first and marks the other one, and the owner gets an
// e-mail. Nothing is hidden or changed in the shops themselves.
//
// "First" = since when the site has seen the shop under this name: members.js keeps
// `named` (ms) next to `first`, and a moved or carried shop keeps its old dates
// (shopmove.js). Records written before `named` existed use `first`.
//
// Marked shops carry store.same = { id, name } of the shop that keeps the name, in the
// product list the site serves (and so in KV "pub:list").
// KV (binding MEMBERS): samemail:<store>  the owner was told about this shop.
import { send } from "./mail.js";

/** The name with case, accents, spaces, dashes and other signs left out (same as the app). */
export function nameKey(name) {
  return String(name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/ı/g, "i").replace(/ß/g, "ss").replace(/[^\p{L}\p{N}]+/gu, "");
}
export const nameSince = r => (r && (r.named || r.first)) || Number.MAX_SAFE_INTEGER;

/** Marks, in a product list, the shops whose name another shop had first. `stores` is
 *  members.js's record per shop. Shops that moved away are left out. */
export function markSame(list, stores) {
  if (!Array.isArray(list)) return list;
  const shops = new Map();
  for (const p of list) {
    const st = p && p.store;
    if (!st || !st.id || shops.has(st.id) || stores[st.id]?.moved_to) continue;
    shops.set(st.id, st.name || "");
  }
  const groups = new Map();
  for (const [id, name] of shops) {
    const k = nameKey(name);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(id);
  }
  const same = {};
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    ids.sort((a, b) => nameSince(stores[a]) - nameSince(stores[b]) || (a < b ? -1 : 1));
    for (const id of ids.slice(1)) same[id] = { id: ids[0], name: shops.get(ids[0]) };
  }
  for (const p of list) {
    const st = p && p.store;
    if (!st) continue;
    if (st.id && same[st.id]) st.same = same[st.id]; else delete st.same;
  }
  return list;
}

/** Shops marked in the kept list: { store id: { id, name } of the first one }. */
export async function sameNow(env) {
  const out = {};
  try {
    const kept = env.MEMBERS && await env.MEMBERS.get("pub:list", { type: "json" });
    for (const p of kept ? JSON.parse(kept.body) : []) {
      const st = p && p.store;
      if (st && st.id && st.same && st.same.id) out[st.id] = { name: st.name || "", same: st.same };
    }
  } catch {}
  return out;
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const shopUrl = id => `https://peer-craft.com/shop/#/s/${encodeURIComponent(id)}`;

/** Cron (every 5 minutes, after the list is renewed): one e-mail per newly marked shop. */
export async function tellSameNames(env, mail) {
  if (!env.MEMBERS || !env.RESEND_API_KEY || !env.OWNER_EMAIL) return;
  for (const [id, r] of Object.entries(await sameNow(env))) {
    const k = "samemail:" + id;
    if (await env.MEMBERS.get(k)) continue;
    await env.MEMBERS.put(k, "1", { expirationTtl: 90 * 86400 });
    const name = String(r.name || "isimsiz").replace(/[\r\n]+/g, " ").slice(0, 80);
    await send(env, env.OWNER_EMAIL, `Aynı isimli iki dükkân: ${name}`,
      mail("İki dükkân aynı adı kullanıyor", `<b>${esc(r.name)}</b> adını iki dükkân kullanıyor. Ad, önce açan dükkânda kaldı; ikincisinin sayfasında alıcılar "aynı adla daha önce açılmış başka bir dükkân var" notunu görüyor. Satıcı da kendi uygulamasında bunu görüyor ve adını değiştirince not kalkıyor.<br><br><a href="${shopUrl(r.same.id)}" style="color:#ff5b1f">Önce açan dükkân</a><br><a href="${shopUrl(id)}" style="color:#ff5b1f">Sonra açan dükkân</a><br><br>İkincisi bilerek taklit gibi duruyorsa satıcıya yazabilirsin.`));
  }
}
