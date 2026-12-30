// The shop's sold gift cards (web/src/giftcard.js): amounts and what is left, never the codes.
import { SITE as SITE_URL } from "./site";
import { moveSecret } from "./movekey";
const SITE = SITE_URL;
export type SoldCard = { tail: string; amount: number; balance: number; cur: string; at: number };
export async function giftCards(storeId: string): Promise<SoldCard[] | null> {
  try {
    const r = await fetch(`${SITE}/api/gift/list`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret() }) });
    return r.ok ? ((await r.json()).cards as SoldCard[]) : null;
  } catch { return null; }
}
