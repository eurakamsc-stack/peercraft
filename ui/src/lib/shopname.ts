// One shop name, one shop: a name somebody else already uses is refused when a shop
// opens or changes its name. "Name Necklace", "name-necklace", "NAMENECKLACE" and
// "Námé Necklace" count as the same name. There is no central register: two apps that
// pick the same name at the same moment (or offline) can still both save it. The
// website then keeps the name for the shop it saw first and marks the other one
// (web/src/samename.js uses the same rule).
import { sameHash, type Api, type Item, type Store } from "./api";

/** The name with case, accents, spaces, dashes and other signs left out. */
export function nameKey(name: string): string {
  return (name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/ı/g, "i").replace(/ß/g, "ss").replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Another seller's shop that already has this name, or null. Your own shops never count,
 *  nor `keep` (the shop being edited). Shops that moved to a new computer are already left
 *  out of allStores. */
export async function takenBy(api: Api, name: string, keep = ""): Promise<Item<Store> | null> {
  const k = nameKey(name);
  if (!k) return null;
  const all = await api.allStores();
  return all.find(x => x.key !== keep && !sameHash(x.author, api.me()) && nameKey(x.value.name) === k) ?? null;
}
