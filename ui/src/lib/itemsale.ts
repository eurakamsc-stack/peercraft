// A sale on chosen listings. The listing gets the lowered price itself; the price before is kept
// on this computer (to put it back) and on the site (to show it crossed out, web/src/itemsale.js).
import { SITE as SITE_URL } from "./site";
import { derived, get, writable } from "svelte/store";
import type { Product } from "./api";
import { moveSecret } from "./movekey";

const SITE = SITE_URL, KEY = "peercraft.itemSales";
export type ItemSale = { s: string; pct: number; until: number; was: string; now: string; wo?: string[]; no?: string[]; at?: number };
type Sales = Record<string, ItemSale>;

const read = (): Sales => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {}; } catch { return {}; } };
/** This shop's own sales, kept here also after they end, until the old prices are back. */
export const ownSales = writable<Sales>(read());
ownSales.subscribe(v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} });
const siteSales = writable<Sales>({});
let asked: Promise<void> | null = null;
/** Every shop's sales from the site (asked once per start, again with force). */
export function loadItemSales(force = false): Promise<void> {
  if (!asked || force) asked = fetch(`${SITE}/api/itemsale`, { cache: "no-store" }).then(r => r.json()).then(j => siteSales.set(j?.idx ?? {})).catch(() => { asked = null; });
  return asked;
}

const cents = (v?: string) => Math.round(Number(v || "0") * 100);
const off = (v: string, pct: number) => (Math.max(1, Math.round((cents(v) * (100 - pct)) / 100)) / 100).toFixed(2);
const same = (a?: string[], b?: string[]) => (a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((x, i) => cents(x) === cents(b![i]));
/** The listing still costs what the sale set (the seller hasn't changed the price since). */
export const untouched = (p: Product, x: ItemSale) => cents(p.price_fiat) === cents(x.now) && same(p.option_prices, x.no);

/** The sale record for pct off p, always counted from the price before any running sale. */
export function makeSale(p: Product, store: string, pct: number, until: number, running?: ItemSale): ItemSale | null {
  if (!p.price_fiat || !cents(p.price_fiat)) return null;
  const back = running && untouched(p, running) ? running : null;
  const was = back?.was ?? p.price_fiat, wo = back ? back.wo : p.option_prices?.length ? [...p.option_prices] : undefined;
  const x: ItemSale = { s: store, pct, until, at: Date.now(), was: (cents(was) / 100).toFixed(2), now: off(was, pct) };
  if (wo?.length) { x.wo = wo.map(v => v && (cents(v) / 100).toFixed(2)); x.no = wo.map(v => v && off(v, pct)); }
  return cents(x.now) < cents(x.was) ? x : null;
}
export const withSale = (p: Product, x: ItemSale): Product => ({ ...p, price_fiat: x.now, ...(x.no ? { option_prices: x.no } : {}) });
export const withoutSale = (p: Product, x: ItemSale): Product => ({ ...p, price_fiat: x.was, ...(x.wo ? { option_prices: x.wo } : {}) });

/** Remembers new sales (or their end: null) here and on the site. False = the site didn't get it. */
export async function keepSales(store: string, changes: Record<string, ItemSale | null>): Promise<boolean> {
  if (!Object.keys(changes).length) return true;
  ownSales.update(v => { const n = { ...v }; for (const [k, x] of Object.entries(changes)) if (x) n[k] = x; else delete n[k]; return n; });
  siteSales.update(v => { const n = { ...v }; for (const [k, x] of Object.entries(changes)) if (x) n[k] = x; else delete n[k]; return n; });
  try {
    const r = await fetch(`${SITE}/api/itemsale`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store, secret: moveSecret(), items: Object.entries(changes).map(([id, x]) => (x ? { id, ...x } : { id, pct: 0 })) }) });
    return r.ok;
  } catch { return false; }
}
/** On another computer the site's copy brings this shop's running sales back. */
export async function restoreOwnSales(store: string) {
  await loadItemSales();
  const mine = Object.entries(get(siteSales)).filter(([, x]) => x.s === store);
  ownSales.update(v => ({ ...Object.fromEntries(mine), ...v }));
}

/** $itemSale(id, product, price combination): the sale in force and the price before, or null. */
export const itemSale = derived([ownSales, siteSales], ([own, site]) => (id: string, p: Product, choice = -1): { pct: number; until: number; was: string } | null => {
  const x = own[id] ?? site[id];
  if (!x || (x.until && Date.now() > x.until) || !untouched(p, x)) return null;
  const low = x.wo?.length ? Math.min(...x.wo.filter(Boolean).map(Number)).toFixed(2) : x.was;
  return { pct: x.pct, until: x.until, was: choice >= 0 && x.wo ? x.wo[choice] || low : low };
});
