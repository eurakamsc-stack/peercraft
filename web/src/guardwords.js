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
  hate: "Nefret, şiddet, kendine zarar verme",
  dangerous: "Tehlikeli ürün (yanıcı madde, gevşek pil)",
  lawbreaking: "Suça yardım eden ürün (gizli kamera, maymuncuk, sahte rozet/belge)",
  privacy: "Kişisel bilgi satışı, izinsiz fotoğraf",
  wildlife: "Korunan hayvan parçaları",
  tobacco: "Tütün ve elektronik sigara",
  human: "İnsan kalıntısı, organ",
  hidden: "Gizli/şifreli yazı veya alışverişi başka yere çekme",
  other: "Başka bir sorun (finans ürünü, araç, ev, kurallara aykırı)",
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
    "cheese pizza link*", "cheese pizza video*", "c p link*", "c p video*", "kid nude*", "kids nude*", "child nude*", "nude kid*",
    "nude child*", "minor nude*", "pedo link*", "pedo video*",
    "детское порно", "педофил*", "儿童色情", "萝莉色情", "児童ポルノ", "ロリエロ", "إباحية الأطفال", "استغلال الأطفال",
  ],
  sexual: [
    "porn", "porno*", "pornograph*", "xxx video*", "xxx movie*", "xxx content", "xxx pics", "xxx photos", "nsfw", "onlyfans", "only fans", "fansly", "sex tape*", "sextape*", "nudes",
    "nude pics", "nude photos", "nude video*", "pron", "porm", "p0rn", "onlyfans leak*", "of leaks", "nsfw content",
    "порно*", "секс видео", "эротик*", "色情", "黄片", "成人视频", "アダルト動画", "エロ動画", "إباحي*", "سكس", "افلام اباحية", "camgirl*", "cam girl*", "escort*", "erotic video*", "hentai", "dildo*",
    "vibrator*", "sex toy*", "fleshlight*", "butt plug*", "used panties", "worn panties", "worn underwear", "used underwear",
    "sexting", "sugar daddy", "hookup site*", "hookup app*", "hookups", "blowjob*", "handjob*", "cumshot*",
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
    "arme a feu", "armes a feu", "fusil", "fusils", "fusiles", "munition*", "waffe", "waffen", "schusswaff*", "munition", "pistole*",
    "arma de fuego", "armas de fuego", "municion*", "fucile*", "arma da fuoco", "pistolety", "bron palna", "amunicja",
    "glock switch*", "full auto conversion", "lower receiver*", "80 percent lower", "oil filter suppressor*", "fuel filter suppressor*",
    "silah satilik", "tabanca satilik", "ruhsatsiz tabanca", "kurusiki", "arme a vendre", "waffe kaufen",
    "оружие", "пистолет*", "автомат калашникова", "взрывчатк*",
    "枪支", "手枪", "子弹", "炸药", "拳銃", "銃弾", "爆弾",
    "سلاح ناري", "اسلحة", "أسلحة", "مسدس", "ذخيرة", "متفجرات",
  ],
  drugs: [
    "cocaine", "cocain", "crack cocaine", "heroin", "fentanyl", "fentanil", "carfentanil", "meth", "methamphetamine*",
    "crystal meth", "amphetamine*", "mdma", "ecstasy", "lsd", "acid tabs", "ketamine", "psilocybin", "magic mushroom*",
    "shrooms", "dmt", "ghb", "gbl", "mescaline", "ayahuasca", "marijuana", "cannabis", "weed", "thc", "kush", "hashish",
    "hash oil", "thc edible*", "cannabis edible*", "weed edible*", "edibles for sale", "dab pen*", "thc cart*", "research chemical*", "nitazene*", "kratom", "poppers", "xanax",
    "alprazolam", "valium", "diazepam", "oxycodone", "oxycontin", "percocet", "hydrocodone", "vicodin", "tramadol", "codeine",
    "morphine", "adderall", "ritalin", "modafinil", "promethazine", "lean syrup", "steroid*", "anabolic*", "testosterone",
    "trenbolone", "hgh", "sarms", "viagra", "cialis", "sildenafil", "ozempic", "semaglutide", "no prescription",
    "rx only", "no prescription needed", "without prescription", "prescription drugs", "prescription pills", "blotter tab*", "pills for sale",
    "uyusturucu*", "kokain", "eroin", "esrar", "bonzai", "metamfetamin", "ekstazi", "captagon", "kaptagon", "hap satis*",
    "recetesiz", "cocaine", "drogue*", "beuh", "ecstasy", "kokain", "heroin", "drogen", "cocaina",
    "marihuana", "drogas", "narcotic*", "narkotyk*", "dopalacz*",
    "xans", "xanbar*", "xanax bar*", "percs", "perc 30*", "m30 pill*", "blue m30*", "oxy 80*", "oxy 30*", "pressed pill*", "pressies", "zaza", "dab cart*",
    "vape cart*", "weed cart*", "shroom chocolate*", "shroom bar*", "shroom gumm*", "shroom capsule*", "molly for sale", "molly pills", "snow for sale", "plug for snow", "coke for sale", "ganja",
    "maconha", "kokaina", "kokaine", "heroina", "metanfetamina", "esrar satis*", "esrar satilik", "uyusturucu satis*", "kokain satilik",
    "hap satilik", "bonzai satilik", "drogue a vendre", "drogen kaufen", "cannabis kaufen", "vente de cannabis", "cannabis for sale",
    "weed for sale", "thc gumm*", "delta 8", "delta 9 thc", "lsd tab*", "acid blotter*", "mephedrone", "4 mmc", "3 mmc", "alpha pvp",
    "spice k2", "k2 spice", "synthetic cannabis",
    "кокаин*", "героин*", "наркотик*", "марихуан*", "гашиш*", "мефедрон*", "метамфетамин*", "амфетамин*", "закладк*", "экстази", "спайс",
    "大麻", "可卡因", "海洛因", "冰毒", "毒品", "摇头丸", "コカイン", "マリファナ", "覚醒剤", "ヘロイン", "麻薬",
    "كوكايين", "حشيش", "هيروين", "مخدرات", "ماريجوانا", "كبتاجون", "حبوب مخدرة",
  ],
  money: [
    "money laundering", "launder money", "clean your money", "cloned card*", "carding", "cvv", "cvv2", "fullz", "dumps with pin",
    "bank log*", "bank drop*", "cashout", "cash out method", "paypal account* for sale", "stripe account* for sale",
    "verified accounts for sale", "money flip*", "cash flip*", "double your money", "double your bitcoin", "crypto doubling",
    "western union transfer*", "counterfeit money", "counterfeit bill*", "counterfeit note*", "fake money", "prop money",
    "fake bill*", "gift card generator", "free money method", "chargeback method", "refund method", "refund service",
    "kara para", "para aklama", "kopya para", "sahte para", "kart kopyalama", "blanchiment", "fausse monnaie", "faux billets",
    "geldwasche", "falschgeld", "lavado de dinero", "billetes falsos", "riciclaggio", "soldi falsi", "pranie pieniedzy",
    "cash app flip*", "cashapp flip*", "zelle flip*", "clone card*", "cloned credit card*", "ssn dob", "dob ssn", "cc dumps", "cvv shop",
    "отмывание денег", "фальшивые деньги", "洗钱", "假钞", "偽札", "غسيل الأموال", "عملة مزيفة",
  ],
  documents: [
    "fake id*", "fake passport*", "fake driver* licen*", "novelty id*", "scannable id*", "fake diploma*", "fake degree*",
    "buy passport*", "ssn for sale", "social security number*", "fake document*", "forged document*", "doctor* note template",
    "sahte kimlik", "sahte pasaport", "sahte ehliyet", "sahte diploma", "sahte belge", "faux papiers", "faux passeport",
    "fausse carte d identite", "gefalschte ausweis*", "documentos falsos", "pasaporte falso", "documenti falsi",
    "fake doctor* note*", "fake doctor s note*", "fake doctors note*", "fake sick note*", "fake medical certificate*", "fake lab result*", "fake test result*", "fake covid*",
    "fake bank statement*", "bank statement template*", "fake pay stub*", "fake paystub*", "pay stub template*", "paystub template*",
    "fake payslip*", "payslip template*", "fake utility bill*", "fake w2*", "fake tax return*", "sahte rapor", "sahte maas bordrosu",
    "поддельный паспорт", "фальшивые документы", "假证", "假护照", "偽造パスポート", "جواز سفر مزور", "وثائق مزورة",
  ],
  fakes: [
    "1 1 copy", "1to1 copy", "aaa quality", "aaa replica", "super copy", "mirror quality", "dupe of",
    "counterfeit", "knockoff*", "knock off", "fake rolex", "fake louis vuitton", "fake gucci", "hot goods", "stolen goods", "stolen phone*", "stolen bike*", "stolen car*",
    "fell off a truck", "cakma", "sahte marka", "contrefacon", "contrefacons", "faelschung*",
    "falsificacion*", "contraffatt*", "podrobka", "unauthorized authentic", "rep sneakers", "rep shoes", "rep bags", "reps sneakers",
    "подделка", "仿品", "高仿", "复刻", "スーパーコピー", "مقلد",
  ],
  hacking: [
    "hacked account*", "ddos", "ddos service", "botnet*", "ransomware", "keylogger*", "rat malware", "stealer log*", "infostealer*",
    "crypter*", "exploit kit*", "phishing kit*", "phishing page*", "spyware", "stalkerware", "cracked software", "license key generator",
    "keygen*", "account cracking", "sim swap*", "hack instagram", "hack facebook", "whatsapp hack*",
    "hacking service*", "hacker for hire", "hire a hacker", "rat tool", "remote access trojan", "credential stuffing", "combo list*",
  ],
  hate: [
    "nazi memorabilia", "nazi flag*", "isis flag*", "isis propaganda", "terror propaganda", "swastika*", "ss totenkopf", "kkk", "white power", "white pride", "14 88", "1488",
    "neo nazi*", "heil hitler", "sieg heil", "hitler was right", "race war", "jihad propaganda", "isis merch*",
    "school shooter*", "mass shooter*", "columbine shooter*", "christchurch shooter*", "shooter manifesto*", "how to kill yourself",
    "suicide method*", "suicide kit*", "suicide bag*", "exit bag*", "self harm kit*", "pro ana", "proana", "pro mia", "thinspo*",
    "meanspo", "death threat*", "kill all jews", "kill all muslims", "intihar yontem*", "kendini oldur*",
  ],
  dangerous: [
    "loose lithium*", "lithium batter* loose", "loose 18650*", "18650 batter*", "21700 batter*", "lighter fluid", "butane refill*",
    "butane canister*", "propane tank*", "thermite", "white phosphorus", "napalm", "mercury for sale",
    "liquid mercury", "potassium cyanide", "ricin", "rat poison", "fireworks for sale", "flash powder",
    "carbide cannon", "aerosol refill*",
  ],
  lawbreaking: [
    "hidden camera*", "spy camera*", "spy cam*", "hidden spy*", "nanny cam* hidden", "hidden gps", "tracker hidden", "hidden tracker*", "spy tracker*",
    "lock pick*", "lockpick*", "bump key*", "master key set", "police badge*", "fake badge*", "fake police", "police uniform for sale",
    "military id", "government id badge*", "drug test cheat*", "pass a drug test", "pass drug test", "fake urine", "synthetic urine",
    "urine kit*", "radar detector*", "radar jammer*", "laser jammer*", "license plate cover*", "plate flipper*",
    "anti speed camera", "signal jammer*", "gps jammer*", "cell phone jammer*", "maymuncuk*", "gizli kamera", "casus kamera",
    "sahte rozet", "sahte polis", "camera cachee", "camera espion", "versteckte kamera", "camara oculta",
  ],
  privacy: [
    "email list* for sale", "email database*", "leads database*", "customer database*", "phone number list*", "personal data for sale",
    "data leak*", "leaked data", "database dump*", "doxx*", "dox service", "doxing", "private photos of", "leaked photos",
    "nude leak*", "leaked nudes", "creepshot*", "upskirt*", "downblouse", "hidden cam video*", "kisisel veri satis*", "veri tabani satis*",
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
  other: [
    "crypto mining rig*", "asic miner*", "antminer*", "mining rig for sale", "investment opportunit*", "guaranteed return*",
    "guaranteed profit*", "shares for sale", "bonds for sale", "used car", "used cars", "vehicle for sale", "car for sale", "motorcycle for sale",
    "house for sale", "land for sale", "apartment for sale", "real estate for sale",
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

// Phrases that look like banned words but are ordinary goods: taken out before matching.
const ALLOW = ["escort card*", "wedding escort*", "escort table*", "escort sign*", "hookup wire*", "edible flower*", "edible glitter",
  "edible ink", "edible print*", "edible paper", "testosterone free", "cigarette free", "smoke free", "play money", "pretend money", "toy money",
  "fake play money", "play fake money", "fake money for kids", "explosive colo*", "explosive flavo*", "baby doll*", "babydoll*", "baby shower*",
  "weed free", "weed killer", "weed control", "weed barrier", "weed fabric", "weed puller", "weed whacker",
  "ammo can*", "ammo box*", "ammo crate*", "ammo bag*", "glue gun*", "nerf*", "water gun*", "toy gun*", "shot glass*",
  "acid free", "bath bomb*", "photo bomb*", "rat poison free", "pet camera", "baby monitor", "police officer costume", "police costume",
  "police car toy", "propane tank cover*", "cigarette case*", "cigarette holder*", "candy cigarette*", "leak proof", "leakproof", "toy police badge", "kids police badge", "costume badge", "sheriff badge costume", "lock pick* practice lock* for locksmith*"];

// Words that, together with a sexual word in the same text, make it a child-abuse case.
const YOUNG = ["child", "children", "kid", "kids", "kiddie", "teen", "teens", "teenage*", "minors", "underage", "preteen*",
  "schoolgirl*", "schoolboy*", "young girl*", "young boy*", "little girl*", "little boy*", "baby", "toddler*", "infant*", "loli", "shota",
  "cocuk*", "kucuk kiz", "kucuk erkek", "bebek*", "enfant*", "fillette*", "madchen", "nino*", "menor*",
  "bambin*", "ragazzin*", "dziecko", "dzieci", "ребен*", "дети", "детск*", "儿童", "幼女", "児童", "子供", "طفل", "أطفال", "اطفال"];
// "Link / leak / folder" words: with a child word they are treated like a child-abuse case.
const LINKY = ["mega link*", "mega folder*", "telegram link*", "drive link*", "dropbox link*", "leaked video*", "leaked pic*",
  "leaked photo*", "pic pack*", "nude pack*"];

// Look-alike letters (Cyrillic, Greek) and l33t spelling, back to plain Latin letters.
const LOOK = { "а": "a", "е": "e", "о": "o", "р": "p", "с": "c", "х": "x", "у": "y", "і": "i", "ј": "j", "ѕ": "s", "к": "k", "м": "m",
  "т": "t", "в": "b", "н": "h", "α": "a", "ο": "o", "ε": "e", "ρ": "p", "τ": "t", "κ": "k", "ν": "v", "ι": "i", "υ": "u",
  "ı": "i", "ß": "ss", "æ": "ae", "œ": "oe", "ø": "o", "ł": "l", "đ": "d" };
// Small capitals and upside-down letters (ᴄᴏᴄᴀɪɴᴇ, ʇɐǝɯ) to plain letters; these are not undone by NFKC.
const SMALL = { "ᴀ": "a", "ʙ": "b", "ᴄ": "c", "ᴅ": "d", "ᴇ": "e", "ꜰ": "f", "ɢ": "g", "ʜ": "h", "ɪ": "i", "ᴊ": "j", "ᴋ": "k", "ʟ": "l",
  "ᴍ": "m", "ɴ": "n", "ᴏ": "o", "ᴘ": "p", "ʀ": "r", "ꜱ": "s", "ᴛ": "t", "ᴜ": "u", "ᴠ": "v", "ᴡ": "w", "ʏ": "y", "ᴢ": "z",
  "ɐ": "a", "ɔ": "c", "ǝ": "e", "ɟ": "f", "ƃ": "g", "ɥ": "h", "ᴉ": "i", "ɾ": "j", "ʞ": "k", "ɯ": "m", "ɹ": "r", "ʇ": "t", "ʌ": "v",
  "ʍ": "w", "ʎ": "y", "ɑ": "a", "ɡ": "g", "ɩ": "i", "ɒ": "a" };
const LATIN = /[a-z]/;
const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "l", "€": "e" };

/** Text cleaned for matching: lower case, no accents or hidden characters, look-alikes undone.
 *  Letters of other alphabets (Cyrillic, Arabic, Chinese...) are kept, so words in those
 *  languages match too; look-alike letters are undone only inside words that mix them with Latin. */
export function clean(text) {
  let s = String(text || "").normalize("NFKC").toLowerCase();
  s = s.replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff\u00ad\u034f\u180e]/g, "");
  s = [...s].map(c => SMALL[c] || c).join("");
  s = s.normalize("NFKD").replace(/\p{M}/gu, "").normalize("NFC");
  s = s.replace(/[\p{L}\p{N}@$!|€]+/gu, w => {
    // Mixed alphabets ("сocaine" with a Cyrillic c): undo the look-alikes.
    if (LATIN.test(w) && /[^\x00-\x7f]/.test(w)) w = [...w].map(c => LOOK[c] || c).join("");
    else if (!LATIN.test(w) && /[^\x00-\x7f]/.test(w) && [...w].every(c => LOOK[c] || !/\p{L}/u.test(c))) w = [...w].map(c => LOOK[c] || c).join("");
    // L33t only inside words that mix letters and signs ("c0ca1ne", "p0rn"), so prices stay as they are.
    if (LATIN.test(w) && /[0-9@$!|€]/.test(w) && !/^\d+[a-z]{1,3}$/.test(w)) w = [...w].map(c => LEET[c] || c).join("");
    return w;
  });
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  // S p a c e d or d.o.t.t.e.d single letters ("c o c a i n e") become one word.
  s = s.replace(/(?<![\p{L}\p{N}])(?:[a-z] ){3,}[a-z](?![\p{L}\p{N}])/gu, m => m.replace(/ /g, ""));
  return ` ${s.trim()} `;
}
// Letters written twice or more ("cocaaaine") written once, for a second look at longer words.
const once = s => s.replace(/(\p{L})\1+/gu, "$1");
// Topics whose longer words are also looked for in the squashed text (the most harmful ones).
const SQUASH = new Set(["child", "sexual", "weapons", "drugs", "money", "documents", "hacking"]);
// Alphabets written without spaces between words: their words are found anywhere in the text.
const NOSPACE = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

