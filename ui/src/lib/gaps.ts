// "Complete my listings" (views/Gaps.svelte): files from other marketplaces come without choices,
// details or types, but sellers usually wrote them in the description. These functions read the
// seller's own text, on their computer, with plain rules (no AI). Every find is shown first and
// the seller decides; when the text is not clear, nothing is claimed.
import type { Product, ProductOption } from "./api";
import { fieldsFor, valueName, type Attrs } from "./attrs";
import { guessSub, subOfTags } from "./subcats";

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").toLowerCase();

const WORDS: Record<string, RegExp> = {
  fr: /\b(avec|pour|une|des|les|du|est|votre|fait main|et|en|collier|bague)\b/g, en: /\b(with|for|the|and|is|your|handmade|of|this|you)\b/g,
  tr: /\b(ve|icin|bir|ile|el yapimi|bu|kolye|yuzuk|olarak|dogal)\b/g, de: /\b(mit|fur|und|eine?r?|der|die|das|ist|handgemacht)\b/g,
  es: /\b(con|para|una?|los|las|y|tu|hecho a mano|collar|el)\b/g, it: /\b(con|per|una|gli|della|fatto a mano|e|il|collana)\b/g,
  pt: /\b(com|para|uma?|os|feito a mao|seu|do|da|colar)\b/g, nl: /\b(met|voor|een|het|de|van|handgemaakt|en)\b/g, pl: /\b(z|dla|na|jest|recznie|oraz|i|naszyjnik)\b/g,
};
/** The language a listing is written in (most of its small words). */
export function textLang(s: string): string {
  const t = plain(s).slice(0, 1500);
  let best = "en", n = 0;
  for (const [l, re] of Object.entries(WORDS)) { const c = t.match(re)?.length ?? 0; if (c > n) { n = c; best = l; } }
  return best;
}

const LENGTH: Record<string, string> = { fr: "Longueur", tr: "Uzunluk", de: "Länge", es: "Largo", it: "Lunghezza", pt: "Comprimento", nl: "Lengte", pl: "Długość" };
const SIZE: Record<string, string> = { fr: "Taille", tr: "Beden", de: "Größe", es: "Talla", it: "Taglia", pt: "Tamanho", nl: "Maat", pl: "Rozmiar" };
const inch = (cm: number) => (Math.round((cm / 2.54) * 10) / 10).toString();
const label = (n: number[]) => n.length === 1 ? `${n[0]} cm (${inch(n[0])} in)` : `${n.join(" / ")} cm`;

