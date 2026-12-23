// What a buyer pays for one or more listings of a shop, with every offer the shop makes.
// The sums are in web/public/shop/price.js, shared with the website.
import { b64, isPhysical, orderPrice, shippingFor, type Item, type Order, type Product, type Store } from "./api";

export type BuyLine = { p: Item<Product>; qty: number; choices: (string | undefined)[]; answered: boolean[] };
export type BuyOptions = { country?: string; pickup?: boolean; code?: string; upgrade?: string; wrap?: boolean };

/** Listing sets carry hashes in the app; the sums compare them as text. */
const plainShop = (s: Store) => ({ ...s, sets: (s.sets ?? []).map(x => ({ ...x, products: x.products.map(b64) })) });

export function quoteFor(store: Store, lines: BuyLine[], o: BuyOptions = {}): PriceQuote {
  const country = o.pickup ? "" : o.country ?? "";
  return PcPrice.quote(plainShop(store), lines.map(l => ({
    id: l.p.key, unit: orderPrice(l.p.value, l.choices, l.answered) || "0", qty: l.qty, physical: isPhysical(l.p.value),
    shipping: isPhysical(l.p.value) ? shippingFor(l.p.value, country, l.qty) : "0",
  })), { country, pickup: o.pickup, code: PcPrice.codeOf(store, o.code ?? ""), upgrade: o.upgrade, wrap: o.wrap });
}

/** The price fields of the order for line `i` of a basket. */
export function priceFields(q: PriceQuote, i: number, lines: BuyLine[]): Partial<Order> {
  const l = q.lines[i];
  return {
    sale_percent: l.sale, shipping_fiat: l.shipping,
    discount_code: q.code, discount_percent: l.percent, discount_amount: l.amount, bundle_percent: l.bundle,
    ship_upgrade: l.upgrade, ship_upgrade_fiat: l.upgradePrice, gift_wrap: l.wrap, gift_wrap_fiat: l.wrapPrice,
    basket_items: q.units, basket_total: q.items, basket_products: lines.map(x => x.p.hash),
  };
}
