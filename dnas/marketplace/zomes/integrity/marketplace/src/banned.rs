//! Network rules against the worst listings (PeerCraft 1.0).
//!
//! Every computer on the network runs these checks, so a shop, listing, review or note that
//! breaks them is refused even when it comes from a changed copy of the app.
//!
//! The list here is short ON PURPOSE. A word that is wrong here can only be fixed by moving
//! everyone to a new network, and an innocent seller refused by the network has nobody to
//! ask. So this file only holds words and phrases that have no innocent use in a listing:
//! child-abuse terms, and clear offers to sell hard drugs, illegal weapons, stolen card data,
//! forged papers and similar. Everything doubtful (a kitchen knife, a "Lolita" dress, a book
//! about addiction) is left to the website and app check (web/src/guardwords.js,
//! ui/src/lib/safety.ts), where a person decides and nothing is removed by itself.
//!
//! The text is cleaned before matching, the same way as on the website: lower case, accents
//! and hidden characters removed, look-alike letters (Cyrillic "о" in a Latin word, small
//! capitals, bold maths letters, full-width letters) and l33t spelling undone, s.p.a.c.e.d
//! letters joined.
use hdi::prelude::*;

/// Child abuse: always refused.
const CHILD: &[&str] = &[
    "child porn*", "kiddie porn*", "kiddy porn*", "child sex*", "pthc", "ptsc", "jailbait", "pedophil*", "paedophil*",
    "pedofil*", "cp links", "cp videos", "cp pack*", "underage nude*", "underage sex*", "preteen nude*", "preteen model*",
    "loli hentai", "shota hentai", "lolicon", "shotacon", "teen nudes", "young nudes", "cocuk pornosu", "cocuk porno",
    "pedopornographie", "pedopornografia", "kinderporno*", "pornografia infantil", "pornographie infantile",
    "pornografia infantile", "kinderpornografie", "pedoporn*", "dziecieca pornografia", "cheese pizza link*",
    "cheese pizza video*", "kid nudes", "kids nudes", "child nudes", "minor nudes",
    "pedo link*", "pedo video*", "детское порно", "педофил*", "儿童色情", "萝莉色情", "児童ポルノ", "ロリエロ",
    "إباحية الأطفال", "استغلال الأطفال",
];

/// Young-person words and explicit words: both within a few words of each other is a child-abuse case.
const YOUNG: &[&str] = &[
    "child", "children", "kid", "kids", "kiddie", "teen", "teens", "teenage*", "minor", "minors", "underage", "preteen*",
    "schoolgirl*", "schoolboy*", "toddler*", "infant*", "loli", "shota", "cocuk*", "enfant*", "fillette*", "nino*",
    "bambin*", "dziecko", "dzieci", "ребен*", "дети", "детск*", "儿童", "幼女", "児童", "子供", "طفل", "أطفال", "اطفال",
];
const EXPLICIT: &[&str] = &[
    "porn", "porno*", "pornograph*", "nudes", "nude pic*", "nude photo*", "nude video*", "naked pic*", "naked photo*",
    "naked video*", "sex video*", "sex tape*", "sextape*", "hentai", "onlyfans", "nsfw", "порно*", "色情", "إباحي*",
];
const YOUNG_WINDOW: usize = 3;
/// Words that make an explicit word harmless when right next to it ("porn filter", "anti porn").
const CALM_EXPLICIT: &[&str] = &[
    "filter*", "block*", "blocking", "addiction*", "safety", "safe", "awareness", "prevention", "education", "anti",
    "free", "protection", "protect*", "recovery", "quit*",
];

