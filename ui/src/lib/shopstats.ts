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
};
/** null when the site can't be reached. */
export async function loadShopStats(storeId: string, days: number): Promise<ShopStats | null> {
  try {
    const r = await fetch(`${SITE}/api/shopstats`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret(), days }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
/** The site counts days in Toronto time. */
export const siteDay = (t: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" }).format(new Date(t));
