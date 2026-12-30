// Card payments through iyzico, for sellers in Türkiye (Stripe and PayPal don't open accounts there).
// iyzico links have a fixed amount. The seller saves one ready link per amount (see readLinks below);
// for an order whose total has no ready link, the seller
// makes an iyzico link for that order's exact total and saves it as a note about the order
// (kind "pay-link"). The buyer finds it on their order page on peer-craft.com.
// No zome change: the shop keeps IYZI_LINK as its card link (so the card option shows) and says
// in its `more` text which apps may write payment links ({"card":"iyzico","by":[agent keys]}).
import { SITE as SITE_URL } from "./site";
const SITE = SITE_URL;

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

export type ShopMore = { card?: string; by?: string[]; links?: Record<string, string>; [k: string]: unknown };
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

// Ready links: the seller makes one reusable iyzico link per amount (an iyzico link can be paid many
// times), saved in the shop's `more` text as {"links": {"4500": "https://iyzi.link/…"}} (cents in the
// shop currency). When an order's total has a link, the website sends the buyer straight to it.
export const MAX_LINKS = 150;
export function readLinks(text: string | undefined): Record<string, string> {
  const l = readShopMore(text).links, out: Record<string, string> = {};
  if (l && typeof l === "object") for (const [k, v] of Object.entries(l)) if (/^\d{1,9}$/.test(k) && typeof v === "string" && isIyziPayUrl(v)) out[k] = v.trim();
  return out;
}
/** The shop's `more` text with these ready links (other keys stay). */
export function withLinks(text: string | undefined, links: Record<string, string>): string {
  const o = readShopMore(text), clean = Object.fromEntries(Object.entries(links).filter(([k, v]) => /^\d{1,9}$/.test(k) && isIyziPayUrl(v)).slice(0, MAX_LINKS).map(([k, v]) => [k, v.trim()]));
  if (Object.keys(clean).length) o.links = clean; else delete o.links;
  return Object.keys(o).length ? JSON.stringify(o) : "";
}

type ListingLike = { title: string; kind?: string; price_fiat?: string; option_prices?: string[]; shipping_fiat?: string; ship_rates?: { country: string; price: string }[]; ships_to?: string[] };
export type NeededTotal = { cents: number; text: string; uses: { title: string; where: string }[] };
/**
 * Totals one buyer pays for one item of each listing (every price choice, every shipping rate),
 * with the shop's sale running now: the amounts the seller needs a ready link for.
 * `other` is how the default shipping rate is named ("other countries").
 */
export function neededTotals(store: Parameters<typeof PcPrice.quote>[0], listings: ListingLike[], other: string, everywhere: string): NeededTotal[] {
  const map = new Map<number, NeededTotal>();
  for (const p of listings) {
    const prices = [...new Set((p.option_prices?.length ? p.option_prices : [p.price_fiat ?? ""]).filter(x => x && Number(x) > 0))];
    const phys = p.kind === "physical";
    const rates = phys ? (p.ship_rates ?? []).filter(r => r.country) : [];
    const places: { country: string; ship: string; where: string }[] = phys
      ? [...rates.map(r => ({ country: r.country, ship: r.price || "0", where: r.country })),
         ...((p.ships_to?.length && p.ships_to.every(c => rates.some(r => r.country === c))) ? [] : [{ country: "", ship: p.shipping_fiat || "0", where: rates.length ? other : everywhere }])]
      : [{ country: "", ship: "0", where: "" }];
    for (const unit of prices) for (const pl of places) {
      const q = PcPrice.quote({ ...store, sets: [] }, [{ id: "x", unit, qty: 1, physical: phys, shipping: pl.ship }], { country: pl.country });
      const c = PcPrice.cents(q.total);
      if (c <= 0) continue;
      const n = map.get(c) ?? { cents: c, text: q.total, uses: [] };
      if (n.uses.length < 50) n.uses.push({ title: p.title, where: pl.where });
      map.set(c, n);
    }
  }
  return [...map.values()].sort((a, b) => a.cents - b.cents);
}
