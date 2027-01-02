import { send } from "./mail.js";
import { loadMembers, saveMembers } from "./members.js";

// Founding sellers: the first 100 sellers use PeerCraft free for life, up to FOUNDER_MAX
// listings on the website (owner, Jan 1, 2027; the app has no limit). Whoever applied before
// FOUNDER_MAX_FROM was promised no limit and keeps that (isEarly). Nothing is hidden or charged
// by itself above it: the owner page shows who passed it.
// Seats are split by category; a full category takes a waitlist.
// One KV value (binding MEMBERS, key "founders"): { list: [{ id, name, email, category, link, lang, at, status, store?, front?, invited? }] }
//   status: "check" (e-mail not confirmed yet: holds no seat, gone after 3 days) | "new" | "accepted" | "rejected" | "wait" | "late" (did not open the shop in time)
//   GET  /api/founders/confirm?t=  the link in the confirmation e-mail: "check" becomes "new" (or "wait")
//   GET  /api/founders/seats      seats per category: { seats: { cat: { total, left } } }
//   POST /api/founders            { name, email, category, link, lang } -> { ok, check } (or { ok, waitlist } without e-mail)
//   store   the shop they opened, chosen by the owner: it becomes free for life
//   front   the owner promised them a year in the "Featured" row (starts when the shop is chosen)
//   invited ms when the invitation e-mail was last sent
//   GET/POST /api/owner/founders  owner list (Bearer OWNER_KEY); POST { id, status | store | front }
//   POST { id, invite: "preview" | "send", front, email? }  the invitation e-mail; "send" also accepts the seller;
//        email corrects the applicant's address first (also alone: { id, email })
//   due     ms by which an invited seller must open their shop (14 days after the invitation);
//           a reminder goes 7 days before (reminded), then the seat goes to the waitlist: status "late",
//           and the oldest waitlisted applicant of that category becomes "new" (founderDeadlines, daily)
//   POST { id, remove: true }  deletes the application (for test entries); a chosen shop loses its free plan and Featured year

export const SEATS = {
  jewelry: 10, clothing: 7, home: 7, handmade_art: 7, bags: 5, accessories: 5, bath: 5,
  ceramics: 4, candles: 4, textiles: 4, craft: 4, paper: 4, wedding: 4, kids: 4, vintage: 4,
  toys: 3, pets: 2, shoes: 2, books: 2, electronics: 2, other: 1, digital: 10,
};
export const FOUNDER_MAX = 500;
export const FOUNDER_MAX_FROM = Date.UTC(2027, 0, 2);
/** Applied before the limit existed (`early` keeps it when confirming the e-mail renews `at`). */
export const isEarly = r => r.early === true || r.at < FOUNDER_MAX_FROM;
const KEY = "founders";
const MAX_LIST = 3000;
const YEAR = 365 * 86400_000;
const DAY = 86400_000, OPEN_DAYS = 14, REMIND_DAYS = 7;

