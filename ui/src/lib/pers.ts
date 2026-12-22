// Personalization box as a drop-down. The question the seller writes can end with a marker:
//   "Your initial [A-Z]"        -> the buyer picks a letter
//   "Birth month [MONTH]"       -> the buyer picks a month
//   "Bead colour [Red|Blue]"    -> the buyer picks from the seller's own list
//   "Your dog's photo [PHOTO]"  -> the buyer sends a file (kept locked for the seller)
// Anything else is a free text box. The marker lives in the question itself, so nothing changes
// in the network's rules. The website reads the same markers (persOf in web/public/shop/index.html).
export type PersKind = "text" | "letter" | "month" | "list" | "file";
/** Longest question the network accepts, marker included. */
export const PERS_MAX = 500;

const items = (s: string) => [...new Set(s.split(/[|,\n]/).map(x => x.replace(/[[\]]/g, "").trim()).filter(Boolean))];

export function parsePers(prompt: string): { text: string; kind: PersKind; list: string[] } {
  const m = prompt.trim().match(/^([\s\S]*?)\s*\[([^[\]]+)\]$/);
  if (m) {
    if (m[2] === "A-Z") return { text: m[1], kind: "letter", list: [] };
    if (m[2] === "MONTH") return { text: m[1], kind: "month", list: [] };
    if (m[2] === "PHOTO") return { text: m[1], kind: "file", list: [] };
    if (m[2].includes("|")) return { text: m[1], kind: "list", list: items(m[2]) };
  }
  return { text: prompt, kind: "text", list: [] };
}

/** The question with its marker. A list needs two choices; until then it stays a text box. */
export function buildPers(text: string, kind: PersKind, list: string): string {
  if (kind === "text") return text;
  const l = items(list);
  const mark = kind === "letter" ? "[A-Z]" : kind === "month" ? "[MONTH]" : kind === "file" ? "[PHOTO]" : l.length > 1 ? `[${l.join("|")}]` : "";
  return `${text.trim()} ${mark}`.trim();
}

/** What the buyer can pick, or null for a free text box. Months carry their number for the seller. */
export function persChoices(prompt: string, lang: string): { value: string; label: string }[] | null {
  const { kind, list } = parsePers(prompt);
  if (kind === "letter") return [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map(x => ({ value: x, label: x }));
  if (kind === "month") return Array.from({ length: 12 }, (_, i) => {
    const label = new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15)));
    return { value: `${label} (${i + 1})`, label };
  });
  return kind === "list" ? list.map(x => ({ value: x, label: x })) : null;
}
