// Shopping cart, kept on this computer only (like Etsy's basket).
import { writable } from "svelte/store";
import { dropFiles, type Waiting } from "./filebox";

export type CartLine = { key: string; store: string; qty: number; choices: string[]; /** One answer per personalization box. */ answers?: string[]; files?: Waiting[]; added?: number };
// Lines saved by versions before 0.8 kept the answers in two fields.
type OldLine = CartLine & { personalization?: string; extra?: string[] };
const upgrade = ({ personalization, extra, ...l }: OldLine): CartLine => (l.answers || !(personalization || extra) ? l : { ...l, answers: [personalization ?? "", ...(extra ?? [])] });
const KEY = "peercraft.cart";
function load(): CartLine[] { try { return (JSON.parse(localStorage.getItem(KEY) || "[]") as OldLine[]).map(upgrade); } catch { return []; } }

export const cart = writable<CartLine[]>(load());
cart.subscribe(v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} });

const id = (l: CartLine) => JSON.stringify([l.key, l.choices, (l.answers ?? []).map(x => x ?? ""), (l.files ?? []).map(f => f.id)]);
const same = (a: CartLine, b: CartLine) => id(a) === id(b);
export function addToCart(line: CartLine) {
  cart.update(list => {
    const i = list.findIndex(x => same(x, line));
    if (i < 0) return [...list, { ...line, added: line.added ?? Date.now() }];
    const next = [...list]; next[i] = { ...next[i], qty: Math.min(99, next[i].qty + line.qty) }; return next;
  });
}
export function setQty(i: number, qty: number) { cart.update(l => l.map((x, j) => (j === i ? { ...x, qty: Math.max(1, Math.min(99, qty)) } : x))); }
export function removeLine(i: number) { cart.update(l => { dropFiles(l[i]?.files); return l.filter((_, j) => j !== i); }); }
export function removeLines(keys: Set<number>) { cart.update(l => { for (const j of keys) dropFiles(l[j]?.files); return l.filter((_, j) => !keys.has(j)); }); }

// "Saved for later": lines moved out of the basket, kept on this computer.
const SKEY = "peercraft.savedForLater";
function loadSaved(): CartLine[] { try { return (JSON.parse(localStorage.getItem(SKEY) || "[]") as OldLine[]).map(upgrade); } catch { return []; } }
export const later = writable<CartLine[]>(loadSaved());
later.subscribe(v => { try { localStorage.setItem(SKEY, JSON.stringify(v)); } catch {} });
export function saveForLater(i: number) {
  let line: CartLine | undefined;
  cart.update(l => { line = l[i]; return l.filter((_, j) => j !== i); });
  if (line) later.update(l => [...l.filter(x => !same(x, line!)), line!]);
}
export function moveToCart(i: number) {
  let line: CartLine | undefined;
  later.update(l => { line = l[i]; return l.filter((_, j) => j !== i); });
  if (line) addToCart(line);
}
export function dropLater(i: number) { later.update(l => { dropFiles(l[i]?.files); return l.filter((_, j) => j !== i); }); }

/** A new id shared by the orders of one checkout. */
export const basketId = () => `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
/** Basket lines older than a day (for the shop's "left in basket" offer). */
export const waitingSince = (l: CartLine) => Date.now() - (l.added ?? Date.now()) > 864e5;
