// Import product listings exported as CSV from other marketplaces
// (Etsy, Shopify, Amazon flat files, WooCommerce, Gumroad, ...).

/** RFC 4180-ish CSV/TSV parser: quotes, escaped quotes, newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  text = text.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.indexOf("\n") >>> 0);
  const sep = (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? "\t"
    : (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(x => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(x => x.trim() !== "")) rows.push(row);
  return rows;
}

export type Field = "title" | "description" | "price" | "currency" | "quantity" | "image" | "tags";

// Header names used by common exports, most specific first.
const NAMES: Record<Field, string[]> = {
  title: ["title", "titre", "titel", "titulo", "titolo", "naam", "item_name", "item name", "product name", "name", "product title", "listing title"],
  description: ["description", "beschreibung", "descripcion", "descrizione", "descricao", "beschrijving", "omschrijving", "body (html)", "body_html", "product_description", "product description", "long description", "short description", "summary"],
  price: ["price", "prix", "preis", "precio", "prezzo", "preco", "prijs", "variant price", "regular price", "standard_price", "standard price", "sale price", "your price", "list price"],
  currency: ["currency code", "currency", "code devise", "devise", "wahrungscode", "wahrung", "codigo de moneda", "moneda", "codice valuta", "valuta", "codigo da moeda", "moeda", "valutacode"],
  quantity: ["quantity", "quantite", "menge", "anzahl", "cantidad", "quantita", "quantidade", "aantal", "hoeveelheid", "variant inventory qty", "stock", "stock quantity", "inventory", "qty"],
  image: ["image1", "bild1", "imagen1", "immagine1", "imagem1", "afbeelding1", "image src", "image_src", "images", "main_image_url", "main image url", "image", "image url", "thumbnail", "cover image"],
  tags: ["tags", "mots cles", "schlagworter", "etiquetas", "parole chiave", "etiquetas", "trefwoorden", "tag", "keywords", "generic_keywords", "categories", "category", "type", "product type"],
};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/[_\-\s]+/g, " ");

export function detectColumns(header: string[]): Record<Field, number> {
  const h = header.map(norm);
  const out = {} as Record<Field, number>;
  for (const f of Object.keys(NAMES) as Field[]) {
    out[f] = -1;
    for (const name of NAMES[f].map(norm)) {
      const i = h.indexOf(name);
      if (i >= 0) { out[f] = i; break; }
    }
    if (out[f] < 0) out[f] = h.findIndex(x => NAMES[f].some(n => x.startsWith(norm(n))));
  }
  return out;
}

/** Strip HTML tags and decode the common entities (Shopify/WooCommerce descriptions). */
export function plainText(s: string): string {
  const doc = new DOMParser().parseFromString(s.replace(/<br\s*\/?>|<\/p>|<\/li>/gi, "\n"), "text/html");
  return (doc.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
}

/** "$12.50", "12,50 €", "1,299.00" -> 12.5 / 1299 */
export function parseMoney(s: string): number {
  let t = s.replace(/[^\d.,]/g, "");
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (t.includes(",")) t = /,\d{1,2}$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, "");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : NaN;
}

const CATEGORY_WORDS: [string, RegExp][] = [
  ["fonts", /\b(font|typeface|lettering|otf|ttf)\b/i],
  ["music", /\b(music|beat|track|song|audio|sample pack|loop|mp3|wav|sound)\b/i],
  ["courses", /\b(course|class|lesson|tutorial|workshop|masterclass)\b/i],
  ["ebooks", /\b(e-?book|guide|recipe|book|novel|zine|comic|workbook|journal)\b/i],
  ["art", /\b(print|printable|poster|wall art|art|illustration|clipart|svg|png)\b/i],
  ["templates", /\b(template|planner|notion|canva|spreadsheet|excel|invitation|resume|kit|checklist)\b/i],
];

