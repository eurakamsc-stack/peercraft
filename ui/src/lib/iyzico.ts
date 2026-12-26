// Card payments through iyzico, for sellers in Türkiye (Stripe and PayPal don't open accounts there).
// iyzico links have a fixed amount, so the shop has no link of its own: after each order the seller
// makes an iyzico link for that order's exact total and saves it as a note about the order
// (kind "pay-link"). The buyer finds it on their order page on peer-craft.com.
// No zome change: the shop keeps IYZI_LINK as its card link (so the card option shows) and says
// in its `more` text which apps may write payment links ({"card":"iyzico","by":[agent keys]}).
const SITE = "https://peer-craft.com";

/** Saved as the shop's card link when it takes cards through iyzico. */
export const IYZI_LINK = `${SITE}/pay/iyzico/`;
export const isIyziLink = (link: string | undefined) => !!link && link.startsWith(`${SITE}/pay/iyzico`);
export const PAY_LINK_NOTE = "pay-link";

/** Only links to iyzico's own pages are shown to buyers. */
export function isIyziPayUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    const h = u.hostname.toLowerCase();
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      (h === "iyzi.link" || h.endsWith(".iyzi.link") || h === "iyzico.com" || h.endsWith(".iyzico.com") || h.endsWith(".iyzipay.com"));
  } catch { return false; }
}

export type ShopMore = { card?: string; by?: string[]; [k: string]: unknown };
export function readShopMore(text: string | undefined): ShopMore {
  try { const o = JSON.parse(text || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
/** The shop's `more` text after choosing (or leaving) iyzico; other keys stay as they are. */
export function withIyzi(text: string | undefined, on: boolean, me: string): string {
  const o = readShopMore(text);
  if (on) { o.card = "iyzico"; o.by = [...new Set([me, ...(o.by ?? [])])].slice(0, 5); }
  else { delete o.card; delete o.by; }
  return Object.keys(o).length ? JSON.stringify(o) : "";
}
