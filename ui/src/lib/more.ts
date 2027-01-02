// Extra facts about a listing that live in its `more` text (JSON), which old versions keep as it is:
//   focus: which part of the cover photo shows when it is cut to a square, in percent [across, down]
//   made:  how it was made ("hand", "design", "pick" or "supply"); missing = not said
//   ai:    1 = AI helped to make it
//   tr:    the seller's own translations, { "fr": { t: title, d: description } }
// The site reads the same text (see `moreOf` in web/public/shop/index.html).
import { derived } from "svelte/store";
import { lang } from "./i18n";

export type Translation = { t: string; d: string };
export const MADE = ["hand", "design", "pick", "supply"] as const;
export type Made = (typeof MADE)[number];
export type ProductMore = { focus?: [number, number]; tr?: Record<string, Translation>; made?: Made; ai?: 1; [k: string]: unknown };
/** Same limit as MAX_MORE_BYTES in the integrity zome. */
export const MAX_MORE = 20_000;
export const moreSize = (s: string) => new TextEncoder().encode(s).length;

export function readMore(text: string | undefined): ProductMore {
  if (!text) return {};
  try { const o = JSON.parse(text); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
/** The `more` text with some facts changed; an undefined fact is taken out. */
export function withMore(text: string | undefined, change: Partial<ProductMore>): string {
  const o: ProductMore = { ...readMore(text), ...change };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return Object.keys(o).length ? JSON.stringify(o) : "";
}
/** How the seller said it was made, or "". */
export function madeOf(p?: { more?: string } | null): Made | "" {
  const m = readMore(p?.more).made;
  return m && MADE.includes(m) ? m : "";
}
/** For the CSS object-position of a cover photo: "" = the middle. */
export function focusOf(p?: { more?: string } | null): string {
  const f = readMore(p?.more).focus;
  return Array.isArray(f) && f.length === 2 && f.every(n => typeof n === "number" && n >= 0 && n <= 100) ? `${f[0]}% ${f[1]}%` : "";
}
/** The seller's translation into a language, when there is a title for it. */
export function translationOf(p: { more?: string } | null | undefined, l: string): Translation | null {
  const x = readMore(p?.more).tr?.[l];
  return x && typeof x.t === "string" && x.t.trim() ? { t: x.t, d: typeof x.d === "string" ? x.d : "" } : null;
}
/** A listing's title in the language of the app. */
export const titleOf = derived(lang, l => (p: { title: string; more?: string }) => translationOf(p, l)?.t ?? p.title);
/** The site's languages (web/public/shop/index.html). */
export const SITE_LANGS = ["en", "fr", "es", "de", "it", "pt", "nl", "pl", "tr", "ja"] as const;
