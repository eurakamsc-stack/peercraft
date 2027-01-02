// Visits, listing views and favourites on peer-craft.com, counted by the site as daily totals
// (web/src/shopstats.js). Only the shop's owner can read them, with the shop's move secret.
import { SITE as SITE_URL } from "./site";
import { moveSecret } from "./movekey";

const SITE = SITE_URL;
export type ShopStats = {
  /** The chosen period and the one before it; days with no visits are left out. */
  days: { day: string; visits: number; views: number }[];
  products: Record<string, { views: number; favs: number }>;
  sources: { k: string; n: number }[];
  /** What people searched for on the site before they opened a listing; missing from older sites. */
  words?: { k: string; n: number }[];
};
/** null when the site can't be reached. */
export async function loadShopStats(storeId: string, days: number): Promise<ShopStats | null> {
  try {
    const r = await fetch(`${SITE}/api/shopstats`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret(), days }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** Hearts on a shop and its listings, as shown on its page on the website; 0 when not known. */
export async function shopHearts(storeId: string): Promise<number> {
  try {
    const r = await fetch(`${SITE}/api/shophearts?store=${encodeURIComponent(storeId)}`);
    return r.ok ? Number((await r.json()).n) || 0 : 0;
  } catch { return 0; }
}
/** The site counts days in Toronto time. */
export const siteDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(t));
