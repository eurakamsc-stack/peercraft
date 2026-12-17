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
