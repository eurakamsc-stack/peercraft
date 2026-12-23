// Gift orders. The buyer's message travels in the sealed address, on its own line that starts
// with 🎁 (same format as addressOf in web/public/shop/index.html), so only the seller reads it.
const MARK = "\n\n🎁 ";

export const withGift = (address: string, gift: boolean, message: string) =>
  address.trim() + (gift ? MARK + (message.trim().slice(0, 300) || "–") : "");

/** gift is null when the order is not a gift, "" when the buyer left no message. */
export function splitGift(text: string): { address: string; gift: string | null } {
  const at = text.lastIndexOf(MARK);
  if (at < 0) return { address: text, gift: null };
  const m = text.slice(at + MARK.length).trim();
  return { address: text.slice(0, at), gift: m === "–" ? "" : m };
}
