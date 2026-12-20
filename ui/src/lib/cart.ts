// Shopping cart, kept on this computer only (like Etsy's basket).
import { writable } from "svelte/store";

export type CartLine = { key: string; store: string; qty: number; choices: string[]; personalization?: string; extra?: string[]; added?: number };
const KEY = "peercraft.cart";
function load(): CartLine[] { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } }

export const cart = writable<CartLine[]>(load());
cart.subscribe(v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} });

const same = (a: CartLine, key: string, choices: string[], pers = "") => a.key === key && a.choices.join("\u0001") === choices.join("\u0001") && (a.personalization ?? "") === pers;
export function addToCart(line: CartLine) {
  cart.update(list => {
    const i = list.findIndex(x => same(x, line.key, line.choices, line.personalization ?? ""));
    if (i < 0) return [...list, { ...line, added: line.added ?? Date.now() }];
    const next = [...list]; next[i] = { ...next[i], qty: Math.min(99, next[i].qty + line.qty) }; return next;
  });
}
export function setQty(i: number, qty: number) { cart.update(l => l.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Math.min(99, qty)) } : x))); }
export function removeLine(i: number) { cart.update(l => l.filter((_, j) => j !== i)); }
export function removeLines(keys: Set<number>) { cart.update(l => l.filter((_, j) => !keys.has(j))); }

// "Saved for later": lines moved out of the basket, kept on this computer.
const SKEY = "peercraft.savedForLater";
function loadSaved(): CartLine[] { try { return JSON.parse(localStorage.getItem(SKEY) || "[]"); } catch { return []; } }
export const later = writable<CartLine[]>(loadSaved());
later.subscribe(v => { try { localStorage.setItem(SKEY, JSON.stringify(v)); } catch {} });
export function saveForLater(i: number) {
  let line: CartLine | undefined;
  cart.update(l => { line = l[i]; return l.filter((_, j) => j !== i); });
  if (line) later.update(l => [...l.filter(x => !same(x, line!.key, line!.choices, line!.personalization ?? "")), line!]);
}
export function moveToCart(i: number) {
  let line: CartLine | undefined;
  later.update(l => { line = l[i]; return l.filter((_, j) => j !== i); });
  if (line) addToCart(line);
}
export function dropLater(i: number) { later.update(l => l.filter((_, j) => j !== i)); }

/** A new id shared by the orders of one checkout. */
export const basketId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Basket lines older than a day (for the shop's "left in basket" offer). */
export const waitingSince = (l: CartLine) => Date.now() - (l.added ?? Date.now()) > 864e5;
