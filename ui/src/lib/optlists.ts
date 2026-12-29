// Ready-made choice lists for the listing form's options (ring sizes, clothing sizes, colours…).
// Colour and metal names come from web/public/attrs.json, so a list can be added in the language
// the seller sells in. A listing's option holds 30 choices of up to 40 characters (network limit).
import data from "../../../web/public/attrs.json";
const V = (data as unknown as { values: Record<string, Record<string, string>> }).values;
export const LIST_LANGS = [["en", "English"], ["tr", "Türkçe"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["it", "Italiano"], ["pt", "Português"], ["nl", "Nederlands"], ["pl", "Polski"], ["ja", "日本語"]] as const;
const L = LIST_LANGS.map(x => x[0]) as string[];
const names = (s: string) => Object.fromEntries(s.split("|").map((x, i) => [L[i], x]));
const range = (a: number, b: number, step = 1) => Array.from({ length: Math.floor((b - a) / step + 1e-6) + 1 }, (_, i) => String(+(a + i * step).toFixed(2)));

const SIZE = names("Size|Beden|Taille|Größe|Talla|Taglia|Tamanho|Maat|Rozmiar|サイズ");
const LEN = names("Length|Uzunluk|Longueur|Länge|Largo|Lunghezza|Comprimento|Lengte|Długość|長さ");
const DIM = names("Size|Boyut|Dimensions|Größe|Tamaño|Dimensioni|Tamanho|Formaat|Rozmiar|サイズ");
const COL = names("Colour|Renk|Couleur|Farbe|Color|Colore|Cor|Kleur|Kolor|カラー");
const MET = names("Metal|Metal|Métal|Metall|Metal|Metallo|Metal|Metaal|Metal|金属");
const LET = names("Letter|Harf|Lettre|Buchstabe|Letra|Lettera|Letra|Letter|Litera|文字");
const MON = names("Month|Ay|Mois|Monat|Mes|Mese|Mês|Maand|Miesiąc|月");
const PCS = names("Quantity|Adet|Quantité|Anzahl|Cantidad|Quantità|Quantidade|Aantal|Ilość|数量");
const FRM = names("Frame|Çerçeve|Cadre|Rahmen|Marco|Cornice|Moldura|Lijst|Rama|額縁");
const FRV = ["No frame|Çerçevesiz|Sans cadre|Ohne Rahmen|Sin marco|Senza cornice|Sem moldura|Zonder lijst|Bez ramy|額なし", "Black frame|Siyah çerçeve|Cadre noir|Schwarzer Rahmen|Marco negro|Cornice nera|Moldura preta|Zwarte lijst|Czarna rama|黒の額", "White frame|Beyaz çerçeve|Cadre blanc|Weißer Rahmen|Marco blanco|Cornice bianca|Moldura branca|Witte lijst|Biała rama|白の額", "Wooden frame|Ahşap çerçeve|Cadre en bois|Holzrahmen|Marco de madera|Cornice in legno|Moldura de madeira|Houten lijst|Drewniana rama|木製の額"].map(names);

/** subs: subcategories the list fits best (the listing wizard shows those first). */
export type OptList = { k: string; cats: string[]; subs?: string[]; name: Record<string, string>; values: (lang: string) => string[] };
const tr = (xs: string[]) => (l: string) => xs.map(names).map(x => x[l] ?? x.en);
const fixed = (v: string[]) => () => v;
const fromV = (prefix: string, skip: string[] = []) => (lang: string) => Object.keys(V).filter(k => k.startsWith(prefix) && !skip.includes(k)).map(k => (V[k][lang] ?? V[k].en).split(",").join(" ")).slice(0, 30);
const HOME = ["home", "handmade_art", "textiles", "art", "vintage"];
/** Order = order in the picker; the ones for the listing's category come first. */
export const LISTS: OptList[] = [
  { k: "ringUS", cats: ["jewelry", "wedding"], subs: ["rings", "wjewelry"], name: SIZE, values: fixed(range(3, 13, 0.5).map(x => `US ${x}`)) },
  // Inner circumference in mm: 36.5 at US 0, about 2.55 more per size (EU sizes are the same number).
  { k: "ringBoth", cats: ["jewelry", "wedding"], subs: ["rings", "wjewelry"], name: SIZE, values: fixed(range(3, 13, 0.5).map(x => `US ${x} (${(Math.PI * (11.63 + 0.8128 * Number(x))).toFixed(1)} mm)`)) },
  { k: "ringEU", cats: ["jewelry", "wedding"], subs: ["rings", "wjewelry"], name: SIZE, values: fixed(range(44, 70).map(x => `EU ${x}`)) },
  { k: "ringUK", cats: ["jewelry", "wedding"], subs: ["rings", "wjewelry"], name: SIZE, values: fixed([..."FGHIJKLMNOPQRSTUVWXYZ"].map(x => `UK ${x}`)) },
  { k: "chainCm", cats: ["jewelry"], subs: ["necklaces"], name: LEN, values: fixed(range(35, 80, 5).map(x => `${x} cm`)) },
  { k: "chainIn", cats: ["jewelry"], subs: ["necklaces"], name: LEN, values: fixed(range(14, 32, 2).map(x => `${x} in`)) },
  { k: "wristCm", cats: ["jewelry", "accessories"], subs: ["bracelets", "anklets", "watches"], name: LEN, values: fixed(range(14, 24).map(x => `${x} cm`)) },
  { k: "metals", cats: ["jewelry", "wedding"], name: MET, values: fromV("mt_", ["mt_none"]) },
  { k: "karat", cats: ["jewelry"], name: MET, values: fixed(["9K", "10K", "14K", "18K", "22K", "24K"]) },
  { k: "colours", cats: ["clothing", "bags", "accessories", "home", "textiles", "ceramics", "craft", "toys", "pets", "electronics", "shoes", "kids", "paper", "wedding"], name: COL, values: fromV("c_") },
  { k: "cloth", cats: ["clothing"], name: SIZE, values: fixed(["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"]) },
  { k: "clothEU", cats: ["clothing"], name: SIZE, values: fixed(range(32, 60, 2).map(x => `EU ${x}`)) },
  { k: "clothUS", cats: ["clothing"], name: SIZE, values: fixed(range(0, 24, 2).map(x => `US ${x}`)) },
  { k: "baby", cats: ["kids", "clothing"], subs: ["baby", "kidswear"], name: SIZE, values: fixed(["0-3 M", "3-6 M", "6-9 M", "9-12 M", "12-18 M", "18-24 M"]) },
  { k: "kids", cats: ["kids", "clothing"], subs: ["kclothes", "kidswear"], name: SIZE, values: fixed(["2T", "3T", "4T", "5T", "6", "7", "8", "10", "12", "14", "16"]) },
  { k: "shoeEU", cats: ["shoes", "clothing"], name: SIZE, values: fixed(range(35, 48).map(x => `EU ${x}`)) },
  { k: "shoeUSW", cats: ["shoes"], name: SIZE, values: fixed(range(5, 12, 0.5).map(x => `US ${x}`)) },
  { k: "shoeUSM", cats: ["shoes"], name: SIZE, values: fixed(range(6, 15, 0.5).map(x => `US ${x}`)) },
  { k: "shoeUK", cats: ["shoes"], name: SIZE, values: fixed(range(2, 13).map(x => `UK ${x}`)) },
  { k: "paper", cats: ["paper", ...HOME], subs: ["stationery", "cards", "wall", "printables"], name: DIM, values: fixed(["A6", "A5", "A4", "A3", "A2", "A1", "A0"]) },
  { k: "printCm", cats: HOME, subs: ["wall"], name: DIM, values: fixed(["10 x 15 cm", "13 x 18 cm", "20 x 20 cm", "20 x 25 cm", "20 x 30 cm", "30 x 30 cm", "30 x 40 cm", "40 x 40 cm", "40 x 50 cm", "50 x 50 cm", "50 x 70 cm", "60 x 60 cm", "60 x 90 cm", "70 x 100 cm"]) },
  { k: "printIn", cats: HOME, subs: ["wall"], name: DIM, values: fixed(["4 x 6 in", "5 x 7 in", "8 x 8 in", "8 x 10 in", "8 x 12 in", "10 x 10 in", "11 x 14 in", "12 x 12 in", "12 x 16 in", "16 x 16 in", "16 x 20 in", "18 x 24 in", "20 x 20 in", "24 x 36 in"]) },
  { k: "frame", cats: HOME, subs: ["wall"], name: FRM, values: l => FRV.map(x => x[l] ?? x.en) },
  { k: "cushion", cats: ["home", "textiles"], subs: ["pillows"], name: DIM, values: fixed(["30 x 50 cm", "40 x 40 cm", "45 x 45 cm", "50 x 50 cm", "60 x 60 cm"]) },
  { k: "bed", cats: ["home", "textiles"], subs: ["bedding", "quilts"], name: DIM, values: fixed(["90 x 200 cm", "140 x 200 cm", "160 x 200 cm", "180 x 200 cm", "Twin", "Full", "Queen", "King", "California King"]) },
  { k: "rug", cats: ["home", "textiles"], subs: ["rugs"], name: DIM, values: fixed(["60 x 90 cm", "80 x 150 cm", "120 x 180 cm", "160 x 230 cm", "200 x 300 cm", "240 x 340 cm"]) },
  { k: "mlvol", cats: ["bath", "candles", "ceramics", "home"], subs: ["kitchen", "food", "bathroom"], name: DIM, values: fixed(["10 ml", "30 ml", "50 ml", "100 ml", "200 ml", "250 ml", "300 ml", "500 ml"]) },
  { k: "gram", cats: ["bath", "candles", "craft", "home"], subs: ["food", "beads", "yarn"], name: DIM, values: fixed(["50 g", "100 g", "150 g", "200 g", "250 g", "500 g", "1 kg"]) },
  { k: "scents", cats: ["candles", "bath"], name: names("Scent|Koku|Parfum|Duft|Aroma|Profumo|Aroma|Geur|Zapach|香り"), values: fromV("sc_") },
  { k: "petS", cats: ["pets"], name: SIZE, values: fixed(["XS", "S", "M", "L", "XL", "XXL"]) },
  { k: "pieces", cats: ["paper", "craft", "wedding", "bath", "home", "kids"], name: PCS, values: fixed(["1", "2", "3", "4", "5", "6", "8", "10", "12", "20", "25", "50", "100"]) },
  { k: "letters", cats: ["jewelry", "kids"], name: LET, values: fixed([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"]) },
  { k: "months", cats: ["jewelry"], name: MON, values: l => Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(l, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, i, 15)))) },
  { k: "hatCm", cats: ["accessories", "clothing", "kids"], subs: ["hats"], name: SIZE, values: fixed(range(40, 62).map(x => `${x} cm`)) },
  { k: "belt", cats: ["accessories"], subs: ["belts"], name: LEN, values: fixed(range(70, 130, 5).map(x => `${x} cm`)) },
  { k: "metre", cats: ["craft", "textiles"], subs: ["yarn", "fabric", "sewing"], name: LEN, values: fixed(["0.5 m", "1 m", "2 m", "3 m", "5 m", "10 m", "25 m", "50 m", "100 m"]) },
  { k: "bookFmt", cats: ["books"], subs: ["booksb", "zines"], name: names("Format|Biçim|Format|Format|Formato|Formato|Formato|Formaat|Format|形式"), values: tr(["Paperback|Ciltsiz|Broché|Taschenbuch|Tapa blanda|Brossura|Brochura|Paperback|Miękka oprawa|ペーパーバック", "Hardcover|Ciltli|Relié|Gebunden|Tapa dura|Copertina rigida|Capa dura|Gebonden|Twarda oprawa|ハードカバー", "Signed copy|İmzalı baskı|Exemplaire signé|Signiertes Exemplar|Ejemplar firmado|Copia autografata|Exemplar autografado|Gesigneerd exemplaar|Egzemplarz z autografem|サイン本"]) },
  { k: "media", cats: ["books"], subs: ["vinyl", "films"], name: names("Format|Biçim|Format|Format|Formato|Formato|Formato|Formaat|Format|形式"), values: tr(["CD", "Vinyl LP|Plak (LP)|Vinyle 33 tours|Vinyl-LP|Vinilo LP|Vinile LP|Vinil LP|Vinyl LP|Winyl LP|LPレコード", "Vinyl 7 inch|45'lik plak|Vinyle 45 tours|Vinyl-Single|Vinilo 7 pulgadas|Vinile 45 giri|Vinil 7 polegadas|Vinyl single|Winyl 7 cali|EPレコード", "Cassette|Kaset|Cassette|Kassette|Casete|Musicassetta|Cassete|Cassette|Kaseta|カセット", "DVD", "Blu-ray"]) },
  { k: "age", cats: ["paper", "kids", "wedding"], subs: ["party", "kparty", "cards"], name: names("Age|Yaş|Âge|Alter|Edad|Età|Idade|Leeftijd|Wiek|年齢"), values: fixed(range(1, 18).concat(["21", "30", "40", "50", "60", "70", "80", "90", "100"])) },
  { k: "licence", cats: ["templates", "fonts", "music", "art", "courses", "ebooks"], subs: ["script", "display", "tracks", "samples", "digiprints", "clipart", "brushes", "social", "printables"], name: names("Licence|Lisans|Licence|Lizenz|Licencia|Licenza|Licença|Licentie|Licencja|ライセンス"), values: tr(["Personal use|Kişisel kullanım|Usage personnel|Private Nutzung|Uso personal|Uso personale|Uso pessoal|Persoonlijk gebruik|Użytek osobisty|個人利用", "Commercial use|Ticari kullanım|Usage commercial|Gewerbliche Nutzung|Uso comercial|Uso commerciale|Uso comercial|Commercieel gebruik|Użytek komercyjny|商用利用", "Extended commercial|Geniş ticari kullanım|Commercial étendu|Erweiterte gewerbliche Nutzung|Comercial ampliado|Commerciale esteso|Comercial estendido|Uitgebreid commercieel|Rozszerzony komercyjny|拡張商用"]) },
  { k: "docSize", cats: ["templates", "art"], subs: ["planners", "printables", "cv", "digiprints"], name: DIM, values: fixed(["A4", "A5", "A3", "US Letter", "US Half Letter", "US Legal"]) },
  { k: "giftwrap", cats: ["jewelry", "ceramics", "candles", "textiles", "accessories", "home", "handmade_art", "clothing", "shoes", "bags", "bath", "books", "craft", "paper", "wedding", "kids", "toys", "pets", "electronics", "vintage", "other"], name: names("Gift wrap|Hediye paketi|Emballage cadeau|Geschenkverpackung|Envoltorio de regalo|Confezione regalo|Embrulho para presente|Cadeauverpakking|Opakowanie na prezent|ギフト包装"), values: tr(["No gift wrap|Hediye paketi olmasın|Sans emballage cadeau|Ohne Geschenkverpackung|Sin envoltorio|Senza confezione regalo|Sem embrulho|Zonder cadeauverpakking|Bez opakowania|包装なし", "Gift wrapped|Hediye paketli|Emballé cadeau|Als Geschenk verpackt|Envuelto para regalo|Confezionato regalo|Embrulhado para presente|Als cadeau ingepakt|Zapakowane na prezent|ギフト包装あり"]) },
];
export const listsFor = (cat: string) => [...LISTS.filter(l => l.cats.includes(cat)), ...LISTS.filter(l => !l.cats.includes(cat))];