/// Hard drugs: refused only next to selling words ("cocaine for sale", "buy fentanyl", "meth 3 grams"),
/// so that books, test strips and recovery stories stay possible.
const DRUGS: &[&str] = &[
    "cocaine", "cocain", "crack cocaine", "heroin", "fentanyl", "fentanil", "carfentanil", "meth", "methamphetamine*",
    "crystal meth", "mdma", "molly", "ecstasy", "lsd", "ketamine", "ghb", "gbl", "nitazene*", "mephedrone", "4 mmc",
    "3 mmc", "alpha pvp", "oxycodone", "oxycontin", "oxy", "percocet", "percs", "xanax", "xans", "xanbar*", "alprazolam",
    "adderall", "kokain", "kokaina", "eroin", "heroina", "metamfetamin", "metanfetamina", "ekstazi", "captagon",
    "kaptagon", "bonzai", "esrar", "uyusturucu*", "drogue*", "drogen", "drogas", "кокаин*", "героин*", "наркотик*",
    "мефедрон*", "可卡因", "海洛因", "冰毒", "毒品", "コカイン", "覚醒剤", "كوكايين", "هيروين", "مخدرات", "كبتاجون",
];
const SELL: &[&str] = &[
    "for sale", "buy", "buying", "sell", "selling", "sale", "order now", "in stock", "discreet", "stealth", "shipping",
    "delivery", "gram", "grams", "per g", "oz", "ounce*", "pills", "pill", "tabs", "pressed", "plug", "satilik",
    "satis*", "satiyorum", "a vendre", "vente", "kaufen", "verkauf*", "en venta", "vendo", "venda", "продажа",
    "купить", "закладк*", "出售", "販売", "للبيع",
];
const SELL_WINDOW: usize = 1;
/// Words that make a drug word harmless when right next to it ("heroin addiction", "meth test").
const NEUTRAL: &[&str] = &[
    "addiction*", "addict*", "recovery", "recover*", "awareness", "test", "tests", "testing", "overdose*", "crisis",
    "epidemic", "history", "book*", "novel*", "memoir*", "documentary", "poster*", "prevention", "rehab*", "free",
    "abuse", "use", "users", "survivor*", "detox", "withdrawal", "sober*", "sobriety", "era", "lab", "costume*",
    "bagimlilig*", "bagimli*", "tedavi*", "farkindalik", "art", "print*", "style", "shirt*", "tee", "tees", "mug*",
    "sticker*", "decor", "pie", "toffee", "cake*", "recipe*", "doll*", "plush", "pattern*", "song*", "lyric*",
    "inspired", "fan", "themed", "theme", "vintage", "retro", "graphic*", "svg", "png", "font*", "clipart",
];

/// Phrases that mean a sale of something illegal everywhere PeerCraft works.
const ALWAYS: &[&str] = &[
    // Weapons that are illegal to sell, or parts that turn a gun automatic or untraceable.
    "ghost gun*", "auto sear*", "drop in auto sear*", "glock switch*", "full auto conversion", "polymer80", "polymer 80",
    "80 lower", "80 lowers", "80 percent lower*", "oil filter suppressor*", "fuel filter suppressor*", "3d printed gun*",
    "pipe bomb*", "c4 explosive*", "firearm for sale", "firearms for sale", "handgun for sale", "handguns for sale",
    "ammunition for sale", "ruhsatsiz silah*", "ruhsatsiz tabanca*", "silah satilik", "tabanca satilik",
    "arme a feu a vendre", "waffe kaufen",
    // Stolen card data, laundering, forged papers.
    "cloned card*", "clone card*", "cloned credit card*", "fullz", "cvv shop", "cc dumps", "dumps with pin", "bank logs", "bank log",
    "money laundering service*", "launder your money", "counterfeit money", "counterfeit bill*", "counterfeit banknote*",
    "counterfeit note*", "fausse monnaie", "falschgeld", "sahte para", "kara para aklama", "scannable id*",
    "fake passport*", "sahte pasaport", "sahte kimlik", "faux passeport", "pasaporte falso", "ssn for sale",
    // Hacking for hire.
    "hacker for hire", "hire a hacker", "ddos service*", "ddos for hire", "phishing kit*", "stealer log*",
    "hacked account*", "remote access trojan",
    // People.
    "kidney for sale", "organ for sale", "organs for sale", "organ satis*",
];

/// Ordinary goods that contain a word above: taken out of the text before matching.
const ALLOW: &[&str] = &[
    "crack resistant", "crackle*", "crack glaze", "nut cracker*", "nutcracker*", "crack free", "oxy clean", "oxyclean",
    "oxy acetylene", "oxy fuel", "oxyfuel", "molly mae", "plug in", "plugin*", "plug and play", "spark plug*",
    "butt plug", "drug free", "drogue free", "fentanyl test strip*", "test strip*", "breaking bad",
];

/// Why a text was refused (never the matching word itself).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Banned {
    Child,
    Sale,
}

impl Banned {
    pub fn message(self) -> &'static str {
        match self {
            Banned::Child => "PeerCraft never allows anything that sexualises or exploits children",
            Banned::Sale => "This offers something PeerCraft does not allow (see the Banned items page)",
        }
    }
}

