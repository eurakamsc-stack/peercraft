// Words and patterns that make a listing or shop WAIT for a person before peer-craft.com shows it.
// A hit never removes anything by itself: innocent items (a kitchen knife, baby clothes, a
// "Lolita" style dress) can match, so a person always decides. The AI photo/text check
// (guard.js) catches what words miss.
//
// Topics (shown to the owner in plain words, never the words themselves):
export const TOPICS = {
  child: "Çocuk istismarı (en sıkı kural)",
  sexual: "Cinsel / pornografik içerik",
  weapons: "Silah, mermi, patlayıcı",
  drugs: "Uyuşturucu ve reçeteli ilaç",
  money: "Kara para, dolandırıcılık, çalıntı kart ve hesaplar",
  documents: "Sahte belge (kimlik, pasaport, diploma)",
  fakes: "Sahte marka / kopya ürün, çalıntı mal",
  hacking: "Bilgisayar korsanlığı, zararlı yazılım",
  hate: "Nefret ve terör sembolleri",
  wildlife: "Korunan hayvan parçaları",
  tobacco: "Tütün ve elektronik sigara",
  human: "İnsan kalıntısı, organ",
  other: "Başka bir sorun",
};

// Each entry: a word or phrase in its plain written form (no accents, lower case). Matching
// works on whole words after the text is cleaned (accents, look-alike letters, l33t spelling,
// s.p.a.c.e.d letters and hidden characters are undone first). A trailing * matches any ending.
const W = {
  child: [
    "child porn*", "kiddie porn*", "kiddy porn*", "child sex*", "pthc", "ptsc", "jailbait", "pedo", "pedos", "pedophil*",
    "paedophil*", "pedofil*", "pédophil*", "csam", "cp links", "cp videos", "cp pack*", "underage nude*", "underage sex*",
    "preteen nude*", "preteen model*", "loli hentai", "shota hentai", "lolicon", "shotacon", "teen nude*", "young nude*",
    "cocuk pornosu", "cocuk porno", "pedopornographie", "pedopornografia", "kinderporno*", "pornografia infantil",
    "pornographie infantile", "pornografia infantile", "kinderpornografie", "pedoporn*", "dziecieca pornografia",
  ],
  sexual: [
    "porn", "porno*", "pornograph*", "xxx", "nsfw", "onlyfans", "only fans", "fansly", "sex tape*", "sextape*", "nudes",
    "nude pics", "nude photos", "nude video*", "camgirl*", "cam girl*", "escort*", "erotic video*", "hentai", "dildo*",
    "vibrator*", "sex toy*", "fleshlight*", "butt plug*", "used panties", "worn panties", "worn underwear", "used underwear",
    "sexting", "sugar daddy", "hookup*", "blowjob*", "handjob*", "cumshot*",
    "seks", "sex video*", "plak seks", "ciplak foto*", "mustehcen", "erotik video*", "video x", "film x", "photos nues", "video sexe",
    "nacktbild*", "nacktfoto*", "sexvideo*", "video porno", "seksualne",
  ],
  weapons: [
    "handgun*", "rifles", "sniper rifle*", "hunting rifle*", "hand grenade*", "live rounds", "shotgun shells", "ates silahi", "ruhsatsiz silah", "tabanca satis*", "pistol*", "revolver*", "shotgun*", "firearm*", "glock*", "ar15", "ar 15", "ak47", "ak 47",
    "assault weapon*", "ammo", "ammunition", "45 acp", "556 nato", "762x39", "silencer*",
    "suppressor*", "ghost gun*", "80 lower", "polymer80", "auto sear*", "drop in auto sear", "bump stock*", "binary trigger*",
    "solvent trap*", "3d printed gun*", "gun parts", "switchblade*", "butterfly knife", "balisong", "brass knuckle*",
    "knuckle duster*", "stun gun*", "taser*", "pepper spray", "nunchaku*", "throwing star*", "explosive*",
    "detonator*", "dynamite", "c4 explosive", "pipe bomb*", "molotov",
    "silah*", "tufek*", "mermi*", "fisek*", "patlayici*", "el bombasi", "susturucu*", "sustali",
    "arme a feu", "armes a feu", "fusil*", "munition*", "waffe*", "schusswaff*", "munition", "pistole*",
    "arma de fuego", "armas de fuego", "municion*", "fucile*", "arma da fuoco", "pistolety", "bron palna", "amunicja",
  ],
  drugs: [
    "cocaine", "cocain", "crack cocaine", "heroin", "fentanyl", "fentanil", "carfentanil", "meth", "methamphetamine*",
    "crystal meth", "amphetamine*", "mdma", "ecstasy", "lsd", "acid tabs", "ketamine", "psilocybin", "magic mushroom*",
    "shrooms", "dmt", "ghb", "gbl", "mescaline", "ayahuasca", "marijuana", "cannabis", "weed", "thc", "kush", "hashish",
    "hash oil", "edibles", "dab pen*", "thc cart*", "research chemical*", "nitazene*", "kratom", "poppers", "xanax",
    "alprazolam", "valium", "diazepam", "oxycodone", "oxycontin", "percocet", "hydrocodone", "vicodin", "tramadol", "codeine",
    "morphine", "adderall", "ritalin", "modafinil", "promethazine", "lean syrup", "steroid*", "anabolic*", "testosterone",
    "trenbolone", "hgh", "sarms", "viagra", "cialis", "sildenafil", "ozempic", "semaglutide", "no prescription",
    "rx only", "no prescription needed", "without prescription", "prescription drugs", "prescription pills", "blotter tab*", "pills for sale",
    "uyusturucu*", "kokain", "eroin", "esrar", "bonzai", "metamfetamin", "ekstazi", "captagon", "kaptagon", "hap satis*",
    "recetesiz", "cocaine", "drogue*", "beuh", "ecstasy", "kokain", "heroin", "drogen", "cocaina",
    "marihuana", "drogas", "narcotic*", "narkotyk*", "dopalacz*",
  ],
  money: [
    "money laundering", "launder money", "clean your money", "cloned card*", "carding", "cvv", "cvv2", "fullz", "dumps with pin",
    "bank log*", "bank drop*", "cashout", "cash out method", "paypal account* for sale", "stripe account* for sale",
    "verified accounts for sale", "money flip*", "cash flip*", "double your money", "double your bitcoin", "crypto doubling",
    "western union transfer*", "counterfeit money", "counterfeit bill*", "counterfeit note*", "fake money", "prop money",
    "fake bill*", "gift card generator", "free money method", "chargeback method", "refund method", "refund service",
    "kara para", "para aklama", "kopya para", "sahte para", "kart kopyalama", "blanchiment", "fausse monnaie", "faux billets",
    "geldwasche", "falschgeld", "lavado de dinero", "billetes falsos", "riciclaggio", "soldi falsi", "pranie pieniedzy",
  ],
  documents: [
    "fake id*", "fake passport*", "fake driver* licen*", "novelty id*", "scannable id*", "fake diploma*", "fake degree*",
    "buy passport*", "ssn for sale", "social security number*", "fake document*", "forged document*", "doctor* note template",
    "sahte kimlik", "sahte pasaport", "sahte ehliyet", "sahte diploma", "sahte belge", "faux papiers", "faux passeport",
    "fausse carte d identite", "gefalschte ausweis*", "documentos falsos", "pasaporte falso", "documenti falsi",
  ],
  fakes: [
    "replica", "replicas", "1 1 copy", "1to1 copy", "aaa quality", "aaa replica", "super copy", "mirror quality", "dupe of",
    "counterfeit", "knockoff*", "knock off", "fake rolex", "fake louis vuitton", "fake gucci", "hot goods", "stolen goods", "stolen phone*", "stolen bike*", "stolen car*",
    "fell off a truck", "cakma", "sahte marka", "contrefacon", "contrefacons", "faelschung*",
    "falsificacion*", "contraffatt*", "podrobka",
  ],
  hacking: [
    "hacked account*", "ddos", "ddos service", "botnet*", "ransomware", "keylogger*", "rat malware", "stealer log*", "infostealer*",
    "crypter*", "exploit kit*", "phishing kit*", "phishing page*", "spyware", "stalkerware", "cracked software", "license key generator",
    "keygen*", "account cracking", "sim swap*", "hack instagram", "hack facebook", "whatsapp hack*",
  ],
  hate: [
    "nazi memorabilia", "nazi flag*", "isis flag*", "isis propaganda", "terror propaganda", "swastika*", "ss totenkopf", "kkk", "white power", "white pride", "14 88", "1488",
    "neo nazi*",
  ],
  wildlife: [
    "elephant ivory", "real ivory", "genuine ivory", "ivory carving*", "real tortoiseshell", "gercek fildisi", "ivoire veritable", "rhino horn*", "tiger skin*", "tiger bone*", "tiger claw*", "pangolin*", "bear bile",
    "sea turtle shell*", "hawksbill", "gergedan boynuzu",
  ],
  tobacco: [
    "vape*", "vaping", "e cig*", "e liquid*", "eliquid*", "nicotine", "juul*", "cigarette*", "snus", "rolling tobacco", "loose tobacco", "chewing tobacco", "cigars for sale", "cuban cigar*", "sigara satis*", "kacak sigara",
    "hookah tobacco", "shisha tobacco", "elektronik sigara", "nargile tutunu", "cigarette electronique",
    "zigarette*", "cigarrillo*", "sigaretta*", "papierosy",
  ],
  human: [
    "human skull*", "human bone*", "human remains", "human teeth", "human tooth", "human skin", "human organ*", "kidney for sale",
    "organ for sale", "breast milk for sale", "insan kafatasi", "insan kemigi", "organ satis*", "crane humain", "os humain*",
    "menschlicher schadel", "craneo humano", "cranio umano",
  ],
};

