// Exchange rates for showing prices in the visitor's own currency.
//  GET /api/fx -> { base: "USD", rates: {EUR: 0.92, ...}, c: "FR", cur: "EUR", t: <ms> }
// Rates come from free public sources (open.er-api.com, then the ECB via frankfurter.app),
// cached for 12 hours. Prices are only DISPLAYED converted: buyers always pay the shop's own currency.
const EURO = "AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK MC SM VA AD ME XK".split(" ");
const CUR = {
  US: "USD", CA: "CAD", GB: "GBP", AU: "AUD", NZ: "NZD", JP: "JPY", CN: "CNY", HK: "HKD", TW: "TWD", KR: "KRW",
  SG: "SGD", IN: "INR", TR: "TRY", CH: "CHF", LI: "CHF", SE: "SEK", NO: "NOK", DK: "DKK", IS: "ISK", PL: "PLN",
  CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN", RS: "RSD", UA: "UAH", IL: "ILS", AE: "AED", SA: "SAR", QA: "QAR",
  ZA: "ZAR", EG: "EGP", MA: "MAD", NG: "NGN", KE: "KES", MX: "MXN", BR: "BRL", AR: "ARS", CL: "CLP", CO: "COP",
  PE: "PEN", UY: "UYU", TH: "THB", MY: "MYR", ID: "IDR", PH: "PHP", VN: "VND", PK: "PKR", BD: "BDT", GE: "GEL",
  AZ: "AZN", KZ: "KZT", BA: "BAM", MK: "MKD", AL: "ALL", MD: "MDL", TN: "TND", DZ: "DZD", JO: "JOD", KW: "KWD",
  BH: "BHD", OM: "OMR", LK: "LKR", NP: "NPR", CR: "CRC", DO: "DOP", GT: "GTQ", PA: "USD", EC: "USD", SV: "USD", PR: "USD",
};
export const currencyOf = c => (EURO.includes(c) ? "EUR" : CUR[c] || "");

async function load() {
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { cf: { cacheTtl: 3600 } });
    const d = await r.json();
    if (d && d.result === "success" && d.rates && d.rates.EUR) return d.rates;
  } catch {}
  try {
    const r = await fetch("https://api.frankfurter.app/latest?from=USD");
    const d = await r.json();
    if (d && d.rates && d.rates.EUR) return { USD: 1, ...d.rates };
  } catch {}
  return null;
}

export async function fx(request, ctx) {
  const key = new Request("https://peer-craft.com/__fx-usd");
  const cache = caches.default;
  let rates = null, t = 0;
  const hit = await cache.match(key);
  if (hit) { const d = await hit.json(); rates = d.rates; t = d.t; }
  if (!rates) {
    rates = await load(); t = Date.now();
    if (rates) ctx.waitUntil(cache.put(key, new Response(JSON.stringify({ rates, t }), { headers: { "cache-control": "max-age=43200" } })));
  }
  const c = request.cf?.country || "";
  return new Response(JSON.stringify({ base: "USD", rates: rates || {}, c, cur: currencyOf(c), t }), {
    headers: { "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" },
  });
}