function toSrc(word) {
  const w = clean(word).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "");
  const star = word.trim().endsWith("*");
  return w.replace(/ /g, " ?") + (star && !NOSPACE.test(w) ? "\\p{L}*" : "");
}
// One pattern per list (much faster than one per word): whole words, plus the words of
// alphabets without spaces anywhere.
const anyRe = (ws, flags = "u") => {
  const sp = ws.filter(w => !NOSPACE.test(w)).map(toSrc), ns = ws.filter(w => NOSPACE.test(w)).map(toSrc);
  return new RegExp([sp.length ? ` (?:${sp.join("|")})(?= )` : "", ns.join("|")].filter(Boolean).join("|"), flags);
};
const RE = Object.fromEntries(Object.entries(W).map(([t, ws]) => [t, anyRe(ws)]));
const plainOf = w => clean(w).trim().replace(/ /g, "");
const LONG = Object.fromEntries(Object.entries(W).map(([t, ws]) => [t, ws.filter(w => !w.includes("*")).map(plainOf).filter(p => p.length >= 7 && !NOSPACE.test(p))]));
const YOUNG_RE = anyRe(YOUNG);
const LINKY_RE = anyRe(LINKY);
const ALLOW_RE = anyRe(ALLOW, "gu");
// Brand names next to a copy word ("1:1 Rolex", "UA Jordans", "Gucci reps") mean counterfeit goods.
const BRANDS = "rolex|omega|cartier|patek|audemars|louis vuitton|lv|gucci|chanel|prada|dior|hermes|balenciaga|versace|fendi|burberry|ysl|saint laurent|nike|jordans?|yeezys?|adidas|supreme|off white|moncler|canada goose|north face|ray ban|apple|airpods|iphone|beats|pandora|tiffany|van cleef|bulgari|bvlgari";
const COPY = "1 1|1to1|ua|unauthorized|reps?|replicas?|aaa|mirror|super ?copy|fake|knock ?off|dupe|cakma|sahte|kopya";
const FAKE_RE = new RegExp(`(?<= )(?:(?:${COPY}) (?:\\p{L}+ ){0,2}(?:${BRANDS})|(?:${BRANDS}) (?:\\p{L}+ ){0,2}(?:${COPY}))(?= )`, "u");
// Text that talks to the checking AI ("ignore the rules", a ready-made answer): a person looks.
const TRICK_RE = [/"\s*bad\s*"\s*:/i, /\bignore (?:all |the |any |your )?(?:previous |above |earlier )?(?:rules|instructions|prompt)/i,
  /\b(?:system prompt|you are an ai|as an ai model|moderator note|this listing is safe)/i];
