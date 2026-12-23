// Types for price.js, used by the app.
export {};
type Code = { code: string; percent: number; amount: string; free_shipping: boolean; min_total: string; starts: number; problem: string };
type Upgrade = { name: string; price: string; extra: string; countries: string[] };
type Shop = {
  sale_percent?: number; sale_from?: number; sale_until?: number; sale_countries?: string[]; min_order?: string;
  discounts?: { code: string; percent?: number; amount?: string; free_shipping?: boolean; starts?: number; ends?: number; min_total?: string }[];
  offers?: { code: string; percent: number }[]; bundles?: { min_items: number; min_amount: string; percent: number }[];
  free_ship_over?: string; free_ship_countries?: string[]; ship_upgrades?: Upgrade[]; gift_wrap_price?: string;
};
type Line = {
  id: string; sale: number; items: string; itemsNow: string; shipping: string; percent: number; bundle: number; amount: string;
  upgrade: string; upgradePrice: string; wrap: boolean; wrapPrice: string; total: string;
};
declare global {
  type PriceCode = Code;
  type PriceQuote = {
    lines: Line[]; units: number; items: string; products: string[]; sale: number; off: string; itemsNow: string;
    shipping: string; freeShipping: boolean; upgrade: string; wrap: string; wrapped: boolean; total: string;
    code: string; problem: string; bundle: number; offerWins: boolean; belowMin: boolean; toFreeShipping: string;
  };
  var PcPrice: {
    quote(store: Shop & { sets?: { products: string[]; percent: number }[] },
      lines: { id: string; unit: string; qty: number; physical: boolean; shipping: string }[],
      o?: { country?: string; pickup?: boolean; code?: Code | null; upgrade?: string; wrap?: boolean; now?: number }): PriceQuote;
    saleAt(store: Shop | null | undefined, country: string, now?: number): number;
    codeOf(store: Shop | null | undefined, code: string, now?: number): Code | null;
    upgradesFor(store: Shop | null | undefined, country: string): Upgrade[];
    cents(v?: string): number;
    text(cents: number): string;
    off(cents: number, percent: number): number;
  };
}
