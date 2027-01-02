// The late-order money-back rule (web/src/late.js): for card orders paid on the shop's own Stripe,
// not marked as sent 10 days after the ship-by date, the buyer's money goes back by itself.
// The seller accepts the rule once; the app then keeps the site told of each listing's making time.
import { SITE as SITE_URL } from "./site";
import { isPhysical, sameHash, type Api } from "./api";
import { moveSecret } from "./movekey";

const SITE = SITE_URL, SENT = "peercraft.lateDays";
const post = (path: string, body: unknown) => fetch(`${SITE}/api/late/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

async function myStore(api: Api) {
  return (await api.allStores()).filter(s => sameHash(s.author, api.me())).sort((a, b) => a.time - b.time)[0] ?? null;
}
/** Making days of the shop's physical listings ({listing id: days}); `missing` = titles without one. */
export async function makingDays(api: Api): Promise<{ days: Record<string, number>; missing: string[] }> {
  const s = await myStore(api);
  const days: Record<string, number> = {}, missing: string[] = [];
  if (!s) return { days, missing };
  for (const p of await api.productsForStore(s.hash)) {
    if (!isPhysical(p.value)) continue;
    const n = Number(p.value.processing_days);
    if (Number.isInteger(n) && n >= 1 && n <= 120) days[p.key] = n; else missing.push(p.value.title);
  }
  return { days, missing };
}
/** accept: true (accept), false (take back), undefined (just ask). */
export async function lateRule(storeId: string, accept?: boolean, days?: Record<string, number>): Promise<{ accepted: boolean; at: number } | null> {
  try {
    const r = await post("rule", { store: storeId, secret: moveSecret(), ...(accept === undefined ? {} : { accept }), ...(days ? { days } : {}) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** Tells the site the making times again when they changed (call when the app starts). */
export async function sendDays(api: Api) {
  const s = await myStore(api);
  if (!s) return;
  const { days } = await makingDays(api);
  const mark = JSON.stringify(days);
  if (localStorage.getItem(SENT) === mark) return;
  const r = await lateRule(s.key, undefined, days);
  if (r?.accepted) localStorage.setItem(SENT, mark);
}
export async function newDate(storeId: string, ref: string, date: number): Promise<string> {
  try {
    const r = await post("newdate", { store: storeId, secret: moveSecret(), ref, date });
    if (r.ok) return "";
    const j = await r.json().catch(() => ({}));
    return String(j.error || r.status);
  } catch (e: any) { return e?.message ?? String(e); }
}
// Orders the rule paid back, remembered on this computer: a refund is never undone, and the site
// forgets old ones after a while.
const BACK = "peercraft.lateBack";
const back = new Set<string>((() => { try { const a = JSON.parse(localStorage.getItem(BACK) || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string") : []; } catch { return []; } })());
const keepBack = () => { try { localStorage.setItem(BACK, JSON.stringify([...back].slice(-2000))); } catch {} };
/** True when the late-order rule gave this order's money back (as far as this computer knows). */
export const lateBack = (ref: string | undefined | null) => !!ref && back.has(ref);

export type LateState = { refunded: string[]; dates: Record<string, number>; ok: boolean };
const cache = new Map<string, { at: number; out: LateState }>();
/** Which of these orders the rule refunded, and the new dates agreed with buyers. The site takes
 *  100 references at a time, so longer lists are asked in pages. `ok: false` = the site could not
 *  be asked for all of them (what this computer already knows is still returned).
 *  `maxAge`: an answer for the same list not older than this (ms) is used again. */
export async function lateState(storeId: string, refs: string[], maxAge = 0): Promise<LateState> {
  const list = [...new Set(refs.filter(Boolean))], key = storeId + "|" + list.join();
  const had = cache.get(key);
  if (had && maxAge && Date.now() - had.at < maxAge) return had.out;
  const out: LateState = { refunded: [], dates: {}, ok: true };
  for (let i = 0; i < list.length; i += 100) {
    try {
      const r = await post("state", { store: storeId, secret: moveSecret(), refs: list.slice(i, i + 100) });
      if (!r.ok) { out.ok = false; break; }
      const j = await r.json();
      for (const x of Array.isArray(j.refunded) ? j.refunded : []) if (typeof x === "string") back.add(x);
      if (j.dates && typeof j.dates === "object") Object.assign(out.dates, j.dates);
    } catch { out.ok = false; break; }
  }
  keepBack();
  out.refunded = list.filter(x => back.has(x));
  cache.clear();
  if (out.ok) cache.set(key, { at: Date.now(), out });
  return out;
}
