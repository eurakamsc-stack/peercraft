// "Mark as paid" for payments the seller checks by hand (PayPal, their own card link, cash): a note
// on the order, so the buyer's order page says "paid" instead of "waiting for the seller to confirm"
// (web/public/shop/index.html, sellerSaysPaid; views/Orders.svelte). Only the seller's own note counts.
// Nobody else depends on it: the seller's own list is kept apart ("peercraft.paidOrders").
import type { ActionHash } from "@holochain/client";
import { sameHash, type Api } from "./api";

const KIND = "order-paid";
const mine = async (api: Api, order: ActionHash, seller = api.me()) =>
  (await api.notesAbout(order, KIND)).filter(n => sameHash(n.author, seller));
export async function tellPaid(api: Api, order: ActionHash, paid: boolean) {
  const old = await mine(api, order);
  if (paid && !old.length) await api.addNote(order, KIND, "1");
  if (!paid) for (const n of old) await api.deleteNote(n.hash);
}
export const saidPaid = (api: Api, order: ActionHash, seller: Uint8Array) => mine(api, order, seller as never).then(l => l.length > 0, () => false);