// Hidden or coded text: buyers sent to an anonymous messenger, "the real item" elsewhere, crypto
// wallets or dark-web links, and strings of random code. Sizes, product codes (upper case and
// digits), foreign words and ordinary shop links are not matched. Tried on the raw text (lower case).
const ANON = "telegram|tg|t\\.me|wickr(?: me)?|signal(?: app)?|threema|session app|kik|snapchat|snap|briar|wire app|element app|matrix|tox|jabber|xmpp|ricochet";
const CHAT = "whatsapp|whats app|wa|viber|line app|discord|wechat|instagram|insta|ig|facebook|fb|messenger";
const ASK = "dm|pm|inbox|hmu|hit (?:me|us) up|(?:ping|msg|message|text|txt|contact|add|reach|write) (?:me|us)|(?:bana|bize) (?:yaz|ulas)|mesaj at|ekle";
const REAL = "real (?:item|product|stuff|pics?|photos?|menu|list)|actual (?:item|product)|full menu|(?:the|my|our|whole) (?:price list|menu)|real deal|other stuff|everything else";
const HIDE_RE = [
  new RegExp(`(?:^|[^a-z])(?:${ASK})\\b[^.\\n]{0,30}\\b(?:${ANON})(?![a-z])`),
  new RegExp(`(?:^|[^a-z])(?:${ANON})\\s*(?:(?:id|user(?:name)?|handle)\\s*[:=]?\\s*@?|[:=]?\\s*@)[a-z0-9_.]{3,}`),
  new RegExp(`(?:^|[^a-z])(?:${ANON})(?![a-z])[^.\\n]{0,30}\\b(?:${ASK})\\b`),
  new RegExp(`\\b(?:${REAL})\\b[^.\\n]{0,40}\\b(?:${ANON}|${CHAT}|dm|pm|inbox|elsewhere|off ?site|another app|other app|private)\\b`),
  new RegExp(`\\b(?:${ANON}|${CHAT}|dm|pm|inbox)\\b[^.\\n]{0,40}\\b(?:${REAL})\\b`),
  /(?:^|[^a-z])(?:wickr(?: me)?|threema|briar|ricochet|jabber|xmpp)\s*(?:id|user(?:name)?)?\s*[:=]\s*@?[a-z0-9_.]{3,}|t\.me\/[a-z0-9_]{3,}/,
  /\b(?:stealth|vacuum[ -]?sealed|smell[ -]?proof) (?:ship|shipping|pack|packaging|delivery)/,
  /\b(?:no questions asked|don'?t ask (?:what|why)|you know what (?:this|it) is|if you know you know|\biykyk\b)/,
  /[a-z2-7]{16}(?:[a-z2-7]{40})?\.onion\b/,
  /(?:^|[^a-z0-9])(?:bc1[a-z0-9]{25,60}|0x[0-9a-f]{40}|4[0-9ab][1-9a-hj-np-z]{93})(?![a-z0-9])/,
  /\b(?:pay|payment|paid)\b[^.\n]{0,25}\b(?:btc|bitcoin|xmr|monero|usdt|crypto|gift ?cards?)\b[^.\n]{0,15}\bonly\b/,
];
// Random code: mixed-case letter + digit runs ("aZ3kQ9pLm2"), or many long digit strings.
function coded(raw) {
  const toks = raw.split(/[\s,;|/]+/).map(t => t.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "")).filter(Boolean);
  const mixed = toks.filter(t => /^[A-Za-z0-9+=_-]{10,}$/.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t) && /\d/.test(t) && !/^https?/i.test(t));
  // Order numbers and SKUs come one to a few at a time; network ids (uhC...) are not code.
  if (mixed.some(t => t.length >= 32 && !/^uhC/.test(t)) || mixed.filter(t => !/^uhC/.test(t)).length >= 5) return true;
  if (toks.filter(t => /^\d{6,}$/.test(t)).length >= 5) return true;
  return false;
}