const NUM = String.raw`(\d{2,3})(?:[.,]\d)?`;
/** The same lengths in inches, written next to the centimetres. */
const INCHES = /(?:\(|\/|=|,|–|-)?\s*(?:environ|about|approx\.?|yaklasik|ca\.?|env\.?)?\s*\d{1,2}(?:[.,]\d{1,2})?\s*(?:\/\s*\d{1,2}(?:[.,]\d{1,2})?\s*)?(?:pouces?|po|inches|inch|in|inc|zoll|["”″])(?![a-z])\s*\)?/g;

export type Choice = { option: ProductOption; /** Also other choices or lists in the text: the seller should look. */ look: boolean };
/** Lengths or clothing sizes the text offers as a list, as a choice for the buyer; null when there is none. */
export function findChoice(text: string): Choice | null {
  const lang = textLang(text);
  const lists: number[][][] = [];
  const add = (l: number[][]) => {
    const seen = new Set<string>();
    l = l.filter(n => !seen.has(n.join()) && seen.add(n.join()));
    // A list of lengths goes up step by step; anything else is a measure of the item itself.
    if (l.length >= 2 && l.length <= 20 && l.every((n, i) => !i || n[0] > l[i - 1][0]) && l.every(n => n[0] >= 10 && n[0] <= 250) && !lists.some(x => x.join(";") === l.join(";"))) lists.push(l);
  };
  // One length per line: "• 40 cm / 15,7 po", "45 / 55 cm (17,7 / 21,7 po)", "40 cm (…) / 35 cm (…)".
  let run: number[][] = [];
  const flush = () => { add(run); run = []; };
  const lines = plain(text).split("\n").map(x => x.trim()).filter(Boolean);
  for (const raw of lines) {
    const s = raw.replace(INCHES, " ").replace(/^[^\da-z]+/, "").replace(/\s+/g, " ").trim();
    const one = new RegExp(`^${NUM} ?cm[ .;]*$`).exec(s), two = new RegExp(`^${NUM} ?(?:cm)? ?/ ?${NUM} ?cm[ .;]*$`).exec(s);
    if (one) run.push([Number(one[1])]); else if (two) run.push([Number(two[1]), Number(two[2])]); else flush();
  }
  flush();
  // Several in one sentence: "40 cm / 15,7 po, 45 cm / 17,7 po ou 50 cm", "40, 45, 50 ou 55 cm".
  const SEP = String.raw`\s*(?:cm)?\s*(?:,|/|·|\||;|\bou\b|\bor\b|\bveya\b|\bya da\b|\boder\b|\bo\b|\bof\b|\blub\b|\bet\b|\band\b|\bve\b|\bund\b|\by\b)+\s*(?:\bou\b|\bor\b|\bveya\b)?\s*`;
  for (const raw of lines) {
    const s = raw.replace(INCHES, " ");
    for (const m of s.matchAll(new RegExp(`(?<![\\d.,x×])${NUM}(?:${SEP}${NUM})+\\s*cm\\b`, "g"))) {
      const l = [...m[0].matchAll(new RegExp(NUM, "g"))].map(x => [Number(x[1])]);
      if (l.length >= 3 || (l.length === 2 && /(choisi|choix|choose|select|option|disponible|available|sec(in|ebil|enek)|wahl|elige)/.test(s))) add(l);
    }
  }
  // "A — …", "B — …" with their own prices: there is a second choice the seller must add.
  const other = /(^|\n)\s*[•-]?\s*(option )?b\s*[—–:)-]/i.test(plain(text));
  if (lists.length) {
    const best = lists.reduce((a, b) => (b.length > a.length ? b : a));
    return { option: { name: LENGTH[lang] ?? "Length", values: best.map(label) }, look: other || lists.length > 1 };
  }
  const sizes = /\b(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)(?:\s*(?:,|\/|·|\||-|ou|or|veya|et|and|ve)\s*(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)\b){2,}/.exec(text);
  if (sizes) return { option: { name: SIZE[lang] ?? "Size", values: [...new Set(sizes[0].match(/XXXL|XXS|XXL|XS|XL|[2-5]XL|S|M|L/g)!)] }, look: other };
  return null;
}

// Facts a text states in so many words; matters of taste, law and promises stay with the seller.
const FACTS = new Set(["metal", "karat", "color", "jclosure", "chain", "style", "fabric", "pattern", "neck", "sleeve", "fit", "wax", "scent_family", "paper_type", "finish"]);
const STONES: [RegExp, Record<string, string>][] = ([
  ["quartz rose|rose quartz|pembe kuvars|rosenquarz|cuarzo rosa", "Rose quartz", "Quartz rose", "Pembe kuvars"], ["labradorite|labradorit", "Labradorite", "Labradorite", "Labradorit"],
  ["pierre de lune|moonstone|ay tasi|mondstein|piedra (?:de )?luna", "Moonstone", "Pierre de lune", "Ay taşı"], ["amethyste?|ametist|amatista", "Amethyst", "Améthyste", "Ametist"],
  ["oeil de tigre|œil de tigre|tiger'?s? eye|kaplan gozu|tigerauge", "Tiger's eye", "Œil de tigre", "Kaplan gözü"], ["hematite|hematit", "Hematite", "Hématite", "Hematit"],
  ["aventurine|aventurin", "Aventurine", "Aventurine", "Aventurin"], ["larimar", "Larimar", "Larimar", "Larimar"], ["turquoise naturelle|natural turquoise|turquoise stone|pierre turquoise|en turquoise|turkuaz tas", "Turquoise", "Turquoise", "Turkuaz"],
  ["lapis(?:[- ]lazuli)?", "Lapis lazuli", "Lapis-lazuli", "Lapis lazuli"], ["citrine?|sitrin", "Citrine", "Citrine", "Sitrin"], ["grenats?|garnet|granat", "Garnet", "Grenat", "Garnet"],
  ["aigue-?marine|aquamarine?|akuamarin", "Aquamarine", "Aigue-marine", "Akuamarin"], ["saphirs?|sapphire|safir", "Sapphire", "Saphir", "Safir"], ["emeraudes?|emerald|zumrut|smaragd", "Emerald", "Émeraude", "Zümrüt"],
  ["rubis|ruby|yakut|rubin", "Ruby", "Rubis", "Yakut"], ["agates?|akik|achat", "Agate", "Agate", "Akik"], ["onyx|oniks", "Onyx", "Onyx", "Oniks"], ["obsidienne?|obsidyen", "Obsidian", "Obsidienne", "Obsidyen"],
  ["jaspe|jasper|jasp", "Jasper", "Jaspe", "Jasper"], ["jade|yesim", "Jade", "Jade", "Yeşim"], ["malachite?|malakit", "Malachite", "Malachite", "Malakit"], ["amazonite?|amazonit", "Amazonite", "Amazonite", "Amazonit"],
  ["fluorite?|florit", "Fluorite", "Fluorite", "Florit"], ["tourmaline?|turmalin", "Tourmaline", "Tourmaline", "Turmalin"], ["apatite?|apatit", "Apatite", "Apatite", "Apatit"], ["opale?s?", "Opal", "Opale", "Opal"],
  ["peridots?", "Peridot", "Péridot", "Peridot"], ["topaze?", "Topaz", "Topaze", "Topaz"], ["morganite?", "Morganite", "Morganite", "Morganit"], ["howlite?", "Howlite", "Howlite", "Howlit"], ["cornaline|carnelian", "Carnelian", "Cornaline", "Karneol"],
  ["sodalite?", "Sodalite", "Sodalite", "Sodalit"], ["rhodonite?", "Rhodonite", "Rhodonite", "Rodonit"], ["unakite?", "Unakite", "Unakite", "Unakit"], ["quartz fume|smoky quartz", "Smoky quartz", "Quartz fumé", "Dumanlı kuvars"],
  ["quartz blanc|white quartz", "White quartz", "Quartz blanc", "Beyaz kuvars"], ["cristal de roche|clear quartz|rock crystal", "Clear quartz", "Cristal de roche", "Şeffaf kuvars"],
  ["perles? d'eau douce|freshwater pearls?|tatli su incisi", "Freshwater pearl", "Perle d'eau douce", "Tatlı su incisi"],
] as [string, string, string, string][]).map(([re, en, fr, tr]) => [new RegExp(`(?<![a-z])(?:${re})(?![a-z])`, "g"), { en, fr, tr }]);
/** Words before or after a stone that say it only looks like one. */
const LIKE = /(imitation|facon|effet|style|look|couleur|aspect|type|faux|like|-?colou?r(ed)?|taklit|renkli|gorunumlu)\s*(de |d'|of )?$/;
const LIKE_AFTER = /^\s*(synthetique|imitation|-?like|look|glass|verre|colou?r|renkli)/;

/** "Not solid gold", "copper-coloured", "bronze tone": the word is there, the metal is not. */
const NOT = /(\bpas\b|\bnon\b|\bnot\b|\bno\b|\bsans\b|\bwithout\b|\bni\b|\bnor\b|kein|\bohne\b|\bsin\b|\bsenza\b|\bsem\b|\bniet\b|\bgeen\b|\bnie\b|degil|couleur|coloris|\btons?\b|\btones?\b|teintes?|nuances?|reflets?|finition|touches?|details?|accents?|imitation|look|style|effet|farbe|renk\w*)[^.\n]{0,28}$/;
const NOT_AFTER = /^\s*(degil|renk|tone|colou?r|-?colou?red|look|finish)/;

/** Details the text names, for the fields of this listing's category that are still empty. */
export function findDetails(p: { title: string; description: string; category: string }, sub: string, have: Attrs): Attrs {
  const text = `${p.title}\n${p.description}`, lang = textLang(text);
  const title = plain(p.title), all = plain(text);
  const out: Attrs = {};
  for (const [k, f] of fieldsFor(p.category, sub)) {
    if (have[k] != null && have[k] !== "" && !(Array.isArray(have[k]) && !(have[k] as string[]).length)) continue;
    if (k === "stone") {
      const at = (src: string) => STONES.map(([re, n]) => {
        const m = [...src.matchAll(re)].find(m => !LIKE.test(src.slice(Math.max(0, m.index - 24), m.index)) && !LIKE_AFTER.test(src.slice(m.index + m[0].length, m.index + m[0].length + 20)));
        return m ? { i: m.index, n: n[lang] ?? n.en } : null;
      }).filter(x => !!x).sort((a, b) => a.i - b.i).map(x => x.n);
      // The title names the item's stones; the text also talks about other things, so only its "Materials" line counts.
      const line = all.split("\n").find(l => /^[^a-z]*(materiaux|pierres?( precieuses?)?|materials?|(gem)?stones?|malzeme|tas)\s*:/.test(l)) ?? "";
      const s = [...new Set([...at(title), ...at(line)])].slice(0, 5);
      if (s.length) out[k] = s.join(", ");
      continue;
    }
    if (!f.v || !FACTS.has(k)) continue;
    // Colours come from the title: the text names colours of parts too.
    let src = k === "color" ? title : all;
    const hits: { v: string; i: number }[] = [];
    // Long names first, and what matched is taken out: "gold-plated" is not also "gold".
    for (const { v, n } of f.v.map(v => ({ v, n: plain(valueName(v, lang)).replace(/\s*\(.*\)$/, "") })).filter(x => x.n.length > 2 || k === "karat").sort((a, b) => b.n.length - a.n.length)) {
      const names = k === "karat" ? [`${n.slice(0, -1)} ?(?:k|carats?|ct|ayar|karat)`] : [n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/[- ]/g, "[- ]") + (k === "color" ? (n === "blanc" ? "(?:s|he|hes)?" : "(?:e|s|es)?") : "")];
      const m = [...src.matchAll(new RegExp(`(?<![a-z0-9])(?:${names[0]})(?![a-z0-9])`, "g"))]
        .find(m => (k !== "metal" && k !== "karat") || (!NOT.test(src.slice(Math.max(0, m.index - 40), m.index)) && !NOT_AFTER.test(src.slice(m.index + m[0].length, m.index + m[0].length + 14))));
      if (m) { hits.push({ v, i: m.index }); src = src.slice(0, m.index) + "#".repeat(m[0].length) + src.slice(m.index + m[0].length); }
    }
    if (!hits.length) continue;
    hits.sort((a, b) => a.i - b.i);
    // More than one for a field that takes one: not clear, so left to the seller.
    if (f.t === "many") out[k] = hits.slice(0, f.max ?? 3).map(x => x.v);
    else if (f.t === "one" && hits.length === 1) out[k] = hits[0].v;
  }
  return out;
}

const PERS = /personnalis|personali[sz]|personalizz|kisiye ozel|isimli|prenom|initiale?s?\b|your name|name necklace|engrav|grave|monogram|graviert/;
/** The title says it is made for the buyer, but the buyer is not asked for anything. */
export const needsPers = (v: Product) => !v.personalization && PERS.test(plain(v.title));

export type Found = { choice: Choice | null; details: Attrs; sub: string; pers: boolean };
/** Everything the seller's own text gives that the listing itself does not have yet. */
export function findGaps(v: Product, have: Attrs): Found {
  const had = subOfTags(v.tags), sub = had || guessSub(v.category, v.title, v.tags);
  return {
    choice: v.options?.some(o => o.values.length) ? null : findChoice(v.description),
    details: findDetails(v, sub, have), sub: had ? "" : sub, pers: needsPers(v),
  };
}
