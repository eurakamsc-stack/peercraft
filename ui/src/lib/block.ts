// Blocking someone who bothers the shop (like Etsy's "Block this member").
//
// App buyers are blocked by their agent key: their messages stay out of the inbox, the
// notifications, the counters and the automatic answers (api.myMessages filters them).
// Website buyers are blocked by their conversation key and their e-mail: their messages stay
// out of "From the website", and the conversation key goes on the shop (`blk` in the shop's
// `more` text) so that the site's postbox refuses new messages from that browser.
// The list lives on this computer (localStorage, so it is in shop backups too).
// Nothing is deleted on the network and the other person is not told.
import { item, type Api, type Item, type Store } from "./api";
import { readShopMore } from "./iyzico";

const KEY = "peercraft.blocked";
/** At most this many website conversation keys go on the shop (they are public there). */
export const MAX_SHOP_BLOCKS = 100;
export type Blocked = { app: string[]; web: string[]; emails: string[]; names: Record<string, string> };

const empty = (): Blocked => ({ app: [], web: [], emails: [], names: {} });
export function blocked(): Blocked {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!v || typeof v !== "object") return empty();
    const list = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : []);
    return { app: list(v.app), web: list(v.web), emails: list(v.emails), names: v.names && typeof v.names === "object" ? v.names : {} };
  } catch { return empty(); }
}
function save(b: Blocked) { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch {} }

const mail = (e: string) => e.trim().toLowerCase();
export const isBlockedAgent = (key: string) => blocked().app.includes(key);
export const isBlockedWeb = (from: string, email = "") => { const b = blocked(); return b.web.includes(from) || (!!email && b.emails.includes(mail(email))); };

/** Blocks an app buyer (agent key in base64, as b64() gives it). */
export function blockAgent(key: string, name: string) {
  const b = blocked();
  if (!b.app.includes(key)) b.app.push(key);
  b.names[key] = name.slice(0, 80);
  save(b);
}
export function unblockAgent(key: string) {
  const b = blocked();
  b.app = b.app.filter(k => k !== key);
  delete b.names[key];
  save(b);
}

/** Blocks a website buyer here, then tells the site's postbox to refuse their browser. */
export async function blockWeb(api: Api, shop: Item<Store>, from: string, email: string, name: string) {
  const b = blocked();
  if (!b.web.includes(from)) b.web.push(from);
  if (email && !b.emails.includes(mail(email))) b.emails.push(mail(email));
  b.names[from] = (name || email).slice(0, 80);
  save(b);
  await putShopBlocks(api, shop, b.web);
}
export async function unblockWeb(api: Api, shop: Item<Store> | null, from: string) {
  const b = blocked();
  b.web = b.web.filter(k => k !== from);
  const email = b.names[from];
  if (email) b.emails = b.emails.filter(e => e !== mail(email));
  delete b.names[from];
  save(b);
  if (shop) await putShopBlocks(api, shop, b.web);
}

/** The newest blocked website keys go on the shop, so the postbox can say no. */
async function putShopBlocks(api: Api, shop: Item<Store>, keys: string[]) {
  const latest = await api.latestStoreRecord(shop.hash);
  const v = (latest ? item<Store>(latest).value : null) ?? shop.value;
  const more = readShopMore(v.more);
  const next = keys.slice(-MAX_SHOP_BLOCKS);
  const now: string[] = Array.isArray(more.blk) ? more.blk : [];
  if (now.length === next.length && now.every((k, i) => k === next[i])) return;
  if (next.length) more.blk = next; else delete more.blk;
  await api.updateStore(shop.hash, latest?.signed_action.hashed.hash ?? shop.hash, { ...v, more: JSON.stringify(more) });
}
