// Product search in the app. The matching is in web/public/shop/search.js, shared with the website.
import "../../../web/public/shop/search.js";

export type Searchable = { title: string; tags: string; kind: string; shop: string; text: string };
type Search = <T>(list: T[], q: string, fieldsOf: (x: T) => Searchable) => { x: T; score: number }[];

/** The listings that have every searched word. Best match first when `best`, else in the order given. */
export function searchItems<T>(list: T[], q: string, fieldsOf: (x: T) => Searchable, best: boolean): T[] {
  if (!q.trim()) return list;
  const found = (globalThis as unknown as { PCSearch: { search: Search } }).PCSearch.search(list, q, fieldsOf).map(r => r.x);
  if (best) return found;
  const keep = new Set(found);
  return list.filter(x => keep.has(x));
}
