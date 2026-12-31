// The listing wizard writes the description itself (Dec 29, Özge: "o zaman kadar verdiğimiz bilgiler
// ile listingi kendisi şekillendirebilir"). A plain text from the answers comes at once, with no
// internet; then, when the shop can use "Write it for me", Claude rewrites it from the same answers
// and the photos (web/src/ai.js). Only the text and tags are taken from that answer: the name,
// category and details the seller picked stay as they are.
import { SITE as SITE_URL } from "./site";
import { aiFields, attrRows, cleanAttrs, type Attrs } from "./attrs";

const SITE = SITE_URL;

export type Facts = {
  lang: string; kind: "physical" | "digital"; title: string; category: string; sub: string; kindName: string;
  attrs: Attrs; opts: { name: string; values: string }[]; pers: string; days: string;
};

const W = {
  en: { pick: "Choose", pers: "Made for you: when ordering you write", digital: "A digital file: you can download it right after paying.", days: (d: string) => `Ships within ${d} days.`, toOrder: "Made to order." },
  fr: { pick: "Au choix", pers: "Fait pour vous : à la commande, vous indiquez", digital: "Un fichier numérique : vous pouvez le télécharger juste après avoir payé.", days: (d: string) => `Expédié sous ${d} jours.`, toOrder: "Fait sur commande." },
  tr: { pick: "Seçebilirsin", pers: "Sana özel: sipariş verirken şunu yazıyorsun", digital: "Dijital dosya: ödeme yapınca hemen indirebilirsin.", days: (d: string) => `${d} gün içinde kargoya verilir.`, toOrder: "Siparişe göre hazırlanır." },
};

/** The title already names the kind ("…necklace" and "Necklaces"): the start of each word is compared. */
const said = (title: string, kind: string, lang: string) => {
  const w = (x: string) => x.toLocaleLowerCase(lang).split(/[^\p{L}\p{N}]+/u).filter(y => y.length > 2).map(y => y.slice(0, 5));
  const t = new Set(w(title));
  return w(kind).some(y => t.has(y));
};

/** The detail rows the seller filled in (no hidden helper fields). */
function rows(f: Facts): [string, string][] {
  const a = cleanAttrs(f.attrs, f.category, f.sub);
  delete a.optph; delete a.other_kind;
  return attrRows(a, f.lang).filter(([, v]) => v.trim());
}

/** A short, plain description from the answers. */
export function localText(f: Facts): string {
  const w = W[f.lang as keyof typeof W] ?? W.en;
  const head = f.title.trim().replace(/[.!]*$/, "") + (f.kindName && !said(f.title, f.kindName, f.lang) ? ` (${f.kindName})` : "") + ".";
  const list = rows(f).map(([k, v]) => `• ${k}: ${v}`);
  const choices = f.opts.filter(o => o.name.trim() && o.values.trim()).map(o => `${w.pick} – ${o.name.trim()}: ${o.values.trim()}`);
  const end = [f.pers.trim() ? `${w.pers}: “${f.pers.trim()}”` : "",
    f.kind === "digital" ? w.digital : Number(f.days) > 0 ? w.days(f.days) : ""].filter(Boolean);
  return [head, list.join("\n"), choices.join("\n"), end.join("\n")].filter(Boolean).join("\n\n");
}

/** The same answers, in English lines, for Claude. */
function notes(f: Facts): string {
  const e = { ...f, lang: "en" };
  return [`Name: ${f.title}`, f.kindName ? `Type: ${f.kindName}` : "",
    ...rows(e).map(([k, v]) => `${k}: ${v}`),
    ...f.opts.filter(o => o.name.trim() && o.values.trim()).map(o => `The buyer chooses ${o.name}: ${o.values}`),
    f.pers.trim() ? `Personalised for the buyer, who is asked: ${f.pers.trim()}` : "",
    f.kind === "physical" && Number(f.days) > 0 ? `Ships within ${f.days} days` : "",
    "Write only from these answers and the photos. Do not ask the seller anything."].filter(Boolean).join("\n").slice(0, 6900);
}

async function shrink(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}

/** Claude's text from the answers and photos; null when it can't be used now (offline, limit, no photo). */
export async function aiText(storeId: string, f: Facts, photos: string[], currency: string): Promise<{ text: string; tags: string[] } | null> {
  if (!storeId || !photos.length) return null;
  try {
    const small = await Promise.all(photos.slice(0, 3).map(shrink));
    const r = await fetch(`${SITE}/api/ai/listing`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ store: storeId, facts: notes(f), photos: small, lang: f.lang, currency, kind: f.kind, again: false, category: f.category, fields: aiFields(f.category, f.sub) }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const text = String(j.description ?? "").trim();
    return text ? { text, tags: Array.isArray(j.tags) ? j.tags.map(String) : [] } : null;
  } catch { return null; }
}
