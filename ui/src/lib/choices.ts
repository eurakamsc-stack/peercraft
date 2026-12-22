// The listing form's table of prices (or stock) for each combination of options, as typed.
// Kept by the names of the choices, so it survives adding, removing or reordering choices.
import { combinations, MAX_COMBINATIONS, type ProductOption } from "./api";

/** `on`: options (0, 1, 2) the values follow, none = one value for all; `v`: value per
 *  combination; `off`: combinations that are not sold. */
export type Choices = { on: number[]; v: Record<string, string>; off: Record<string, boolean> };
export const emptyChoices = (): Choices => ({ on: [], v: {}, off: {} });
export const comboKey = (values: string[]) => values.join("\u0001");

/** Options the values can follow: only those with a name and choices. */
export const following = (c: Choices, options: ProductOption[]) => c.on.filter(i => options[i]?.name && options[i].values.length);
export const howMany = (options: ProductOption[], on: number[]) => on.reduce((n, i) => n * options[i].values.length, 1);
/** The rows of the table; empty when there are none or too many. */
export const rowsOf = (c: Choices, options: ProductOption[]) => {
  const on = following(c, options);
  return on.length && howMany(options, on) <= MAX_COMBINATIONS ? combinations(options, on) : [];
};

/** From a saved listing: `values` in list order, "" = not sold. */
export function readChoices(options: ProductOption[], on: number[] | undefined, values: string[] | undefined): Choices {
  if (!values?.length) return emptyChoices();
  const c: Choices = { on: on?.length ? [...on] : [0], v: {}, off: {} };
  combinations(options, c.on).forEach((row, i) => { const k = comboKey(row); if (values[i]) c.v[k] = values[i]; else c.off[k] = true; });
  return c;
}
/** Adds or drops an option the values follow, keeping what was typed for the shared choices. */
export function follow(c: Choices, options: ProductOption[], i: number, yes: boolean): Choices {
  const before = following(c, options), old = rowsOf(c, options);
  const next: Choices = { ...emptyChoices(), on: (yes ? [...new Set([...c.on, i])] : c.on.filter(x => x !== i)).sort((a, b) => a - b) };
  const now = following(next, options), shared = now.filter(x => before.includes(x));
  if (!before.length) return next;
  const at = (row: string[], on: number[]) => comboKey(shared.map(x => row[on.indexOf(x)]));
  const seen = new Map<string, string>();
  for (const row of old) { const k = at(row, before); if (!seen.has(k)) seen.set(k, comboKey(row)); }
  for (const row of rowsOf(next, options)) {
    const from = seen.get(at(row, now)), k = comboKey(row);
    if (from === undefined) continue;
    if (c.v[from]) next.v[k] = c.v[from];
    if (yes && c.off[from]) next.off[k] = true;
  }
  return next;
}
