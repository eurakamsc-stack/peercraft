// What a seller keeps about a listing for herself: stock code (SKU), one code per choice, packed
// weight and size, and a private note. Stays on this computer (and in the full backup); buyers
// never see it. Shown next to the order on the Orders page, so packing is easier.
const KEY = "peercraft.ownNotes";
export type OwnNote = { sku: string; by: Record<string, string>; w: string; wu: string; l: string; b: string; h: string; su: string; note: string };
export const emptyOwn = (): OwnNote => ({ sku: "", by: {}, w: "", wu: "g", l: "", b: "", h: "", su: "cm", note: "" });

const readAll = (): Record<string, OwnNote> => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") ?? {}; } catch { return {}; } };
export const readOwn = (id: string): OwnNote => ({ ...emptyOwn(), ...(readAll()[id] ?? {}) });
export function writeOwn(id: string, o: OwnNote, choices: string[]) {
  const all = readAll();
  const by = Object.fromEntries(choices.map(c => [c, (o.by[c] ?? "").trim()]).filter(([, v]) => v));
  const c: OwnNote = { ...o, sku: o.sku.trim(), note: o.note.trim(), by };
  if (c.sku || c.note || c.w || c.l || c.b || c.h || Object.keys(by).length) all[id] = c; else delete all[id];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
}
/** Stock code for an order: the choice's own code first, then the listing's. */
export const skuFor = (o: OwnNote, choices: string[] = []) => choices.map(c => o.by[c]).find(Boolean) || o.sku;
/** "250 g · 12 × 8 × 3 cm", or "" when nothing was typed. */
export function packText(o: OwnNote): string {
  const size = [o.l, o.b, o.h].map(x => x.trim()).filter(Boolean);
  return [o.w.trim() ? `${o.w.trim()} ${o.wu}` : "", size.length ? `${size.join(" × ")} ${o.su}` : ""].filter(Boolean).join(" · ");
}
