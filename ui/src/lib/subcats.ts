// Fixed subcategories per category (shared with the website: web/public/subcats.json).
// A listing keeps its subcategory as the tag "sub:<key>" (no network change needed).
import data from "../../../web/public/subcats.json";

export type Sub = { k: string; n: Record<string, string>; w: string[] };
export const SUBCATS = data as Record<string, Sub[]>;
export const subsOf = (category: string): Sub[] => SUBCATS[category] ?? [];
export const subName = (s: Sub, lang: string) => s.n[lang] ?? s.n.en;
export const subOfTags = (tags: string[] = []) => (tags.find(t => t.startsWith("sub:")) ?? "").slice(4);
/** Best guess for listings made before subcategories existed: the word that comes first in the
 * title (then in the tags) wins; words must start a word ("ring" is not found in "earring"). */
export function guessSub(category: string, title: string, tags: string[] = []): string {
  for (const text of [title.toLowerCase(), tags.join(" ").toLowerCase()]) {
    let best: [number, string] | null = null;
    for (const s of subsOf(category)) for (const w of s.w) {
      const i = wordAt(text, w);
      if (i >= 0 && (!best || i < best[0])) best = [i, s.k];
    }
    if (best) return best[1];
  }
  return "";
}
function wordAt(text: string, w: string): number {
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) if (i === 0 || !/[\p{L}\p{N}]/u.test(text[i - 1])) return i;
  return -1;
}
/** The category and subcategory a few words fit best ("silver necklace"), among some categories; null when none does. */
export function guessCategory(text: string, among: readonly string[]): { category: string; sub: string } | null {
  for (const category of among) { const sub = guessSub(category, text); if (sub) return { category, sub }; }
  return null;
}
