import { saved } from "./toast";
// Category details for a listing ("Details" in the listing form): which fields show depends on
// the category and subcategory (web/public/attrs.json, shared with the website). Saved on the
// PeerCraft site next to the listing (web/src/attrs.js), signed with the shop's move secret,
// so it needs no network change.
import data from "../../../web/public/attrs.json";
import { moveSecret } from "./movekey";

const SITE = "https://peer-craft.com";
export type Field = { t: "text" | "one" | "many" | "yes" | "size" | "vol" | "num"; v?: string[]; max?: number; sug?: string[]; n: Record<string, string> };
export type Attrs = Record<string, string | string[] | boolean | number | { n: number; u: string }>;
const D = data as unknown as { fields: Record<string, Field>; values: Record<string, Record<string, string>>; cats: Record<string, string[]>; subs: Record<string, string[]>; units: Record<string, string[]> };
export const UNITS = D.units;

/** Field keys for a category + subcategory, in order, no repeats. */
export function fieldsFor(category: string, sub: string): [string, Field][] {
  // The subcategory's own fields come right after the category's first three.
  const cat = D.cats[category] ?? [];
  const keys = [...(sub === "other" ? ["other_kind"] : []), ...cat.slice(0, 3), ...(D.subs[sub] ?? []), ...cat.slice(3)];
  return [...new Set(keys)].filter(k => D.fields[k]).map(k => [k, D.fields[k]]);
}
export const fieldName = (f: Field, lang: string) => f.n[lang] ?? f.n.en;
export const valueName = (v: string, lang: string) => D.values[v]?.[lang] ?? D.values[v]?.en ?? v;

/** Only filled values of the fields this category shows (the rest are kept in the form, not saved). */
export function cleanAttrs(a: Attrs, category: string, sub: string): Attrs {
  const out: Attrs = {};
  for (const [k, f] of fieldsFor(category, sub)) {
    const v = a[k];
    if (v == null || v === "") continue;
    if (f.t === "many" && Array.isArray(v) && v.length) out[k] = v.slice(0, f.max ?? 15);
    else if ((f.t === "size" || f.t === "vol") && typeof v === "object" && !Array.isArray(v) && Number(v.n) > 0) out[k] = { n: Number(v.n), u: v.u };
    else if (f.t === "num" && Number(v) > 0) out[k] = Number(v);
    else if (f.t === "yes" && typeof v === "boolean") out[k] = v;
    else if ((f.t === "text" || f.t === "one") && typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out;
}

/** Photo per choice: option number o (0 or 1), and for each value the photo's place (0 = cover).
 *  Kept with the details under the key "optph"; not a field, so it never shows as a detail row. */
export type OptPhotos = { o: number; m: Record<string, number> };
export function optPhotos(a: Attrs): OptPhotos | null {
  const x = a.optph as unknown as OptPhotos | undefined;
  return x && typeof x === "object" && (x.o === 0 || x.o === 1) && x.m && typeof x.m === "object" ? x : null;
}
/** From the form: value -> photo (data URL). Values or photos that are gone are left out. */
export function packOptPhotos(o: number, pics: Record<string, string>, values: string[], photos: string[]): Attrs {
  const m: Record<string, number> = {};
  for (const v of values) { const i = pics[v] ? photos.indexOf(pics[v]) : -1; if (i >= 0) m[v] = i; }
  return Object.keys(m).length ? { optph: { o, m } as unknown as Attrs[string] } : {};
}

export async function loadAttrs(productId: string, storeId: string): Promise<Attrs> {
  try {
    const r = await fetch(`${SITE}/api/attrs/${encodeURIComponent(productId)}`, { cache: "no-store" });
    const j = r.ok ? await r.json() : null;
    return j && j.a && j.store === storeId ? (j.a as Attrs) : {};
  } catch { return {}; }
}
// Texts typed before (care, manufacturer address…) are offered again in the next listing.
const TYPED = "peercraft.attrTyped";
export const typedBefore = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(TYPED) || "{}")[k] ?? []; } catch { return []; } };
function rememberTyped(a: Attrs) {
  try {
    const all: Record<string, string[]> = JSON.parse(localStorage.getItem(TYPED) || "{}") ?? {};
    for (const [k, v] of Object.entries(a)) if (D.fields[k]?.t === "text" && typeof v === "string") all[k] = [v, ...(all[k] ?? []).filter(x => x !== v)].slice(0, 12);
    localStorage.setItem(TYPED, JSON.stringify(all));
  } catch {}
}
export async function saveAttrs(storeId: string, productId: string, a: Attrs): Promise<void> {
  rememberTyped(a);
  await fetch(`${SITE}/api/attrs`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ store: storeId, product: productId, secret: moveSecret(), a }) }).then(r => { if (r.ok) saved(); }).catch(() => {});
}

/** [field name, value text] rows to show on a product page, in the visitor's language. */
export function attrRows(a: Attrs, lang: string): [string, string][] {
  return Object.entries(a).filter(([k]) => D.fields[k]).map(([k, v]) => {
    const f = D.fields[k];
    const txt = Array.isArray(v) ? v.map(x => valueName(x, lang)).join(", ") : typeof v === "boolean" ? valueName(v ? "yes" : "no", lang)
      : v && typeof v === "object" ? `${v.n.toLocaleString(lang)} ${v.u}` : typeof v === "number" ? v.toLocaleString(lang) : f.t === "one" ? valueName(v, lang) : String(v);
    return [fieldName(f, lang), txt];
  });
}