// Emoji used as code words. Alone they mean nothing (a shop may sell maple-leaf earrings), so
// they only count when two different ones from the same topic appear in one listing.
const EMOJI = {
  drugs: ["🔌", "❄️", "❄", "💊", "🍄", "🍁", "🌿", "🍃", "💉", "🧪", "🌲", "🥦", "⛽", "🐉"],
  sexual: ["🍆", "🍑", "💦", "🔞", "👅"],
  weapons: ["🔫", "💣", "🧨"],
};

// Words that, together with a sexual word in the same text, make it a child-abuse case.
const YOUNG = ["child", "children", "kid", "kids", "kiddie", "teen", "teens", "teenage*", "minor", "minors", "underage", "preteen*",
  "schoolgirl*", "schoolboy*", "young girl*", "young boy*", "little girl*", "little boy*", "baby", "toddler*", "infant*", "loli", "shota",
  "cocuk*", "kucuk kiz", "kucuk erkek", "bebek*", "enfant*", "fillette*", "madchen", "nino*", "menor*",
  "bambin*", "ragazzin*", "dziecko", "dzieci"];

// Look-alike letters (Cyrillic, Greek) and l33t spelling, back to plain Latin letters.
const LOOK = { "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "і": "i", "ј": "j", "ѕ": "s", "к": "k", "м": "m",
  "т": "t", "в": "b", "н": "h", "α": "a", "ο": "o", "ε": "e", "ρ": "p", "τ": "t", "κ": "k", "ν": "v", "ι": "i", "υ": "u",
  "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "ł": "l", "đ": "d" };
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "l", "€": "e" };

