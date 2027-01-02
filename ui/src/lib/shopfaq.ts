// Questions and answers of a shop, and when its announcement was last changed. Both live in the
// shop's `more` text ({"faq": [{"q","a"}], "annAt": ms}); the website reads the same (faqOf in
// web/public/shop/index.html).
import { readMore, withMore } from "./more";

export type Faq = { q: string; a: string };
export const MAX_FAQ = 10, FAQ_Q = 160, FAQ_A = 600;
const clean = (l: unknown): Faq[] => (Array.isArray(l) ? l : [])
  .filter(x => x && typeof x.q === "string" && typeof x.a === "string")
  .map(x => ({ q: x.q.trim().slice(0, FAQ_Q), a: x.a.trim().slice(0, FAQ_A) })).filter(x => x.q && x.a).slice(0, MAX_FAQ);
export const faqOf = (st?: { more?: string } | null): Faq[] => clean(readMore(st?.more).faq);
export const annAtOf = (st?: { more?: string } | null): number => { const n = Number(readMore(st?.more).annAt); return n > 0 && isFinite(n) ? n : 0; };
/** The shop's `more` text with these questions, and "now" as the announcement's date when it changed. */
export function withShopFacts(more: string | undefined, faq: Faq[], announcement: string, before: string | undefined): string {
  const l = clean(faq), ann = announcement.trim();
  return withMore(more, { faq: l.length ? l : undefined, ...(ann === (before ?? "").trim() ? {} : { annAt: ann ? Date.now() : undefined }) });
}

export type RevSort = "sug" | "new" | "high" | "low";
/** Reviews in the order a buyer picked. Suggested: good ones with words first. */
export function sortReviews<T extends { time: number; value: { rating: number; comment: string } }>(list: T[], by: RevSort): T[] {
  const s = (r: T) => r.value.rating * 2 + (r.value.comment ? 3 : 0);
  return [...list].sort((a, b) => (by === "high" ? b.value.rating - a.value.rating : by === "low" ? a.value.rating - b.value.rating : by === "sug" ? s(b) - s(a) : 0) || b.time - a.time);
}
