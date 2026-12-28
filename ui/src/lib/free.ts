// Free digital listings (price 0), like Etsy's free downloads.
//
// The hApp's rules want a positive price on every listing, and changing them would need a big
// update (a new network). So a free listing keeps the smallest card price (FREE_PRICE) and says
// "free" in its `more` text; the app and the website show "Free" and nobody is asked to pay.
// The seller's own app sends the file by itself, as it does for a paid Stripe order (Sales.svelte).
import { readMore } from "./more";

export const FREE_PRICE = "0.01";
type Listing = { price_fiat?: string; price_hot?: string; kind?: string; more?: string };

/** A digital listing the seller marked as free (only the seller can, since only they write it). */
export const isFree = (p: Listing | null | undefined) =>
  !!p && p.kind === "digital" && readMore(p.more).free === 1 && p.price_fiat === FREE_PRICE && !p.price_hot;

/** An order of a free listing that asked nothing extra: no paid personalization, no choices that cost. */
export const isFreeOrder = (o: { price_fiat?: string; method?: string; pay_note?: string }, p: Listing | null | undefined) =>
  isFree(p) && o.price_fiat === FREE_PRICE && (o.method === "card" || o.method === "paypal");