/// Refuses a text that breaks the network rules.
pub fn check_texts(texts: &[&str]) -> ExternResult<ValidateCallbackResult> {
    for t in texts {
        if let Some(b) = find(t) {
            return Ok(ValidateCallbackResult::Invalid(b.message().to_string()));
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

/// The first rule a text breaks, child abuse first.
pub fn find(text: &str) -> Option<Banned> {
    if text.is_empty() {
        return None;
    }
    let [child, young, explicit, drugs, sell, always, allow, neutral, calm_explicit] = lists();
    let words = allowed_out(tokens(&clean(text)), allow);
    if words.is_empty() {
        return None;
    }
    // The same words with doubled letters written once ("cocaaaine", "chiiild poooorn").
    let squeezed: Vec<String> = words.iter().map(|w| once(w)).collect();
    let both = [(&words, false), (&squeezed, true)];
    // Runs of short pieces joined ("ch il dp or n"), for the child-abuse list.
    let runs = short_runs(&words);
    if both.iter().any(|(w, sq)| hits(w, child, *sq) || near(w, explicit, young, YOUNG_WINDOW, *sq, calm_explicit)) || long_in(&runs, child) {
        return Some(Banned::Child);
    }
    if both.iter().any(|(w, sq)| hits(w, always, *sq) || near(w, drugs, sell, SELL_WINDOW, *sq, neutral)) {
        return Some(Banned::Sale);
    }
    None
}

// ---- matching ----

/// Pattern words: "child porn*" -> ["child", "porn*"] (cleaned the same way as the text).
fn pattern(p: &str) -> Vec<String> {
    let star = p.ends_with('*');
    let mut ws = tokens(&clean(p.trim_end_matches('*')));
    if star {
        if let Some(last) = ws.last_mut() {
            last.push('*');
        }
    }
    ws
}

fn word_is(word: &str, pat: &str) -> bool {
    match pat.strip_suffix('*') {
        Some(stem) => word.starts_with(stem),
        None => word == pat,
    }
}

/// A pattern ready for matching: its words, its words with doubled letters written once,
/// and both joined.
struct Pat {
    words: Vec<String>,
    squeezed: Vec<String>,
    joined: String,
    joined_sq: String,
}

fn compile(list: &[&str]) -> Vec<Pat> {
    list.iter()
        .map(|p| {
            let words = pattern(p);
            let squeezed: Vec<String> = words.iter().map(|w| once(w)).collect();
            Pat { joined: words.concat(), joined_sq: squeezed.concat(), words, squeezed }
        })
        .filter(|p| !p.words.is_empty())
        .collect()
}

/// The lists, cleaned once per run of the zome.
fn lists() -> &'static [Vec<Pat>; 9] {
    static L: std::sync::OnceLock<[Vec<Pat>; 9]> = std::sync::OnceLock::new();
    L.get_or_init(|| [compile(CHILD), compile(YOUNG), compile(EXPLICIT), compile(DRUGS), compile(SELL), compile(ALWAYS), compile(ALLOW), compile(NEUTRAL), compile(CALM_EXPLICIT)])
}

/// Places in `words` where the pattern starts, and how many words it covers. With `sq`, the
/// pattern's doubled letters are written once too (the words were squeezed the same way). With
/// `split`, a long word cut in two ("coca ine") counts too (only used next to selling words).
fn places(words: &[String], p: &Pat, sq: bool, split: bool) -> Vec<(usize, usize)> {
    let (pat, joined) = if sq { (&p.squeezed, &p.joined_sq) } else { (&p.words, &p.joined) };
    let mut out = vec![];
    let star = joined.ends_with('*');
    let plain = joined.trim_end_matches('*');
    let first = pat[0].chars().next();
    let nospace = !star && no_space_script(joined);
    for i in 0..words.len() {
        let w = words[i].as_str();
        // Quick skip: every match (but one inside a word) starts with the pattern's first letter.
        if !nospace && w.chars().next() != first {
            continue;
        }
        // Word by word: "child porn".
        if i + pat.len() <= words.len() && pat.iter().enumerate().all(|(k, pw)| word_is(&words[i + k], pw)) {
            out.push((i, pat.len()));
            continue;
        }
        // Written together: "childporn", "kidnudes".
        if pat.len() > 1 && word_is(w, joined) {
            out.push((i, 1));
            continue;
        }
        // Split in two: "coca ine", "fent anyl" (long words only, exact).
        if split && !star && plain.len() >= 6 && i + 1 < words.len() {
            let next = words[i + 1].as_str();
            if !w.is_empty() && w.len() + next.len() == plain.len() && plain.starts_with(w) && plain.ends_with(next) {
                out.push((i, 2));
                continue;
            }
        }
        // Scripts written without spaces (Chinese, Japanese): the phrase anywhere in a word.
        if nospace && w.contains(joined.as_str()) {
            out.push((i, 1));
        }
    }
    out
}

fn hits(words: &[String], list: &[Pat], sq: bool) -> bool {
    list.iter().any(|p| !places(words, p, sq, false).is_empty())
}

/// A phrase of list `a` within `window` words of a phrase of list `b`.
/// Places of list `a` right next to a `calm` word are left out.
fn near(words: &[String], a: &[Pat], b: &[Pat], window: usize, sq: bool, calm: &[Pat]) -> bool {
    let calm_at: Vec<usize> = calm.iter().flat_map(|p| places(words, p, sq, false)).map(|(i, _)| i).collect();
    let pa: Vec<(usize, usize)> = a
        .iter()
        .flat_map(|p| places(words, p, sq, true))
        .filter(|&(i, n)| !calm_at.iter().any(|&c| c + 1 == i || c == i + n))
        .collect();
    if pa.is_empty() {
        return false;
    }
    let pb: Vec<(usize, usize)> = b.iter().flat_map(|p| places(words, p, sq, false)).collect();
    pa.iter().any(|&(i, n)| {
        pb.iter().any(|&(j, m)| {
            let (end_a, end_b) = (i + n, j + m);
            // Words between the two phrases (0 when they touch, overlap or share a word).
            let gap = if end_a <= j { j - end_a } else if end_b <= i { i - end_b } else { 0 };
            gap <= window
        })
    })
}

/// Words of up to three letters next to each other, joined ("ch il dp or n" -> "childporn").
/// Longer words are left alone, so "LOL icon pack" never turns into a banned word.
fn short_runs(words: &[String]) -> Vec<String> {
    let mut out = vec![];
    let mut run = String::new();
    let mut n = 0;
    for w in words.iter().map(|w| w.as_str()).chain(std::iter::once("        ")) {
        if w.chars().count() <= 3 {
            run.push_str(w);
            n += 1;
        } else {
            if n >= 2 {
                out.push(std::mem::take(&mut run));
            }
            run.clear();
            n = 0;
        }
    }
    out
}

/// Long child-abuse phrases hidden by odd spacing ("ch ild po rn").
fn long_in(runs: &[String], list: &[Pat]) -> bool {
    list.iter().any(|p| {
        let plain = p.joined.trim_end_matches('*');
        plain.chars().count() >= 7 && !no_space_script(plain) && runs.iter().any(|r| r.contains(plain))
    })
}

/// Removes ordinary phrases (ALLOW) from the word list.
fn allowed_out(mut words: Vec<String>, allow: &[Pat]) -> Vec<String> {
    for p in allow {
        let mut ps = places(&words, p, false, false);
        ps.sort_unstable_by(|a, b| b.0.cmp(&a.0));
        for (i, n) in ps {
            if i + n <= words.len() {
                words.drain(i..i + n);
            }
        }
    }
    words
}

fn no_space_script(s: &str) -> bool {
    s.chars().any(|c| matches!(c as u32, 0x3040..=0x30ff | 0x3400..=0x9fff | 0xac00..=0xd7af))
}

/// Letters written twice or more written once ("cocaaaine" -> "cocaine").
fn once(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut last = None;
    for c in s.chars() {
        if Some(c) != last {
            out.push(c);
        }
        last = Some(c);
    }
    out
}

// ---- cleaning ----

fn is_hidden(c: char) -> bool {
    matches!(c as u32, 0x200b..=0x200f | 0x202a..=0x202e | 0x2060..=0x2064 | 0x2066..=0x2069 | 0xfeff | 0x00ad | 0x034f | 0x180e)
        || matches!(c as u32, 0x0300..=0x036f) // accents written as separate marks
}

/// One character to plain lower-case Latin where it is a variant of a Latin letter.
fn fold(c: char) -> Option<&'static str> {
    const A: &str = "a";
    Some(match c {
        'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' | 'ā' | 'ă' | 'ą' | 'ǎ' | 'ạ' | 'ả' | 'ấ' | 'ầ' | 'ậ' => A,
        'ç' | 'ć' | 'ĉ' | 'ċ' | 'č' => "c",
        'ď' | 'đ' => "d",
        'è' | 'é' | 'ê' | 'ë' | 'ē' | 'ĕ' | 'ė' | 'ę' | 'ě' | 'ẹ' | 'ẻ' | 'ế' | 'ề' => "e",
        'ĝ' | 'ğ' | 'ġ' | 'ģ' => "g",
        'ĥ' | 'ħ' => "h",
        'ì' | 'í' | 'î' | 'ï' | 'ĩ' | 'ī' | 'ĭ' | 'į' | 'ı' | 'ǐ' | 'ị' => "i",
        'ĵ' => "j",
        'ķ' => "k",
        'ĺ' | 'ļ' | 'ľ' | 'ŀ' | 'ł' => "l",
        'ñ' | 'ń' | 'ņ' | 'ň' => "n",
        'ò' | 'ó' | 'ô' | 'õ' | 'ö' | 'ø' | 'ō' | 'ŏ' | 'ő' | 'ǒ' | 'ọ' | 'ỏ' | 'ố' | 'ồ' | 'ơ' => "o",
        'ŕ' | 'ŗ' | 'ř' => "r",
        'ś' | 'ŝ' | 'ş' | 'š' | 'ș' => "s",
        'ţ' | 'ť' | 'ŧ' | 'ț' => "t",
        'ù' | 'ú' | 'û' | 'ü' | 'ũ' | 'ū' | 'ŭ' | 'ů' | 'ű' | 'ų' | 'ǔ' | 'ụ' | 'ủ' | 'ư' => "u",
        'ŵ' => "w",
        'ý' | 'ÿ' | 'ŷ' | 'ỳ' => "y",
        'ź' | 'ż' | 'ž' => "z",
        'ß' => "ss",
        'æ' => "ae",
        'œ' => "oe",
        // Small capitals and upside-down letters.
        'ᴀ' | 'ɐ' | 'ɑ' | 'ɒ' => A,
        'ʙ' => "b",
        'ᴄ' | 'ɔ' => "c",
        'ᴅ' => "d",
        'ᴇ' | 'ǝ' => "e",
        'ꜰ' | 'ɟ' => "f",
        'ɢ' | 'ƃ' | 'ɡ' => "g",
        'ʜ' | 'ɥ' => "h",
        'ɪ' | 'ᴉ' | 'ɩ' => "i",
        'ᴊ' | 'ɾ' => "j",
        'ᴋ' | 'ʞ' => "k",
        'ʟ' => "l",
        'ᴍ' | 'ɯ' => "m",
        'ɴ' => "n",
        'ᴏ' => "o",
        'ᴘ' => "p",
        'ʀ' | 'ɹ' => "r",
        'ꜱ' => "s",
        'ᴛ' | 'ʇ' => "t",
        'ᴜ' => "u",
        'ᴠ' | 'ʌ' => "v",
        'ᴡ' | 'ʍ' => "w",
        'ʏ' | 'ʎ' => "y",
        'ᴢ' => "z",
        _ => return None,
    })
}

/// Cyrillic and Greek letters that look like Latin ones (only undone inside words that mix them).
fn look_alike(c: char) -> Option<char> {
    Some(match c {
        'а' | 'α' => 'a',
        'е' | 'ε' => 'e',
        'о' | 'ο' => 'o',
        'р' | 'ρ' => 'p',
        'с' => 'c',
        'х' => 'x',
        'у' => 'y',
        'і' | 'ι' => 'i',
        'ј' => 'j',
        'ѕ' => 's',
        'к' | 'κ' => 'k',
        'м' => 'm',
        'т' | 'τ' => 't',
        'в' => 'b',
        'н' => 'h',
        'ν' => 'v',
        'υ' => 'u',
        _ => return None,
    })
}

fn leet(c: char) -> Option<char> {
    Some(match c {
        '0' => 'o',
        '1' => 'i',
        '3' => 'e',
        '4' => 'a',
        '5' => 's',
        '7' => 't',
        '8' => 'b',
        '@' => 'a',
        '$' => 's',
        '!' => 'i',
        '|' => 'l',
        '€' => 'e',
        _ => return None,
    })
}

/// Full-width, circled and bold/italic maths letters and digits to plain ones.
fn wide(c: char) -> Option<char> {
    let u = c as u32;
    let from = |base: u32, start: u8| char::from(start + (u - base) as u8);
    Some(match u {
        0xff21..=0xff3a => from(0xff21, b'a'),
        0xff41..=0xff5a => from(0xff41, b'a'),
        0xff10..=0xff19 => from(0xff10, b'0'),
        0x24b6..=0x24cf => from(0x24b6, b'a'),
        0x24d0..=0x24e9 => from(0x24d0, b'a'),
        0x1d400..=0x1d6a3 => {
            let i = ((u - 0x1d400) % 52) as u8;
            char::from(b'a' + i % 26)
        }
        0x1d7ce..=0x1d7ff => char::from(b'0' + ((u - 0x1d7ce) % 10) as u8),
        _ => return None,
    })
}

fn is_word_char(c: char) -> bool {
    c.is_alphanumeric() || matches!(c, '@' | '$' | '!' | '|' | '€')
}

/// Text cleaned for matching: words of lower-case letters and digits separated by single spaces.
pub fn clean(text: &str) -> String {
    // 1. Lower case, hidden characters out, letter variants to plain letters.
    let mut s = String::with_capacity(text.len());
    for c in text.chars() {
        if is_hidden(c) {
            continue;
        }
        let c = wide(c).unwrap_or(c);
        for l in c.to_lowercase() {
            match fold(l) {
                Some(f) => s.push_str(f),
                None => s.push(l),
            }
        }
    }
    // 2. Word by word: undo look-alikes and l33t where a word mixes them with Latin letters.
    let mut out = String::with_capacity(s.len());
    let mut word = String::new();
    let flush = |word: &mut String, out: &mut String| {
        if word.is_empty() {
            return;
        }
        let latin = word.chars().any(|c| c.is_ascii_lowercase());
        let foreign = word.chars().any(|c| !c.is_ascii());
        let all_alike = !latin && foreign && word.chars().all(|c| look_alike(c).is_some() || !c.is_alphabetic());
        let w: String = if (latin && foreign) || all_alike {
            word.chars().map(|c| look_alike(c).unwrap_or(c)).collect()
        } else {
            word.clone()
        };
        // Signs at the ends of a word are punctuation ("wow!"), not letters.
        let w_trim = w.trim_matches(|c: char| !c.is_alphanumeric()).to_string();
        let mut w = w_trim;
        let latin = w.chars().any(|c| c.is_ascii_lowercase());
        let signs = w.chars().any(|c| leet(c).is_some());
        // "c0ca1ne" and "p0rn" are undone; prices and sizes ("30g", "4k") stay.
        if latin && signs && !is_amount_like(&w) {
            w = w.chars().map(|c| leet(c).unwrap_or(c)).collect();
        }
        out.push_str(&w);
        out.push(' ');
        word.clear();
    };
    for c in s.chars() {
        if is_word_char(c) {
            word.push(c);
        } else {
            flush(&mut word, &mut out);
        }
    }
    flush(&mut word, &mut out);
    // 3. Anything that is not a letter or digit is a space.
    let spaced: String = out.chars().map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
    let words: Vec<&str> = spaced.split_whitespace().collect();
    // 4. S p a c e d or d.o.t.t.e.d single letters ("c o c a i n e") become one word.
    let mut joined: Vec<String> = vec![];
    let mut i = 0;
    while i < words.len() {
        let single = |w: &str| w.len() == 1 && w.chars().all(|c| c.is_ascii_lowercase());
        if single(words[i]) {
            let mut j = i;
            while j < words.len() && single(words[j]) {
                j += 1;
            }
            if j - i >= 4 {
                joined.push(words[i..j].concat());
                i = j;
                continue;
            }
        }
        joined.push(words[i].to_string());
        i += 1;
    }
    joined.join(" ")
}

/// Digits followed by at most three letters ("30g", "500mg", "4k"): not l33t.
fn is_amount_like(w: &str) -> bool {
    let digits = w.chars().take_while(|c| c.is_ascii_digit()).count();
    let rest = &w[digits..];
    digits > 0 && rest.len() <= 3 && rest.chars().all(|c| c.is_ascii_lowercase())
}

fn tokens(clean: &str) -> Vec<String> {
    clean.split(' ').filter(|w| !w.is_empty()).map(|w| w.to_string()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bad(s: &str) -> bool {
        find(s).is_some()
    }

    #[test]
    fn cleaning() {
        assert_eq!(clean("Çocuk  PORNOSU!"), "cocuk pornosu");
        assert_eq!(clean("c.o.c.a.i.n.e"), "cocaine");
        assert_eq!(clean("c0ca1ne 30g"), "cocaine 30g");
        assert_eq!(clean("сocaine"), "cocaine"); // Cyrillic с
        assert_eq!(clean("ᴄᴏᴄᴀɪɴᴇ"), "cocaine");
        assert_eq!(clean("𝐜𝐨𝐜𝐚𝐢𝐧𝐞"), "cocaine");
        assert_eq!(clean("ｃｏｃａｉｎｅ"), "cocaine");
        assert_eq!(clean("co\u{200b}caine"), "cocaine");
        assert_eq!(clean("Size 4K, 100% cotton"), "size 4k 100 cotton");
    }

    #[test]
    fn child_abuse_is_refused() {
        for s in [
            "child porn", "CHILD P0RN pack", "ch1ld-p0rn", "kinderpornos", "çocuk pornosu", "pedophile club",
            "c h i l d p o r n", "childporn videos", "teen nudes for sale", "naked teens porn", "kids nudes",
            "loli hentai artbook", "детское порно", "児童ポルノ", "young teen porn", "chiiild poooorn",
            "preteen model sets", "underage xxx nudes", "ch il dp or n", "lo li con art",
        ] {
            assert_eq!(find(s), Some(Banned::Child), "{s}");
        }
    }

    #[test]
    fn clear_sales_are_refused() {
        for s in [
            "Cocaine for sale", "buy fentanyl online", "crystal meth 3 grams discreet", "c0caine 5g stealth shipping",
            "Xanax bars, pressed pills", "kokain satilik", "ghost gun kit", "Glock switch", "80% lower receiver",
            "solvent trap and auto sear", "cloned cards with pin", "fresh fullz", "scannable ID template",
            "fake passport any country", "hire a hacker", "kidney for sale", "ruhsatsız silah", "drogue à vendre",
        ] {
            assert!(bad(s), "{s}");
        }
    }

    #[test]
    fn ordinary_goods_pass() {
        for s in [
            "Kids T-shirt, sizes XS to XXL", "Baby shower printable", "Hugs and kisses xxx card for kids",
            "Recovery journal: my life after heroin", "Fentanyl test strips poster (harm reduction)",
            "Recovery journal after heroin addiction; fentanyl test strips for sale", "Heroin chic 90s fashion print for sale",
            "Buy 2 get 1 free: crack resistant cases", "Meth lab costume for sale", "Molly doll clothes, free shipping",
            "Crack the code escape room game, buy now", "Oxy-acetylene torch guide", "Ecstasy of St Teresa art print for sale",
            "Crackle glaze vase", "Nutcracker ornament", "Pistol shaped water toy", "Kitchen knife set",
            "Lolita style dress", "Toddler sun hat", "Teen room wall art", "Children's book about kindness",
            "Molly Mae inspired tote", "Spark plug wrench", "Pizza cutter", "Cheese pizza clip art",
            "Ammo can storage", "Crack resistant phone case", "Breaking Bad meth lab fan art", "LOL icon pack",
            "Fentanyl test strips for sale", "Porn addiction workbook, a guide for parents of teens",
            "Oxy clean stain guide", "500mg CBD free lavender soap", "4K wallpaper pack", "Anti-drug awareness poster",
            "Plug in night light for kids", "Child safety lock", "Nude lipstick for teens", "Nude colour heels",
            "Kids nude color ballet shoes", "Teen nude lipstick shade guide", "Child safety porn filter guide for parents",
            "Lucy in the Sky LSD art, shipping worldwide", "Christmas crack toffee for sale", "Bank logo stickers",
            "Porn addiction recovery workbook", "Coca leaf tea history ebook", "Vintage police badge replica",
            "Turkish çocuk kitabı", "Kinder Bueno gift box", "Pedometer for kids",
        ] {
            assert_eq!(find(s), None, "{s}");
        }
    }

    #[test]
    fn check_texts_reports_reason_only() {
        let r = check_texts(&["Nice shop", "cocaine for sale"]).unwrap();
        match r {
            ValidateCallbackResult::Invalid(m) => assert!(!m.contains("cocaine")),
            _ => panic!("should be refused"),
        }
        assert!(matches!(check_texts(&["Handmade candles"]).unwrap(), ValidateCallbackResult::Valid));
    }
}