const PHYSICAL_WORDS: [string, RegExp][] = [
  ["jewelry", /\b(necklace|bracelet|earrings?|ring|pendant|anklet|jewel(le)?ry|choker|brooch|charm|beads?|colliers?|bagues?|boucles? d.oreilles?|pendentifs?|bijoux?|perles?|halskette|armband|ohrringe?|schmuck|collares?|pulseras?|pendientes|anillos?|collana|orecchini|anello|kolye|bileklik|küpe|yüzük)\b/i],
  ["ceramics", /\b(céramique|ceramique|keramik|cerámica|ceramic|pottery|mug|bowl|vase|plate|stoneware|porcelain|clay)\b/i],
  ["candles", /\b(bougies?|kerzen?|velas?|candle|wax melt|incense)\b/i],
  ["textiles", /\b(knit|crochet|yarn|scarf|blanket|quilt|embroider(y|ed)|macrame|cotton|linen|wool)\b/i],
  ["accessories", /\b(keychain|hair clip|scrunchie|hat|belt|sunglasses|scarf)\b/i],
  ["home", /\b(decor|pillow|cushion|coaster|planter|wall hanging|ornament|frame|basket)\b/i],
  ["handmade_art", /\b(painting|original art|canvas|watercolou?r|sculpture|drawing)\b/i],
  ["vintage", /\b(vintage|antique|retro|antik|ancien|brocante)\b/i],
  ["wedding", /\b(wedding|bridal|bride|groom|mariage|hochzeit|boda|matrimonio|düğün|gelin)\b/i],
  ["shoes", /\b(shoes?|sandals?|boots?|slippers?|sneakers?|chaussures?|schuhe|zapatos|ayakkabı|terlik)\b/i],
  ["clothing", /\b(dress|shirt|t-?shirt|sweater|jumper|hoodie|skirt|pants|trousers|jacket|robe|kimono|vêtements?|kleid|vestido|elbise|gömlek)\b/i],
  ["bath", /\b(soap|bath|lotion|balm|skincare|skin care|serum|body oil|bath bomb|savon|seife|jabón|sabun)\b/i],
  ["kids", /\b(baby|toddler|kids?|children|nursery|bébé|enfant|kinder|bebek|çocuk)\b/i],
  ["toys", /\b(toy|plush|puzzle|board game|doll|teddy|jouet|spielzeug|juguete|oyuncak)\b/i],
  ["pets", /\b(dog|cat|pet|collar|leash|chien|chat|hund|katze|perro|gato|köpek|kedi)\b/i],
  ["paper", /\b(greeting card|card|stationery|sticker|notebook|party|invitation|papeterie|karte|tarjeta|kartpostal)\b/i],
  ["craft", /\b(supplies|pattern|bead kit|charms? lot|findings|fabric|craft|fournitures|bastel|materiales)\b/i],
  ["books", /\b(book|vinyl|record|zine|comic|livre|buch|libro|kitap)\b/i],
  ["electronics", /\b(phone case|charger|cable|headphones?|speaker|laptop sleeve|airpods?|electronic)\b/i],
  ["bags", /\b(bag|tote|backpack|purse|handbag|pouch|wallet|sac|tasche|bolso|çanta|cüzdan)\b/i],
];

export function guessCategory(text: string, fallback = "templates", kind: "digital" | "physical" = "digital"): string {
  for (const [c, re] of kind === "physical" ? PHYSICAL_WORDS : CATEGORY_WORDS) if (re.test(text)) return c;
  return kind === "physical" ? "other" : fallback;
}

export type Draft = {
  include: boolean;
  title: string;
  description: string;
  price: number; // in source currency
  currency: string;
  quantity: number | null; // items in stock, when the export has them
  image: string; // URL
  /** More photo URLs after the cover (Etsy: IMAGE2, IMAGE3…). */
  images: string[];
  tags: string[];
  category: string;
  /** Etsy "MATERIALS" cell (kept as the listing's "Materials" detail). */
  materials: string;
  /** Etsy "VARIATION 1/2 NAME + VALUES": the listing's choices (max 70 values each). */
  options: { name: string; values: string[] }[];
  /** Looks personalisable (title/description/tags talk about names, initials, engraving…). */
  pers: boolean;
};

/** Words that tell a listing can be personalised, in the languages sellers write in. */
const PERS = /personali[sz]|personnalis|personalisier|personalizz|personaliz|kişiye özel|kisiye ozel|isimli|isim yaz|prénom|prenom|your name|custom name|name necklace|initial|engrav|gravé|gravure|gravur|monogram|lettre personn|graviert|grabad|incis/i;
export const looksPersonal = (text: string) => PERS.test(text);

const cut = (s: string, n: number) => [...s.trim()].slice(0, n).join("").trim();
/** Etsy variation columns ("variation 1 name", "variation 1 values"; older exports: "variation 1 type"). */
function optionsOf(header: string[], r: string[]) {
  const h = header.map(norm);
  const out: { name: string; values: string[] }[] = [];
  for (const n of [1, 2, 3]) {
    const vi = h.indexOf(`variation ${n} values`);
    if (vi < 0) continue;
    const ni = h.indexOf(`variation ${n} name`), ti = h.indexOf(`variation ${n} type`);
    const name = cut((ni >= 0 ? r[ni] : "") || (ti >= 0 ? r[ti] : "") || "", 40);
    const values = [...new Set((r[vi] ?? "").split(/[,|;]/).map(v => cut(v, 40)).filter(Boolean))].slice(0, 70);
    if (name && values.length) out.push({ name, values });
  }
  return out;
}

