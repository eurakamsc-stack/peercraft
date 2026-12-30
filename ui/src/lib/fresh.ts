// Show the seller's changes on peer-craft.com at once. A save first goes to the seller's own
// computer and reaches the site through Holochain (up to a minute), and the site keeps its
// product list for a few minutes. So right after a save the app also sends the new details
// to the site, which shows them on top of its copy until the network has caught up.
// Signed with the shop's move secret, like the shop look (see look.ts).
import { SITE as SITE_URL } from "./site";
import { encodeHashToBase64 as b64, type ActionHash } from "@holochain/client";
import type { Product, Store } from "./api";
import { moveSecret } from "./movekey";

const SITE = SITE_URL;

function send(body: object) {
  fetch(`${SITE}/api/shop/fresh`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, secret: moveSecret() }) }).catch(() => {});
}

export function freshStore(storeHash: ActionHash, s: Store) {
  const now = Date.now();
  const sale = s.sale_percent && (!s.sale_until || s.sale_until > now) ? s.sale_percent : 0;
  send({ store: b64(storeHash), fields: {
    name: s.name, description: s.description, logo: s.logo ?? "", tagline: s.tagline ?? "", location: s.location ?? "",
    announcement: s.announcement ?? "", policies: s.policies ?? "", sections: s.sections ?? [], pickup: s.pickup ?? "",
    vacation: !!s.vacation, vacation_note: s.vacation_note ?? "", sale_percent: sale, sale_until: sale ? s.sale_until ?? 0 : 0,
    sale_from: s.sale_from ?? 0, sale_countries: s.sale_countries ?? [], free_ship_over: s.free_ship_over ?? "", free_ship_countries: s.free_ship_countries ?? [],
    gift_wrap_price: s.gift_wrap_price ?? "", ship_upgrades: s.ship_upgrades ?? [], sets: (s.sets ?? []).map(x => ({ ...x, products: x.products.map(b64) })),
    has_banner: !!s.banner, currency: s.currency ?? "", more: s.more ?? "",
  }, banner: s.banner ?? "" });
}

/** A deleted listing leaves the site at once instead of after the network catches up. */
export function freshGone(original: ActionHash, storeHash: ActionHash) {
  send({ store: b64(storeHash), product: b64(original), gone: true });
}

export function freshProduct(original: ActionHash, p: Product) {
  const ostock = p.option_stock ?? [];
  const inStock = ostock.length ? ostock.some(n => n > 0) : p.stock == null || p.stock > 0;
  send({ store: b64(p.store_hash), product: b64(original), fields: {
    title: p.title, description: p.description, price_hot: p.price_hot ?? "", price_fiat: p.price_fiat ?? "", category: p.category,
    section: p.section ?? "", featured: !!p.featured, tags: p.tags ?? [], ships_to: p.ships_to ?? [], in_stock: inStock,
    shipping_fiat: p.shipping_fiat ?? "", shipping_extra_fiat: p.shipping_extra_fiat ?? "", ship_rates: p.ship_rates ?? [],
    personalization: p.personalization ?? "", personalization_required: !!p.personalization_required,
    option_prices: p.option_prices ?? [], option_stock: ostock, price_on: p.price_on ?? [], stock_on: p.stock_on ?? [],
    personalization_price: p.personalization_price ?? "", more: p.more ?? "",
  } });
}

