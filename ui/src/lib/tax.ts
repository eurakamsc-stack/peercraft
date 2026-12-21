// Tax registration of a shop, by the country it is registered in (see TaxSettings.svelte).
export type TaxInfo = { tax: boolean; c: string; p: string; ids: Record<string, string> };
export type TaxField = { k: string; label: string; ph: string; re?: RegExp };
export const TAX_EU = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE"];

export function taxFields(c: string, p: string): TaxField[] {
  if (c === "CA") {
    const f: TaxField[] = [{ k: "gst", label: "taxGst", ph: "123456789 RT 0001", re: /^\d{9}\s*RT\s*\d{4}$/i }];
    if (p === "QC") f.push({ k: "qst", label: "taxQst", ph: "1234567890 TQ 0001", re: /^\d{10}\s*TQ\s*\d{4}$/i });
    if (p === "BC" || p === "SK" || p === "MB") f.push({ k: "pst", label: "taxPst", ph: "PST-1234-5678" });
    return f;
  }
  if (c === "US") return [{ k: "st", label: "taxUs", ph: "e.g. NY 12-3456789" }];
  if (c === "GB") return [{ k: "vat", label: "taxVat", ph: "GB123456789", re: /^GB\s*\d{9}(\d{3})?$/i }];
  if (TAX_EU.includes(c)) return [{ k: "vat", label: "taxVat", ph: c + "123456789", re: new RegExp("^" + (c === "GR" ? "EL" : c) + "\\s*[0-9A-Z]{2,12}$", "i") }];
  if (c === "AU") return [{ k: "abn", label: "taxAbn", ph: "12 345 678 901", re: /^(\d\s*){11}$/ }];
  if (c === "NZ") return [{ k: "gstnz", label: "taxGst", ph: "123-456-789" }];
  if (c === "TR") return [{ k: "vkn", label: "taxVkn", ph: "1234567890", re: /^\d{10,11}$/ }];
  return [{ k: "tin", label: "taxTin", ph: "" }];
}
/** Error text key, or "" when the numbers are complete (and look right where the format is known). */
export function taxProblem(v: TaxInfo): string {
  if (!v.tax) return "";
  if (!v.c || (v.c === "CA" && !v.p)) return "taxNeedCountry";
  for (const f of taxFields(v.c, v.p)) {
    const x = (v.ids[f.k] || "").trim();
    if (!x) return "taxNeedNo";
    if (f.re && !f.re.test(x)) return "taxBadNo";
  }
  return "";
}