const EXTRA_IMAGE = /^(image|bild|imagen|immagine|imagem|afbeelding) ?([2-9]|1\d|20)$/;
/** Search words from a tags cell: comma separated, at most 13, each up to 20 letters. */
export function splitTags(cell: string): string[] {
  const out: string[] = [];
  // Etsy writes spaces inside a tag as "_" (gift_for_her): show them as words.
  for (const t of cell.split(/[,;|]/).map(x => x.replace(/_/g, " ").replace(/\s+/g, " ").trim().toLowerCase()).filter(Boolean)) {
    const w = [...t].slice(0, 20).join("").trim();
    if (w && !out.includes(w)) out.push(w);
    if (out.length >= 13) break;
  }
  return out;
}

export function toDrafts(rows: string[][], cols: Record<Field, number>, kind: "digital" | "physical" = "digital"): Draft[] {
  const get = (r: string[], f: Field) => (cols[f] >= 0 ? (r[cols[f]] ?? "").trim() : "");
  const seen = new Set<string>();
  const out: Draft[] = [];
  const extraCols = (rows[0] ?? []).map((h, i) => [norm(h), i] as const).filter(([h]) => EXTRA_IMAGE.test(h)).map(([, i]) => i);
  const matCol = (rows[0] ?? []).map(norm).findIndex(h => ["materials", "materiaux", "materialien", "materiales", "materiali", "materiais", "materialen", "material"].includes(h));
  for (const r of rows.slice(1)) {
    const title = plainText(get(r, "title")).slice(0, 140);
    if (!title || seen.has(title)) continue; // Shopify repeats rows per variant/image
    seen.add(title);
    const description = plainText(get(r, "description")).slice(0, 5000);
    const image = (get(r, "image").split(/[,\s|]+/).find(u => /^https?:\/\//.test(u)) ?? "");
    out.push({
      include: true,
      title,
      description,
      price: parseMoney(get(r, "price")),
      currency: get(r, "currency").toUpperCase() || "USD",
      quantity: /^\d+$/.test(get(r, "quantity")) ? Number(get(r, "quantity")) : null,
      image,
      images: extraCols.map(i => (r[i] ?? "").trim()).filter(u => /^https?:\/\//.test(u)).slice(0, 19),
      tags: cols.tags >= 0 && !/^(categor|type|product type)/.test(norm(rows[0]?.[cols.tags] ?? "")) ? splitTags(get(r, "tags")) : [],
      category: guessCategory(title + " " + get(r, "tags") + " " + description.slice(0, 300), "templates", kind),
      materials: matCol >= 0 ? cut((r[matCol] ?? "").replace(/_/g, " ").split(/[,;|]/).map(x => x.trim()).filter(Boolean).join(", "), 200) : "",
      options: optionsOf(rows[0] ?? [], r),
      pers: looksPersonal(title + " " + get(r, "tags") + " " + description),
    });
  }
  return out;
}

/** A product read from the seller's own website (web/src/link.js). */
export type SiteProduct = { title: string; description: string; price: string; currency: string; images: string[]; options: { name: string; values: string[] }[]; tags?: string[] };
export function siteDrafts(list: SiteProduct[], kind: "digital" | "physical", currency: string): Draft[] {
  const seen = new Set<string>();
  return list.filter(p => p.title && !seen.has(p.title) && seen.add(p.title)).map(p => {
    const words = `${p.title} ${(p.tags ?? []).join(" ")}`;
    return {
      include: true, title: p.title.slice(0, 140), description: p.description.slice(0, 5000), price: parseMoney(p.price), currency: p.currency || currency, quantity: null,
      image: p.images[0] ?? "", images: p.images.slice(1, 10), tags: splitTags((p.tags ?? []).join(",")), category: guessCategory(`${words} ${p.description.slice(0, 300)}`, "templates", kind),
      materials: "", options: p.options, pers: looksPersonal(`${words} ${p.description}`),
    };
  });
}

/** Price in HOT, rounded to whole HOT for prices above 10, else 2 decimals. */
export function toHot(price: number, rate: number): string {
  const v = price * rate;
  if (!(v > 0)) return "";
  return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 100) / 100);
}

/** Price with at most 2 decimals, as the card/PayPal price field wants it. */
export function toFiat(price: number, rate = 1): string {
  const v = price * rate;
  if (!(v > 0)) return "";
  return (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, "");
}
