// First-run setup (views/Setup.svelte): three steps before the first listing.
// 1. the shop, 2. how buyers pay, 3. how items are sent. Steps count as done from the shop itself
// (a shop exists, a way to get paid is set, a shipping profile exists) or from the seller's own
// choice ("later", "I only sell digital files"), kept on this computer. Nothing here changes the network.
import { writable } from "svelte/store";
import type { Store } from "./api";

const KEY = "peercraft.setup";
export type SetupState = { pay?: "later"; ship?: "digital" | "later"; closed?: boolean; finished?: boolean; hidden?: boolean };
const read = (): SetupState => { try { return JSON.parse(localStorage.getItem(KEY) || "null") ?? {}; } catch { return {}; } };
export const setup = writable<SetupState>(read());
setup.subscribe(v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} });

export type ShipProfile = { name: string; shipping_fiat: string; shipping_hot: string; ships_to: string; processing_days: string };
export function shipProfiles(): ShipProfile[] {
  const r = (k: string) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? []; } catch { return []; } };
  const all: ShipProfile[] = [...r("peercraft.shipProfiles"), ...r("peercraft.profiles")];
  return all.filter((x, i) => x && x.name && all.findIndex(y => y.name === x.name) === i);
}
export function addShipProfile(p: ShipProfile) {
  const list = [...shipProfiles().filter(x => x.name !== p.name), p];
  try { localStorage.setItem("peercraft.shipProfiles", JSON.stringify(list)); localStorage.setItem("peercraft.profiles", "[]"); } catch {}
}

export const hasPay = (s: Store | null | undefined) => !!s && !!(s.card_link || s.paypal_me || s.pickup || s.wallet_address);
/** Which of the three steps are done. */
export function stepsDone(store: Store | null | undefined, st: SetupState): [boolean, boolean, boolean] {
  return [!!store, !!store && (hasPay(store) || st.pay === "later"), !!store && (shipProfiles().length > 0 || !!st.ship)];
}
/** Steps done for real (a "later" is not done): the dashboard keeps reminding about those. */
export function stepsReal(store: Store | null | undefined, st: SetupState): [boolean, boolean, boolean] {
  return [!!store, hasPay(store), !!store && (shipProfiles().length > 0 || st.ship === "digital")];
}
