// Trust signs on a shop: "Usually replies within a day", "Ships on time".
//
// The seller's own app measures both over the last 90 days and leaves the result as a small note
// ("shop-trust") about the shop; the website and other apps read it. Only good results are left,
// and only when there is enough to measure (MIN). Nothing about buyers is in it: no names, no
// numbers of orders. A note older than FRESH is not shown, so a seller who is away loses the signs.
// The app measures itself, so the signs say so to buyers (title text) and no rule may rely on them.
import { b64, isHotOrder, isPhysical, item, sameHash, shipByDate, shippedAt, type Api, type ChatMessage, type Item, type Product, type Store } from "./api";
import { myShop } from "./backup";
import { stripePaid } from "./stripeconnect";
import { vacReply } from "./autoreply";
import { webThreads } from "./webinbox";

export const TRUST_KIND = "shop-trust";
const DAY = 864e5, SPAN = 90 * DAY, MIN = 3, FRESH = 45 * DAY, AGAIN = 20 * DAY, LAST = "peercraft.trustAt";
/** reply: "h" = within a few hours, "d" = within a day, "" = no sign. ship: orders leave on time. */
export type Trust = { reply: "" | "h" | "d"; ship: boolean };
/** One conversation: who wrote when. Times in milliseconds. */
export type Talk = { at: number; mine: boolean }[];
/** One order that had to be sent: when it had to leave, when it left (0 = not yet). */
export type Due = { by: number; sent: number };

/** How fast the first message of each person got an answer. Younger than a day and unanswered: too early to count. */
export function replySign(talks: Talk[], now = Date.now()): Trust["reply"] {
  const waits: number[] = [];
  for (const t of talks) {
    const list = t.filter(m => m.at >= now - SPAN).sort((a, b) => a.at - b.at), first = list.find(m => !m.mine);
    if (!first) continue;
    const ans = list.find(m => m.mine && m.at >= first.at);
    if (ans) waits.push(ans.at - first.at);
    else if (now - first.at > DAY) waits.push(Infinity);
  }
  if (waits.length < MIN || waits.filter(w => w < Infinity).length / waits.length < 0.9) return "";
  const mid = waits.sort((a, b) => a - b)[Math.floor(waits.length / 2)];
  return mid <= DAY / 6 ? "h" : mid <= DAY ? "d" : "";
}
export function shipSign(dues: Due[], now = Date.now()): boolean {
  const counted = dues.filter(d => d.sent || now > d.by);
  return counted.length >= MIN && counted.filter(d => d.sent && d.sent <= d.by).length / counted.length >= 0.95;
}

/** The newest note the shop's own seller left, when it is still fresh. */
export function readTrust(notes: { created_at: number; body: string }[], now = Date.now()): Trust | null {
  const n = [...notes].sort((a, b) => b.created_at - a.created_at)[0];
  try {
    const o = JSON.parse(n.body);
    if (!(now - o.at < FRESH)) return null;
    const t: Trust = { reply: o.reply === "h" || o.reply === "d" ? o.reply : "", ship: o.ship === true };
    return t.reply || t.ship ? t : null;
  } catch { return null; }
}
export const trustOf = async (api: Api, shop: Item<Store>) =>
  readTrust((await api.notesAbout(shop.hash, TRUST_KIND).catch(() => [])).filter(n => sameHash(n.author, shop.author)));

async function measure(api: Api, shop: Item<Store>): Promise<Trust | null> {
  // Conversations in the app and on the website. The automatic vacation answer is no answer.
  const me = api.me(), auto = vacReply().text.trim(), byPerson = new Map<string, Talk>();
  for (const m of (await api.myMessages()) as ChatMessage[]) {
    const mine = sameHash(m.from, me), k = b64(mine ? m.to : m.from);
    if (mine && auto && m.text === auto.slice(0, 2000)) continue;
    byPerson.set(k, [...(byPerson.get(k) ?? []), { at: m.time / 1000, mine }]);
  }
  const ms = (t: number) => (t > 1e14 ? t / 1000 : t);
  const web = (await webThreads(api, shop.hash)).map(t => t.msgs.map(m => ({ at: ms(m.at), mine: m.mine })));
  // Orders that had to be sent and were paid, without cancelled ones.
  const orders = (await api.mySales()).filter(o => o.time >= Date.now() - SPAN && o.value.method !== "cash"), at = shippedAt();
  const refs = orders.map(o => o.value.web_ref).filter((x): x is string => !!x);
  const paid = refs.length ? await stripePaid(b64(shop.hash), refs) : null;
  if (refs.length && !paid) return null;
  const paidRefs = new Set(paid?.paid ?? []);
  let hand: Record<string, 1> = {};
  try { hand = JSON.parse(localStorage.getItem("peercraft.paidOrders") ?? "{}"); } catch {}
  const cache = new Map<string, Promise<Product | null>>(), dues: Due[] = [];
  for (const o of orders) {
    const k = b64(o.value.product_hash);
    if (!cache.has(k)) cache.set(k, api.latestProduct(o.value.product_hash).then(r => (r ? item<Product>(r).value : null)).catch(() => null));
    const p = await cache.get(k)!;
    if (!isPhysical(p) && !o.value.ship_to) continue;
    const by = shipByDate(o.time, p?.processing_days ?? 3), sent = at[o.key] ?? 0;
    if (!sent) {
      // Late and still here counts only when it was paid; sent from another computer: time unknown.
      if (Date.now() <= by || !(hand[o.key] || paidRefs.has(o.value.web_ref ?? "") || isHotOrder(o.value))) continue;
      if (await api.isDelivered(o.hash).catch(() => true)) continue;
    }
    if ((await api.orderMarks(o.hash)).cancelled) continue;
    dues.push({ by, sent });
  }
  return { reply: replySign([...byPerson.values(), ...web]), ship: shipSign(dues) };
}

let running = false;
/** Measures at most once a day and writes only what changed (or is getting old). */
export async function keepTrust(api: Api) {
  if (running || Date.now() - Number(localStorage.getItem(LAST) || 0) < DAY) return;
  running = true;
  try {
    const shop = await myShop(api);
    if (!shop || !sameHash(shop.author, api.me())) return;
    const now = await measure(api, shop);
    if (!now) return;
    const old = (await api.notesAbout(shop.hash, TRUST_KIND)).filter(n => sameHash(n.author, api.me()));
    const shown = readTrust(old);
    let oldAt = 0;
    try { oldAt = Math.max(0, ...old.map(n => Number(JSON.parse(n.body).at) || 0)); } catch {}
    const same = (shown?.reply ?? "") === now.reply && (shown?.ship ?? false) === now.ship;
    if (!same || ((now.reply || now.ship) && Date.now() - oldAt > AGAIN)) {
      if (now.reply || now.ship) await api.addNote(shop.hash, TRUST_KIND, JSON.stringify({ v: 1, at: Date.now(), ...now }));
      for (const n of old) await api.deleteNote(n.hash).catch(() => {});
    }
    localStorage.setItem(LAST, String(Date.now()));
  } finally { running = false; }
}
