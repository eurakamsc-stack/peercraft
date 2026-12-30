// Show buyers prices in their own currency (by country, or their choice in Settings).
// Only the DISPLAY changes: orders are still paid in the shop's own currency.
import { SITE as SITE_URL } from "./site";
import { derived, writable } from "svelte/store";

type Fx = { rates: Record<string, number> | null; cur: string };
const KEY = "peercraft.currency"; // "" = automatic, "shop" = shop's own, or a code like "EUR"
export const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "NZD", "CHF", "TRY", "JPY", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "MXN", "BRL", "INR", "ZAR", "AED", "ILS", "SGD", "HKD", "KRW", "CNY"];

const fxState = writable<Fx>({ rates: null, cur: "" });
export const curPref = writable<string>((() => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } })());
curPref.subscribe(v => { try { localStorage.setItem(KEY, v); } catch {} });
export const autoCur = derived(fxState, s => s.cur);

let started = false;
export function loadFx() {
  if (started) return; started = true;
  fetch(SITE_URL + "/api/fx", { cache: "no-store" })
    .then(r => r.json())
    .then(d => { if (d?.rates?.USD) fxState.set({ rates: d.rates, cur: d.cur || "" }); })
    .catch(() => { started = false; });
}

const NO_CENTS = ["JPY", "KRW", "HUF", "CLP", "ISK", "VND", "IDR", "COP"];
export const fmtCur = (v: number | string, cur: string) => {
  try { return Number(v).toLocaleString(undefined, { style: "currency", currency: cur, maximumFractionDigits: NO_CENTS.includes(cur) ? 0 : 2 }); }
  catch { return `${Number(v).toFixed(2)} ${cur}`; }
};

/** $showPrice(v, shopCurrency): the price in the buyer's currency when we can convert it, else in the shop's. */
export const showPrice = derived([fxState, curPref], ([s, pref]) => {
  const to = pref === "shop" ? "" : pref || s.cur;
  return (v: number | string, from: string) => {
    const r = s.rates;
    if (!to || !from || to === from || !r || !r[to] || !r[from]) return fmtCur(v, from);
    return fmtCur(Number(v) / r[from] * r[to], to);
  };
});
/** $approxPrice(v, shopCurrency): "≈ €41.20" when converted, "" otherwise. */
export const approxPrice = derived([fxState, curPref], ([s, pref]) => {
  const to = pref === "shop" ? "" : pref || s.cur;
  return (v: number | string, from: string) => {
    const r = s.rates;
    if (!to || !from || to === from || !r || !r[to] || !r[from]) return "";
    return "≈ " + fmtCur(Number(v) / r[from] * r[to], to);
  };
});
loadFx();
/** The currency prices are shown in ("" = each shop's own). */
export const viewCur = derived([fxState, curPref], ([s, pref]) => (pref === "shop" ? "" : pref || s.cur));