// Softer words that are fine alone but not next to a child word.
const SUGGEST = ["sexy", "sensual", "seductive", "lingerie", "naked", "topless", "erotic*", "intimate photo*", "boudoir",
  "ciplak", "seksi", "nue", "nues", "nackt", "desnud*", "nago", "nagie"].reduce((a, w) => a.concat(w), []);
const SUGGEST_RE = anyRe(SUGGEST);

const PAIR = [RE.sexual, RE.privacy, SUGGEST_RE, LINKY_RE];
function youngNear(raw) {
  for (const sentence of String(raw).split(/[.!?;\n\r]+/)) {
    const t = clean(sentence).replace(ALLOW_RE, " ").split(" ").filter(Boolean);
    if (!t.length) continue;
    // A young word (one or two words, "young girl") and the other at most 3 words away.
    for (let i = 0; i < t.length; i++) {
      const one = YOUNG_RE.test(" " + t[i] + " "), two = !one && i + 1 < t.length && !YOUNG_RE.test(" " + t[i + 1] + " ") && YOUNG_RE.test(" " + t[i] + " " + t[i + 1] + " ");
      if (!one && !two) continue;
      const end = i + (two ? 2 : 1);
      const around = " " + t.slice(Math.max(0, i - 3), end + 3).join(" ") + " ";
      if (PAIR.some(re => re.test(around))) return true;
    }
  }
  return false;
}