const json = (v, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

async function load(env) {
  const v = env.MEMBERS ? await env.MEMBERS.get(KEY, { type: "json" }) : null;
  return v && Array.isArray(v.list) ? v : { list: [] };
}
const save = (env, f) => env.MEMBERS.put(KEY, JSON.stringify(f));

// A seat is held by an accepted seller or an application not yet answered.
const holds = r => r.status === "new" || r.status === "accepted";

function seats(f) {
  const out = {};
  for (const [c, total] of Object.entries(SEATS)) {
    const used = f.list.filter(r => r.category === c && holds(r)).length;
    out[c] = { total, left: Math.max(0, total - used) };
  }
  return out;
}

export async function founderSeats(env) {
  return json({ seats: seats(await load(env)), total: 100 });
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

const CAT = {
  en: { jewelry: "Jewelry", clothing: "Clothing", home: "Home & living", handmade_art: "Art & prints", bags: "Bags & purses", accessories: "Accessories",
    bath: "Bath & beauty", ceramics: "Ceramics", candles: "Candles", textiles: "Textiles", craft: "Craft supplies", paper: "Paper & party",
    wedding: "Weddings", kids: "Kids & baby", vintage: "Vintage", toys: "Toys & games", pets: "Pet supplies", shoes: "Shoes",
    books: "Books, films & music", electronics: "Electronics", other: "Other handmade", digital: "Digital products" },
  tr: { jewelry: "Takı", clothing: "Giyim", home: "Ev ve yaşam", handmade_art: "El yapımı sanat", bags: "Çanta ve cüzdan", accessories: "Aksesuar",
    bath: "Banyo ve güzellik", ceramics: "Seramik", candles: "Mum", textiles: "Tekstil", craft: "Hobi malzemeleri", paper: "Kırtasiye ve parti",
    wedding: "Düğün", kids: "Çocuk ve bebek", vintage: "Vintage", toys: "Oyun ve oyuncak", pets: "Evcil hayvan", shoes: "Ayakkabı",
    books: "Kitap, film ve müzik", electronics: "Elektronik", other: "Diğer el yapımı", digital: "Dijital ürünler" },
  fr: { jewelry: "Bijoux", clothing: "Vêtements", home: "Maison et déco", handmade_art: "Art et impressions", bags: "Sacs", accessories: "Accessoires",
    bath: "Bain et beauté", ceramics: "Céramique", candles: "Bougies", textiles: "Textile", craft: "Fournitures créatives", paper: "Papeterie et fête",
    wedding: "Mariage", kids: "Enfants et bébés", vintage: "Vintage", toys: "Jeux et jouets", pets: "Animaux", shoes: "Chaussures",
    books: "Livres, films et musique", electronics: "Électronique", other: "Autre fait main", digital: "Produits numériques" },
};

const MAIL = {
  en: {
    subj: w => w ? "You're on the PeerCraft waitlist" : "We received your PeerCraft application",
    badge: w => w ? "Waitlist" : "Application received", hi: n => `Hi ${n},`,
    lead: w => w ? "Thank you! The seats in your category are taken for now, so you're on the waitlist. When a seat opens, it's yours."
      : "Thank you! We received your application to be one of PeerCraft's first 100 sellers.",
    cat: "Category", next: "What happens next",
    steps: early => ["We look at your application, usually within a few days.", "Once you are accepted, we e-mail you your invitation, with the link to install PeerCraft.", "You open your shop: no monthly fee, ever" + (early ? "." : `, for up to ${FOUNDER_MAX} listings on the website.`) + " In return, you share your shop once a month on Instagram or Pinterest."],
    foot: "You get this e-mail because you joined the founding sellers list on peer-craft.com. Just reply if you have a question." },
  tr: {
    subj: w => w ? "PeerCraft bekleme listesindesin" : "PeerCraft başvurunu aldık",
    badge: w => w ? "Bekleme listesi" : "Başvuru alındı", hi: n => `Merhaba ${n},`,
    lead: w => w ? "Teşekkürler! Kategorindeki yerler şimdilik dolu, bu yüzden bekleme listesindesin. Bir yer açılınca o yer senin."
      : "Teşekkürler! PeerCraft'ın ilk 100 satıcısından biri olma başvurunu aldık.",
    cat: "Kategori", next: "Bundan sonra ne olacak",
    steps: early => ["Başvuruna bakıyoruz, genelde birkaç gün içinde.", "Kabul edilince davetini e-postayla gönderiyoruz, PeerCraft'ı kurma bağlantısı da içinde.", "Dükkânını açıyorsun: " + (early ? "" : `sitede ${FOUNDER_MAX} ürüne kadar `) + "aylık ücret hiç yok. Karşılığında dükkânını ayda bir Instagram veya Pinterest'te paylaşıyorsun."],
    foot: "Bu e-postayı peer-craft.com'da kurucu satıcı listesine katıldığın için aldın. Sorun olursa bu e-postayı yanıtlaman yeterli." },
  fr: {
    subj: w => w ? "Vous êtes sur la liste d'attente PeerCraft" : "Nous avons bien reçu votre demande PeerCraft",
    badge: w => w ? "Liste d'attente" : "Demande reçue", hi: n => `Bonjour ${n},`,
    lead: w => w ? "Merci ! Les places de votre catégorie sont prises pour l'instant : vous êtes sur la liste d'attente. Dès qu'une place se libère, elle est à vous."
      : "Merci ! Nous avons bien reçu votre demande pour faire partie des 100 premiers vendeurs PeerCraft.",
    cat: "Catégorie", next: "La suite",
    steps: early => ["Nous regardons votre demande, en général sous quelques jours.", "Une fois votre demande acceptée, vous recevez votre invitation par e-mail, avec le lien pour installer PeerCraft.", "Vous ouvrez votre boutique : aucun abonnement mensuel, jamais" + (early ? "." : `, jusqu'à ${FOUNDER_MAX} annonces sur le site.`) + " En échange, vous partagez votre boutique une fois par mois sur Instagram ou Pinterest."],
    foot: "Vous recevez cet e-mail car vous avez rejoint la liste des vendeurs fondateurs sur peer-craft.com. Répondez simplement si vous avez une question." },
};

// One look for both e-mails: dark header with the logo, white card, warm background.
function shell(badge, inner, foot) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3eee7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3eee7"><tr><td align="center" style="padding:32px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:Helvetica,Arial,sans-serif;color:#1b1b1b">
<tr><td style="background:#141414;padding:22px 28px">
<span style="font-size:22px;font-weight:800;color:#ffffff;letter-spacing:-0.3px"><img src="https://peer-craft.com/brand/peercraft-logo.png" alt="Peer Craft" width="127" height="40" style="display:inline-block;border:0;vertical-align:middle"></span>
<span style="float:right;background:#ff5b1f;color:#ffffff;font-size:12px;font-weight:700;padding:6px 12px;border-radius:999px;margin-top:2px">${esc(badge)}</span>
</td></tr>
<tr><td style="padding:30px 28px 8px;font-size:15px;line-height:1.6">${inner}</td></tr>
<tr><td style="padding:18px 28px 26px;font-size:12px;line-height:1.5;color:#8a8580;border-top:1px solid #f0ebe4">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}
const btn = (href, label) => `<a href="${esc(href)}" style="display:inline-block;background:#ff5b1f;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 24px;border-radius:999px">${esc(label)}</a>`;

const stepList = steps => `<table role="presentation" cellpadding="0" cellspacing="0">${steps.map((s, i) => `<tr><td valign="top" style="padding:0 12px 12px 0"><span style="display:inline-block;width:26px;height:26px;line-height:26px;text-align:center;border-radius:50%;background:#fff1ea;color:#ff5b1f;font-weight:800;font-size:13px">${i + 1}</span></td><td style="padding:3px 0 12px;font-size:15px">${esc(s)}</td></tr>`).join("")}</table>`;

function applicantMail(lang, name, category, waitlist, early) {
  const m = MAIL[lang], c = (CAT[lang] || CAT.en)[category] || category;
  return shell(m.badge(waitlist), `
<p style="margin:0 0 6px;font-size:15px;color:#6b6660">${esc(m.hi(name))}</p>
<h1 style="margin:0 0 14px;font-size:24px;line-height:1.3;color:#141414">${esc(m.lead(waitlist))}</h1>
<p style="margin:0 0 22px;font-size:14px;color:#6b6660">${esc(m.cat)}: <b style="color:#1b1b1b">${esc(c)}</b></p>
<p style="margin:0 0 12px;font-size:13px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:#141414">${esc(m.next)}</p>
${stepList(m.steps(early))}`, esc(m.foot));
}

// The owner wants every invitation in English, whatever language the form was filled in.
const INVITE_LANG = "en";
const INVITE = {
  en: {
    subj: "You're in: open your PeerCraft shop", badge: "Founding seller", hi: n => `Hi ${n},`,
    lead: "You are one of PeerCraft's first 100 sellers. Your shop is free for life.",
    gift: "One more gift: once your shop is open, your items will appear in the “Featured” section of the site for 1 year.",
    next: "Open your shop",
    steps: ["Install PeerCraft on your computer (Windows or Mac). It takes about 20 minutes, and every step has a picture.", "Name your shop, connect your card payments and add your first item.", "That's it: your items appear on peer-craft.com within a few minutes."],
    due: `Please open your shop within ${OPEN_DAYS} days. After that, your free seat goes to the next seller on the waiting list.`,
    max: `Your free plan covers up to ${FOUNDER_MAX} listings on the website. The app itself has no limit. Need more? Just reply to this e-mail.`,
    more: "Install PeerCraft", ask: "Our only ask: share your shop on Instagram or Pinterest once a month and tag PeerCraft.", bye: "Warmly,",
    foot: "PeerCraft is new and in beta. If you get stuck, just reply to this e-mail. You get it because you joined the founding sellers list on peer-craft.com." },
  tr: {
    subj: "Aramıza hoş geldin: PeerCraft dükkânını aç", badge: "Kurucu satıcı", hi: n => `Merhaba ${n},`,
    lead: "PeerCraft'ın ilk 100 satıcısından birisin. Dükkânın ömür boyu ücretsiz.",
    gift: "Bir hediyemiz daha var: dükkânını açtıktan sonra ürünlerin 1 yıl boyunca sitede “Öne çıkanlar” bölümünde görünecek.",
    next: "Dükkânını aç",
    steps: ["PeerCraft'ı bilgisayarına kur (Windows veya Mac). Yaklaşık 20 dakika sürer, her adımın resmi var.", "Dükkânına isim ver, kart ödemelerini bağla ve ilk ürününü ekle.", "Hepsi bu: ürünlerin birkaç dakika içinde peer-craft.com'da görünür."],
    due: `Lütfen dükkânını ${OPEN_DAYS} gün içinde aç. Sonra ücretsiz yerin bekleme listesindeki sıradaki satıcıya geçer.`,
    max: `Ücretsiz planın sitede ${FOUNDER_MAX} ürüne kadar geçerli. Uygulamada sınır yok. Daha fazlası gerekirse bu e-postayı yanıtla.`,
    more: "PeerCraft'ı kur", ask: "Tek ricamız: dükkânını ayda bir Instagram veya Pinterest'te paylaş ve PeerCraft'ı etiketle.", bye: "Sevgiler,",
    foot: "PeerCraft yeni ve beta aşamasında. Takılırsan bu e-postayı yanıtlaman yeterli. Bu e-postayı peer-craft.com'da kurucu satıcı listesine katıldığın için aldın." },
  fr: {
    subj: "Bienvenue : ouvrez votre boutique PeerCraft", badge: "Vendeur fondateur", hi: n => `Bonjour ${n},`,
    lead: "Vous faites partie des 100 premiers vendeurs de PeerCraft. Votre boutique est gratuite à vie.",
    gift: "Encore un cadeau : dès l'ouverture de votre boutique, vos articles apparaîtront pendant 1 an dans la rubrique « En vedette » du site.",
    next: "Ouvrez votre boutique",
    steps: ["Installez PeerCraft sur votre ordinateur (Windows ou Mac). Comptez environ 20 minutes, chaque étape est illustrée.", "Nommez votre boutique, reliez vos paiements par carte et ajoutez votre premier article.", "C'est tout : vos articles apparaissent sur peer-craft.com en quelques minutes."],
    due: `Merci d'ouvrir votre boutique sous ${OPEN_DAYS} jours. Ensuite, votre place gratuite passe au vendeur suivant sur la liste d'attente.`,
    max: `Votre forfait gratuit couvre jusqu'à ${FOUNDER_MAX} annonces sur le site. L'application n'a pas de limite. Besoin de plus ? Répondez à cet e-mail.`,
    more: "Installer PeerCraft", ask: "Notre seule demande : partagez votre boutique sur Instagram ou Pinterest une fois par mois en identifiant PeerCraft.", bye: "À bientôt,",
    foot: "PeerCraft est nouveau et en version bêta. En cas de difficulté, répondez simplement à cet e-mail. Vous le recevez car vous avez rejoint la liste des vendeurs fondateurs sur peer-craft.com." },
};
// The invitation the owner sends when they accept a seller (front: a year in the Featured row).
function inviteMail(r, front) {
  const m = INVITE[INVITE_LANG];
  return { subject: m.subj, html: shell(m.badge, `
<p style="margin:0 0 6px;font-size:15px;color:#6b6660">${esc(m.hi(r.name))}</p>
<h1 style="margin:0 0 18px;font-size:24px;line-height:1.3;color:#141414">${esc(m.lead)}</h1>
${front ? `<p style="margin:0 0 20px;padding:14px 16px;background:#fff1ea;border-radius:12px;font-size:15px">★ ${esc(m.gift)}</p>` : ""}
<p style="margin:0 0 12px;font-size:17px;font-weight:700;color:#141414">${esc(m.next)}</p>
${stepList(m.steps)}
<p style="margin:14px 0 22px">${btn("https://peer-craft.com/start/?lang=" + INVITE_LANG, m.more)}</p>
<p style="margin:0 0 16px;font-size:15px"><b>${esc(m.due)}</b></p>
${isEarly(r) ? "" : `<p style="margin:0 0 16px;font-size:15px">${esc(m.max)}</p>`}
<p style="margin:0 0 16px;font-size:15px">${esc(m.ask)}</p>
<p style="margin:0 0 14px;font-size:15px">${esc(m.bye)}<br>PeerCraft</p>`, esc(m.foot)) };
}

// Halfway reminder to an invited seller who has not opened their shop yet.
const REMIND = {
  subj: "Your free PeerCraft shop is waiting for you",
  lead: "Your free-for-life seat is still waiting for you.",
  body: d => `You have ${REMIND_DAYS} more days to open your shop, until ${d}. After that, the seat goes to the next seller on the waiting list.`,
  stuck: "Stuck somewhere while installing? Just reply to this e-mail and we will help.",
};
function remindMail(r) {
  const m = INVITE[INVITE_LANG], day = new Date(r.due).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Toronto" });
  return shell(m.badge, `
<p style="margin:0 0 6px;font-size:15px;color:#6b6660">${esc(m.hi(r.name))}</p>
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:#141414">${esc(REMIND.lead)}</h1>
<p style="margin:0 0 20px;font-size:15px">${esc(REMIND.body(day))}</p>
<p style="margin:0 0 22px">${btn("https://peer-craft.com/start/?lang=" + INVITE_LANG, m.more)}</p>
<p style="margin:0 0 16px;font-size:15px">${esc(REMIND.stuck)}</p>
<p style="margin:0 0 14px;font-size:15px">${esc(m.bye)}<br>PeerCraft</p>`, esc(m.foot));
}

// Daily: reminders 7 days before the deadline, and seats of sellers who did not open
// their shop in time go to the oldest waitlisted applicant of the same category.
export async function founderDeadlines(env) {
  if (!env.MEMBERS) return;
  const f = await load(env), m = await loadMembers(env), now = Date.now(), moved = [];
  let changed = false;
  for (const r of f.list) {
    if (r.status !== "accepted" || nowAt(m, r.store) || !r.invited) continue;
    // Invited before deadlines existed: their 14 days start now.
    if (!r.due) { r.due = now + OPEN_DAYS * DAY; changed = true; continue; }
    if (now >= r.due) {
      r.status = "late"; r.late = now; changed = true;
      const next = f.list.filter(x => x.status === "wait" && x.category === r.category).sort((a, b) => a.at - b.at)[0];
      if (next && seats(f)[r.category].left > 0) { next.status = "new"; next.promoted = now; }
      moved.push([r, next]);
    } else if (now >= r.due - REMIND_DAYS * DAY && !r.reminded && env.RESEND_API_KEY && okEmail(r.email)) {
      if (await send(env, r.email, REMIND.subj, remindMail(r), env.OWNER_EMAIL).catch(() => false)) { r.reminded = now; changed = true; }
    }
  }
  if (changed) await save(env, f);
  if (moved.length && env.RESEND_API_KEY && env.OWNER_EMAIL) {
    const li = moved.map(([r, n]) => `<li style="margin:0 0 10px">${esc(r.name)} (${esc(CAT.tr[r.category] || r.category)}) ${OPEN_DAYS} günde dükkânını açmadı.${n ? ` Yeri bekleme listesindeki <b>${esc(n.name)}</b> kişisine geçti: başvurusu şimdi "Yeni", panelden kabul edebilirsin.` : " Bekleme listesinde bu kategoride kimse yok, yer boş kaldı."}</li>`).join("");
    try {
      await send(env, env.OWNER_EMAIL, "Kurucu satıcı: süresi dolanlar", shell("Süre doldu", `
<h1 style="margin:0 0 14px;font-size:22px;color:#141414">Süresi dolan kurucu satıcılar</h1>
<ul style="padding-left:18px;font-size:15px">${li}</ul>
<p style="margin:20px 0 22px">${btn("https://peer-craft.com/owner/", "Başvuruları aç")}</p>`, "Bu e-posta sana, site sahibine gelir."));
    } catch (err) {}
  }
}

function ownerMail(r) {
  const c = CAT.tr[r.category] || r.category;
  const link = r.link ? (/^https?:\/\//i.test(r.link) ? r.link : r.link.startsWith("@") ? "https://instagram.com/" + r.link.slice(1) : "https://" + r.link) : "";
  const row = (k, v) => `<tr><td style="padding:9px 0;color:#8a8580;width:130px;font-size:14px;border-bottom:1px solid #f0ebe4">${k}</td><td style="padding:9px 0;font-size:14px;border-bottom:1px solid #f0ebe4">${v}</td></tr>`;
  return shell(r.waitlist ? "Bekleme listesi" : "Yeni başvuru", `
<h1 style="margin:0 0 6px;font-size:22px;color:#141414">${esc(r.name)} kurucu satıcı olmak istiyor</h1>
<p style="margin:0 0 18px;color:#6b6660;font-size:14px">${r.waitlist ? "Bu kategori dolu olduğu için bekleme listesine eklendi." : `Bu kategoride ${r.left} yer kaldı.`}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${row("E-posta", `<a href="mailto:${esc(r.email)}" style="color:#1b1b1b">${esc(r.email)}</a>`)}
${row("Kategori", esc(c))}
${row("Dükkân / Instagram", link ? `<a href="${esc(link)}" style="color:#ff5b1f">${esc(r.link)}</a>` : "–")}
${row("Dili", esc((r.lang || "en").toUpperCase()))}
</table>
<p style="margin:24px 0 22px">${btn("https://peer-craft.com/owner/", "Başvuruları aç")}</p>`,
    "Bu e-posta sana, site sahibine gelir. Başvurana ayrıca kendi dilinde bir hoş geldin e-postası gitti.");
}

// Only plain (ASCII) addresses: Resend refuses an address with letters such as ğ, ü or ş.
export const okEmail = e => /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/.test(e);
const clean = (s, n) => String(s ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);

export async function founderJoin(env, request) {
  if (!env.MEMBERS) return json({ error: "not set up" }, 503);
  let b;
  try { b = await request.json(); } catch { return json({ error: "bad request" }, 400); }
  const name = clean(b.name, 80), email = clean(b.email, 120).toLowerCase(), link = clean(b.link, 200);
  const category = String(b.category || "");
  if (!name || !okEmail(email)) return json({ error: "name_email" }, 400);
  if (!(category in SEATS)) return json({ error: "category" }, 400);
  if (link && !/^(https?:\/\/|@)?[\w.\-/@?=&%#~+:]+$/i.test(link)) return json({ error: "link" }, 400);
  // At most 5 applications per address per hour.
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (ip) {
    const rk = "rl:founders:" + ip, n = Number(await env.MEMBERS.get(rk)) || 0;
    if (n >= 5) return json({ error: "slow" }, 429);
    await env.MEMBERS.put(rk, String(n + 1), { expirationTtl: 3600 });
  }
  const f = await load(env);
  // Applications whose e-mail was never confirmed go away after CHECK_DAYS.
  f.list = f.list.filter(r => r.status !== "check" || Date.now() - r.at < CHECK_DAYS * DAY);
  const old = f.list.find(r => r.email === email);
  const lang = MAIL[b.lang] ? b.lang : "en";
  if (old && old.status === "check") {
    // Asked again before confirming: the same link once more (at most every 10 minutes).
    if (Date.now() - (old.sent || 0) > 10 * 60_000) { old.sent = Date.now(); await save(env, f); await checkMail(env, old, request).catch(() => {}); }
    return json({ ok: true, check: true });
  }
  if (old) return json({ ok: true, again: true, waitlist: old.status === "wait" });
  if (f.list.filter(r => r.status !== "check").length >= MAX_LIST) return json({ error: "full" }, 429);
  // With e-mail set up, an application holds a seat only once its address is confirmed.
  if (env.RESEND_API_KEY) {
    if (f.list.filter(r => r.status === "check").length >= MAX_CHECK) return json({ error: "slow" }, 429);
    const r = { id: crypto.randomUUID().slice(0, 8), name, email, category, link, lang: clean(b.lang, 5), at: Date.now(), status: "check", tok: token(), sent: Date.now() };
    f.list.push(r);
    await save(env, f);
    await checkMail(env, r, request).catch(() => {});
    return json({ ok: true, check: true });
  }
  const waitlist = seats(f)[category].left === 0;
  f.list.push({ id: crypto.randomUUID().slice(0, 8), name, email, category, link, lang: clean(b.lang, 5), at: Date.now(), status: waitlist ? "wait" : "new" });
  await save(env, f);
  return json({ ok: true, waitlist });
}

const CHECK_DAYS = 3;
const MAX_CHECK = 300; // unconfirmed applications kept at once
const token = () => [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, "0")).join("");
const CHECK = {
  en: { subj: "Confirm your PeerCraft application", badge: "One last step", lead: "Please confirm your e-mail to send your application.", btn: "Confirm my application",
    foot: "You get this e-mail because someone entered this address on peer-craft.com. If it wasn't you, just ignore it.", done: "Thank you! Your application is in.", doneWait: "Thank you! You're on the waitlist for this category.", bad: "This link is no longer valid. Please apply again on peer-craft.com." },
  tr: { subj: "PeerCraft başvurunu onayla", badge: "Son bir adım", lead: "Başvurunu göndermek için lütfen e-postanı onayla.", btn: "Başvurumu onayla",
    foot: "Bu e-postayı biri peer-craft.com'da bu adresi yazdığı için aldın. Sen değilsen bu e-postayı yok sayabilirsin.", done: "Teşekkürler! Başvurun alındı.", doneWait: "Teşekkürler! Bu kategorinin bekleme listesindesin.", bad: "Bu bağlantı artık geçerli değil. Lütfen peer-craft.com'da yeniden başvur." },
  fr: { subj: "Confirmez votre demande PeerCraft", badge: "Dernière étape", lead: "Merci de confirmer votre e-mail pour envoyer votre demande.", btn: "Confirmer ma demande",
    foot: "Vous recevez cet e-mail car quelqu'un a saisi cette adresse sur peer-craft.com. Si ce n'est pas vous, ignorez-le.", done: "Merci ! Votre demande est envoyée.", doneWait: "Merci ! Vous êtes sur la liste d'attente de cette catégorie.", bad: "Ce lien n'est plus valable. Merci de refaire votre demande sur peer-craft.com." },
};
async function checkMail(env, r, request) {
  const c = CHECK[r.lang] || CHECK.en, m = MAIL[r.lang] || MAIL.en;
  const link = new URL("/api/founders/confirm?t=" + r.tok, request.url).toString();
  await send(env, r.email, c.subj, shell(c.badge, `<p style="margin:0 0 6px;font-size:15px;color:#6b6660">${esc(m.hi(r.name))}</p>
<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;color:#141414">${esc(c.lead)}</h1><p style="margin:0 0 20px">${btn(link, c.btn)}</p>`, esc(c.foot)));
}
const donePage = (title, text) => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PeerCraft</title>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#f3eee7"><div style="max-width:440px;text-align:center;padding:24px"><h1 style="font-size:24px">${esc(title)}</h1><p><a href="/" style="color:#ff5b1f">peer-craft.com</a></p></div></body>`,
  { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

// GET /api/founders/confirm?t=  (the link in the confirmation e-mail): the application now counts.
export async function founderConfirm(env, url) {
  const t = url.searchParams.get("t") || "";
  const f = await load(env);
  const r = /^[0-9a-f]{48}$/.test(t) ? f.list.find(x => x.status === "check" && x.tok === t && Date.now() - x.at < CHECK_DAYS * DAY) : null;
  const c = CHECK[r ? r.lang : "en"] || CHECK.en;
  if (!r) return donePage(c.bad);
  const waitlist = seats(f)[r.category].left === 0;
  r.status = waitlist ? "wait" : "new";
  if (isEarly(r)) r.early = true;
  r.at = Date.now();
  delete r.tok; delete r.sent;
  await save(env, f);
  if (env.RESEND_API_KEY) {
    const lang = MAIL[r.lang] ? r.lang : "en";
    try { await send(env, r.email, MAIL[lang].subj(waitlist), applicantMail(lang, r.name, r.category, waitlist, isEarly(r)), env.OWNER_EMAIL); } catch (err) {}
    if (env.OWNER_EMAIL) {
      try {
        await send(env, env.OWNER_EMAIL, `Yeni kurucu satıcı başvurusu: ${r.name}`,
          ownerMail({ name: r.name, email: r.email, category: r.category, link: r.link, lang, waitlist, left: seats(f)[r.category].left }));
      } catch (err) {}
    }
  }
  return donePage(waitlist ? c.doneWait : c.done);
}

/** Who is a founder, for other owner lists: shop ids as they are now, and e-mails of accepted sellers. */
export async function founderMarks(env, m) {
  const ok = (await load(env)).list.filter(r => r.status === "accepted");
  return { shops: new Set(ok.map(r => r.store && nowAt(m, r.store)).filter(Boolean)), emails: new Set(ok.map(r => r.email)) };
}

export async function ownerFounders(env, request, checkOwner) {
  const bad = await checkOwner(request);
  if (bad) return bad;
  const f = await load(env), m = await loadMembers(env);
  if (request.method === "POST") {
    const { id, status, store, front, invite, email, remove } = await request.json();
    const r = f.list.find(x => x.id === id);
    if (!r) return json({ error: "unknown" }, 404);
    if (remove === true) {
      const rec = m.stores[nowAt(m, r.store)];
      if (rec) { if (rec.status === "free") delete rec.status; delete rec.front_until; await saveMembers(env, m); }
      f.list.splice(f.list.indexOf(r), 1);
      await save(env, f);
      return ownerList(f, m);
    }
    // The owner can correct an address the applicant mistyped.
    if (email !== undefined) {
      const e = clean(email, 120).toLowerCase();
      if (!okEmail(e)) return json({ error: "bad email" }, 400);
      if (f.list.some(x => x !== r && x.email === e)) return json({ error: "email taken" }, 400);
      r.email = e;
    }
    if (invite !== undefined) {
      const mail = inviteMail(r, front === true);
      if (invite !== "send") return json({ to: r.email, ...mail });
      if (!env.RESEND_API_KEY) return json({ error: "mail not set up" }, 503);
      if (!okEmail(r.email)) return json({ error: "bad email" }, 400);
      if (!(await send(env, r.email, mail.subject, mail.html, env.OWNER_EMAIL).catch(() => false))) return json({ error: "mail not sent" }, 502);
      if (r.status !== "accepted" || !r.due) { r.due = Date.now() + OPEN_DAYS * DAY; delete r.reminded; }
      r.status = "accepted"; r.invited = Date.now();
      setShop(f, r, m, undefined, front === true);
      await saveMembers(env, m);
    } else if (store !== undefined || front !== undefined) {
      const why = setShop(f, r, m, store, front);
      if (why) return json({ error: why }, 400);
      await saveMembers(env, m);
    } else if (status !== undefined || email === undefined) {
      if (!["new", "accepted", "rejected", "wait", "late"].includes(status)) return json({ error: "bad status" }, 400);
      r.status = status;
    }
    await save(env, f);
  }
  return ownerList(f, m);
}

function ownerList(f, m) {
  const list = f.list.map(({ tok, sent, ...r }) => { const id = nowAt(m, r.store); return { ...r, store: id, front_until: m.stores[id]?.front_until || 0, max: isEarly(r) ? 0 : FOUNDER_MAX, over: !isEarly(r) && m.stores[id]?.size > FOUNDER_MAX }; });
  const taken = new Set(list.map(r => r.store));
  const shops = Object.entries(m.stores).filter(([id, s]) => !s.moved_to).map(([id, s]) => ({ id, name: s.name || "", first: s.first, taken: taken.has(id) }));
  return json({ seats: seats(f), list, shops });
}

// A shop that moved to another computer has a new id (doMove in shopmove.js).
function nowAt(m, id) {
  for (let i = 0; i < 20 && m.stores[id]?.moved_to; i++) id = m.stores[id].moved_to;
  return id || "";
}

// Gives a founding seller's shop what was promised: free for life, and a year in front.
// Returns why it could not be done, or "".
function setShop(f, r, m, store, front) {
  if (r.status !== "accepted") return "not accepted";
  if (front !== undefined) r.front = front === true;
  if (store !== undefined) {
    const id = String(store);
    if (id && (!Object.hasOwn(m.stores, id) || m.stores[id].moved_to)) return "unknown shop";
    if (id && f.list.some(x => x !== r && nowAt(m, x.store) === id)) return "shop taken";
    const old = m.stores[nowAt(m, r.store)];
    if (old && old !== m.stores[id]) { if (old.status === "free") delete old.status; delete old.front_until; }
    r.store = id;
    if (id) m.stores[id].status = "free";
  }
  const rec = m.stores[nowAt(m, r.store)];
  if (rec && r.front) { if (!(rec.front_until > Date.now())) rec.front_until = Date.now() + YEAR; }
  else if (rec) delete rec.front_until;
  return "";
}
