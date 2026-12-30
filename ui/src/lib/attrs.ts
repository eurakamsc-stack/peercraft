import { SITE as SITE_URL } from "./site";
import { saved } from "./toast";
// Category details for a listing ("Details" in the listing form): which fields show depends on
// the category and subcategory (web/public/attrs.json, shared with the website). Saved on the
// PeerCraft site next to the listing (web/src/attrs.js), signed with the shop's move secret,
// so it needs no network change.
import data from "../../../web/public/attrs.json";
import { moveSecret } from "./movekey";

const SITE = SITE_URL;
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

/** Photo per choice: option number o (0 to 2), and for each value the photo's place (0 = cover).
 *  Kept with the details under the key "optph"; not a field, so it never shows as a detail row. */
export type OptPhotos = { o: number; m: Record<string, number> };
export function optPhotos(a: Attrs): OptPhotos | null {
  const x = a.optph as unknown as OptPhotos | undefined;
  return x && typeof x === "object" && [0, 1, 2].includes(x.o) && x.m && typeof x.m === "object" ? x : null;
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

/** Adds details to many listings at once, only where they are still empty; how many were saved. */
export async function fillAttrs(storeId: string, all: Record<string, Attrs>): Promise<number> {
  const list = Object.entries(all).filter(([, a]) => Object.keys(a).length);
  let ok = 0;
  for (let i = 0; i < list.length; i += 50) {
    if (i) await new Promise(r => setTimeout(r, 1200)); // the site keeps one index for all: one write a second
    const r = await fetch(`${SITE}/api/attrs`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, secret: moveSecret(), fill: Object.fromEntries(list.slice(i, i + 50)) }) }).catch(() => null);
    if (r?.ok) ok += (await r.json()).done ?? 0;
  }
  return ok;
}
/** Details already saved for a shop's listings, by listing (the short ones the site filters on). */
export async function shopAttrs(storeId: string): Promise<Record<string, Attrs>> {
  const { idx } = await (await fetch(`${SITE}/api/attrs`, { cache: "no-store" })).json();
  return Object.fromEntries(Object.entries(idx as Record<string, { s: string; a: Attrs }>).filter(([, v]) => v.s === storeId).map(([k, v]) => [k, v.a]));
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

// ---- "Write it for me" (views/AiFill.svelte, web/src/ai.js) ----
// Left to the seller: legal texts, returns and who made it.
const NOT_FOR_AI = new Set(["other_kind", "warn", "batch", "eu_maker", "eu_person", "partner", "returns", "return_days", "maker", "made_when"]);
export type AiField = { key: string; name: string; type: string; values?: string[] };
/** The details the AI may fill, with the choices written out in English. */
export const aiFields = (category: string, sub: string): AiField[] => fieldsFor(category, sub).filter(([k]) => !NOT_FOR_AI.has(k)).slice(0, 40)
  .map(([key, f]) => ({ key, name: f.n.en, type: f.t === "size" ? "number and cm, mm or in" : f.t === "vol" ? "number and ml, oz or g" : f.t === "yes" ? "yes or no" : f.t === "num" ? "number" : f.t === "many" ? `up to ${f.max ?? 15} of the values, joined with |` : f.t === "one" ? "one of the values" : "short text",
    ...(f.v ? { values: f.v.map(v => valueName(v, "en")) } : {}) }));
/** Its answers as listing details; anything that is not a field of this category or a value on its list is left out. */
export function fromAi(list: { key: string; value: string }[], category: string, sub: string): Attrs {
  const out: Attrs = {}, fields = new Map(fieldsFor(category, sub));
  for (const { key, value } of list) {
    const f = fields.get(key), text = String(value ?? "").trim();
    if (!f || !text || NOT_FOR_AI.has(key)) continue;
    const pick = (s: string) => f.v?.find(v => valueName(v, "en").toLowerCase() === s.trim().toLowerCase());
    if (f.t === "text") out[key] = text.slice(0, 200);
    else if (f.t === "one") { const v = pick(text); if (v) out[key] = v; }
    else if (f.t === "many") { const v = [...new Set(text.split("|").map(pick).filter((x): x is string => !!x))].slice(0, f.max ?? 15); if (v.length) out[key] = v; }
    else if (f.t === "yes") { if (/^(yes|no)$/i.test(text)) out[key] = /^yes$/i.test(text); }
    else {
      const m = /^(\d+(?:[.,]\d+)?)\s*([a-z]*)/i.exec(text), n = m ? Number(m[1].replace(",", ".")) : 0;
      if (!(n > 0)) continue;
      if (f.t === "num") out[key] = n;
      else { const u = m![2].toLowerCase(); if (D.units[f.t].includes(u)) out[key] = { n, u }; }
    }
  }
  return cleanAttrs(out, category, sub);
}