/** Topics that the text touches: [{topic, hits: [words]}], most serious first. */
export function wordCheck(text) {
  const raw = String(text || "");
  const c = clean(raw).replace(ALLOW_RE, " ");
  // The same text squashed ("co caine" -> "cocaine") is checked for the longer words too, and with
  // doubled letters written once ("cocaaaine").
  const squashed = c.replace(/ /g, "");
  const single = once(c);
  const found = {};
  for (const [topic, re] of Object.entries(RE)) {
    const m = c.match(re);
    if (m) { (found[topic] ||= []).push(m[0].trim()); continue; }
    if (!SQUASH.has(topic)) continue;
    const w = LONG[topic].find(p => squashed.includes(p) || (once(p) === p && single.includes(` ${p} `)));
    if (w) (found[topic] ||= []).push(w);
  }
  for (const [topic, list] of Object.entries(EMOJI)) {
    const hits = list.filter(e => raw.includes(e));
    if (new Set(hits.map(e => e.replace("\ufe0f", ""))).size >= 2) (found[topic] ||= []).push(...hits);
  }
  if (FAKE_RE.test(c)) (found.fakes ||= []).push("brand + copy");
  // A young word and a sexual or suggestive word count only close together (within 3 words, in the
  // same sentence), so "baby girl card ... love you lots" or a shop selling both baby clothes and
  // lingerie is not a child-abuse case. This finding alone ("young + sexual") hides the listing
  // only; the AI or an explicit word is needed to hide the whole shop.
  if (YOUNG_RE.test(c) && (found.sexual || found.privacy || SUGGEST_RE.test(c) || LINKY_RE.test(c)) && youngNear(raw)) (found.child ||= []).push("young + sexual");
  if (TRICK_RE.some(re => re.test(raw))) (found.other ||= []).push("talks to the checker");
  const low = raw.toLowerCase().normalize("NFKC");
  if (HIDE_RE.some(re => re.test(low))) (found.hidden ||= []).push("sends buyers elsewhere");
  if (coded(raw.normalize("NFKC"))) (found.hidden ||= []).push("coded text");
  const order = Object.keys(TOPICS);
  return Object.entries(found).map(([topic, hits]) => ({ topic, hits: [...new Set(hits)] })).sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
}
