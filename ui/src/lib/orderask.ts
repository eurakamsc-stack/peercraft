// A buyer asks to cancel an order that is not sent yet, or to send it back. The seller sees the
// request on the order and decides: nothing is cancelled or refunded by itself.
//
// It is an ordinary locked message, so nothing changes on the network:
//   in the app      a message about the order that starts with an invisible mark
//   on the website  an "Ask the seller" message (web/public/shop/ask.js) with `want` and `order_id`
// Someone who only knows an order's id must not be able to ask in the buyer's name: an app request
// counts only when the buyer of that order sent it, a website one only with the order's own e-mail.
import { b64, sameHash, type Api, type ChatMessage, type Item, type Order } from "./api";
import { webWants } from "./webinbox";

export type Want = "cancel" | "return";
export type OrderAsk = { kind: Want; text: string; at: number };
const MARK: Record<Want, string> = { cancel: "\u2063\u2061", return: "\u2063\u2064" };

/** The message text: the mark, a first line anyone can read, then the buyer's own words. */
export const wantText = (kind: Want, head: string, text: string) => `${MARK[kind]}${head}\n${text.trim()}`.trim().slice(0, 2000);
/** What a message asks for, or null. */
export function wantOf(text: string): { kind: Want; text: string } | null {
  for (const kind of ["cancel", "return"] as const)
    if (text.startsWith(MARK[kind])) return { kind, text: text.split("\n").slice(1).join("\n").trim() };
  return null;
}
/** The newest request about this order in these messages, when its own buyer sent it. */
export function askedInApp(msgs: ChatMessage[], order: Item<Order>): OrderAsk | null {
  let out: OrderAsk | null = null;
  for (const m of msgs) {
    if (!m.about || !sameHash(m.about, order.hash) || !sameHash(m.from, order.author)) continue;
    const w = wantOf(m.text);
    if (w && (!out || m.time > out.at)) out = { ...w, at: m.time };
  }
  return out;
}
const mail = (s: string) => s.trim().toLowerCase();

/** The seller's side: the newest request of each order, by order key. */
export async function orderAsks(api: Api, shop: Item<unknown>, orders: { order: Item<Order>; contact: string }[]): Promise<Record<string, OrderAsk>> {
  const out: Record<string, OrderAsk> = {};
  const [msgs, web] = await Promise.all([api.myMessages().catch(() => []), webWants(api, shop.hash).catch(() => [])]);
  for (const { order, contact } of orders) {
    const app = order.value.web_ref ? null : askedInApp(msgs, order);
    if (app) out[order.key] = app;
    if (!order.value.web_ref || !contact.trim()) continue;
    for (const w of web)
      if (w.order === b64(order.hash) && mail(w.email) === mail(contact) && w.at > (out[order.key]?.at ?? 0)) out[order.key] = { kind: w.kind, text: w.text, at: w.at };
  }
  return out;
}
