// Favourite items and followed shops, kept on this computer.
import { writable } from "svelte/store";

function persisted(key: string) {
  let start: string[] = [];
  try { start = JSON.parse(localStorage.getItem(key) || "[]"); } catch {}
  const s = writable<string[]>(start);
  s.subscribe(v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} });
  return s;
}
export const favItems = persisted("peercraft.favItems");
export const followedShops = persisted("peercraft.followedShops");
export const toggle = (s: typeof favItems, key: string) => s.update(l => (l.includes(key) ? l.filter(x => x !== key) : [key, ...l]));

// The buyer's own lists (one per item) and the price each item had when the heart was pressed:
// { item: list name }, [list names], { item: [price, currency] }. Only on this computer.
function kept<T>(key: string, empty: T) {
  let start = empty;
  try { const o = JSON.parse(localStorage.getItem(key) || "null"); if (o && typeof o === "object" && Array.isArray(o) === Array.isArray(empty)) start = o; } catch {}
  const s = writable<T>(start);
  s.subscribe(v => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} });
  return s;
}
export const favListOf = kept<Record<string, string>>("peercraft.favListOf", {});
export const favLists = kept<string[]>("peercraft.favLists", []);
export const favPrices = kept<Record<string, [number, string]>>("peercraft.favPrices", {});
export function dropList(name: string) {
  favLists.update(l => l.filter(x => x !== name));
  favListOf.update(m => Object.fromEntries(Object.entries(m).filter(([, v]) => v !== name)));
}