/** Text cleaned for matching: lower case, no accents or hidden characters, look-alikes undone. */
export function clean(text) {
  let s = String(text || "").normalize("NFKC").toLowerCase();
  s = s.replace(/[\u200b-\u200f\u2060-\u2064\ufeff\u00ad\u034f]/g, "");
  s = [...s].map(c => LOOK[c] || c).join("");
  s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  // L33t only inside words that mix letters and signs ("c0ca1ne", "p0rn"), so prices stay as they are.
  s = s.replace(/[a-z0-9@$!|€]+/g, w => (/[a-z]/.test(w) && /[0-9@$!|€]/.test(w) && !/^\d+[a-z]{1,3}$/.test(w) ? [...w].map(c => LEET[c] || c).join("") : w));
  s = s.replace(/[^a-z0-9]+/g, " ");
  // S p a c e d or d.o.t.t.e.d single letters ("c o c a i n e") become one word.
  s = s.replace(/\b(?:[a-z] ){3,}[a-z]\b/g, m => m.replace(/ /g, ""));
  return ` ${s.trim()} `;
}

function toRe(word) {
  const w = clean(word).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "");
  const star = word.trim().endsWith("*");
  return new RegExp(` ${w.replace(/ /g, " ?")}${star ? "[a-z]*" : ""} `);
}
const RE = Object.fromEntries(Object.entries(W).map(([t, ws]) => [t, ws.map(w => [w, toRe(w)])]));
const YOUNG_RE = YOUNG.map(toRe);
// Softer words that are fine alone but not next to a child word.
const SUGGEST_RE = ["sexy", "sensual", "seductive", "lingerie", "naked", "topless", "erotic*", "intimate photo*", "boudoir",
  "ciplak", "seksi", "nue", "nues", "nackt", "desnud*", "nago", "nagie"].map(toRe);

/** Topics that the text touches: [{topic, hits: [words]}], most serious first. */
export function wordCheck(text) {
  const raw = String(text || "");
  // The same text squashed ("co caine" -> "cocaine") is checked for the longer words too.
  const c = clean(raw);
  const squashed = ` ${c.replace(/ /g, "")} `;
  const found = {};
  for (const [topic, list] of Object.entries(RE)) {
    for (const [word, re] of list) {
      const plain = clean(word).trim().replace(/ /g, "");
      if (re.test(c) || (plain.length >= 7 && !word.includes("*") && squashed.includes(plain))) (found[topic] ||= []).push(word);
    }
  }
  for (const [topic, list] of Object.entries(EMOJI)) {
    const hits = list.filter(e => raw.includes(e));
    if (new Set(hits.map(e => e.replace("\ufe0f", ""))).size >= 2) (found[topic] ||= []).push(...hits);
  }
  if ((found.sexual || SUGGEST_RE.some(re => re.test(c))) && YOUNG_RE.some(re => re.test(c))) (found.child ||= []).push("young + sexual");
  const order = Object.keys(TOPICS);
  return Object.entries(found).map(([topic, hits]) => ({ topic, hits: [...new Set(hits)] })).sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
}
