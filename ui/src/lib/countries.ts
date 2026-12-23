// Two-letter country codes for the "Ship to" pickers; names come from the browser, in the app's language.
import { get } from "svelte/store";
import { lang } from "./i18n";
const ALL = "AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FO FR GA GB GD GE GH GI GL GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NZ OM PA PE PF PG PH PK PL PR PS PT PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW".split(" ");
const names: Record<string, Intl.DisplayNames> = {};
export const countryName = (c: string) => { const l = get(lang); try { return (names[l] ??= new Intl.DisplayNames([l], { type: "region" })).of(c) ?? c; } catch { return c; } };
/** Countries a listing ships to (all when the seller ships worldwide), sorted by name. */
export function shipCountries(shipsTo: string[] = []): { code: string; name: string }[] {
  return (shipsTo.length ? shipsTo : ALL).map(code => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name));
}
/** The buyer's country, remembered on this computer (guessed from the browser at first). */
export function myCountry(): string {
  try { const c = localStorage.getItem("peercraft.country"); if (c) return c; } catch {}
  const m = (navigator.language || "").match(/-([A-Z]{2})$/);
  return m ? m[1] : "";
}
export function rememberCountry(c: string) { try { localStorage.setItem("peercraft.country", c); } catch {} }
/** Countries typed by a seller, like "CA, US" (unknown codes and repeats are left out). */
export const readCountries = (text: string) => [...new Set(text.toUpperCase().split(/[^A-Z]+/))].filter(c => ALL.includes(c));
