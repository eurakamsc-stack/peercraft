// Founding sellers pop-up: the first 100 sellers are free for life.
// Opens by itself once on the home page, and from every "/download" link (the app is sent to accepted sellers).
(() => {
  const CATS = ["jewelry", "clothing", "home", "handmade_art", "bags", "accessories", "bath", "ceramics", "candles", "textiles",
    "craft", "paper", "wedding", "kids", "vintage", "toys", "pets", "shoes", "books", "electronics", "other", "digital"];
  const T = {
    en: { cta: "Become a founding seller", kick: "First 100 sellers", h: "Free for life, for our first 100 sellers.",
      p: "Open your shop on PeerCraft and never pay the monthly fee, for up to 500 listings on the website. In return, keep at least 5 items in your shop and share it on Instagram or Pinterest once a month. We send the app to every seller we accept.",
      name: "Your name", email: "E-mail", cat: "What do you sell?", pick: "Choose a category", link: "Your shop or Instagram (optional)",
      join: "Join the list", wait: "Join the waitlist", left: "{n} of {t} seats left", full: "Full: you join the waitlist",
      ok: "You're on the list. We'll write to you soon with the app.", okWait: "You're on the waitlist for this category. We'll write to you when a seat opens.",
      check: "Almost done: we sent you an e-mail. Click the link in it to confirm your application.", again: "You're already on the list with this e-mail.", err: "Please write your name and a valid e-mail (no accented letters).", slow: "Too many tries. Please try again in an hour.",
      fail: "Something went wrong. Please try again.", close: "Close", fine: "No spam. We only write to you about your seat.", inst: "Already accepted? Install PeerCraft",
      c: { jewelry: "Jewelry", clothing: "Clothing", home: "Home & living", handmade_art: "Art & prints", bags: "Bags & purses", accessories: "Accessories",
        bath: "Bath & beauty", ceramics: "Ceramics", candles: "Candles", textiles: "Textiles", craft: "Craft supplies", paper: "Paper & party",
        wedding: "Weddings", kids: "Kids & baby", vintage: "Vintage", toys: "Toys & games", pets: "Pet supplies", shoes: "Shoes",
        books: "Books, films & music", electronics: "Electronics", other: "Other handmade", digital: "Digital products" } },
    tr: { cta: "Kurucu satıcı ol", kick: "İlk 100 satıcı", h: "İlk 100 satıcımıza ömür boyu ücretsiz.",
      p: "Dükkânını PeerCraft'ta aç, sitede 500 ürüne kadar aylık ücreti hiç ödeme. Karşılığında dükkânında en az 5 ürün tut ve ayda bir Instagram veya Pinterest'te paylaş. Kabul ettiğimiz her satıcıya uygulamayı biz göndeririz.",
      name: "Adın", email: "E-posta", cat: "Ne satıyorsun?", pick: "Bir kategori seç", link: "Dükkânın veya Instagram'ın (isteğe bağlı)",
      join: "Listeye katıl", wait: "Bekleme listesine katıl", left: "{t} yerden {n} yer kaldı", full: "Dolu: bekleme listesine girersin",
      ok: "Listedesin. Yakında uygulamayla birlikte sana yazacağız.", okWait: "Bu kategorinin bekleme listesindesin. Yer açılınca sana yazacağız.",
      check: "Neredeyse bitti: sana bir e-posta gönderdik. Başvurunu onaylamak için içindeki bağlantıya tıkla.", again: "Bu e-postayla zaten listedesin.", err: "Lütfen adını ve geçerli bir e-posta yaz (ğ, ü, ş, ı, ö, ç olmadan).", slow: "Çok fazla deneme. Lütfen bir saat sonra tekrar dene.",
      fail: "Bir şeyler ters gitti. Lütfen tekrar dene.", close: "Kapat", fine: "Spam yok. Sana yalnızca yerin hakkında yazarız.", inst: "Kabul edildin mi? PeerCraft'ı kur",
      c: { jewelry: "Takı", clothing: "Giyim", home: "Ev ve yaşam", handmade_art: "El yapımı sanat", bags: "Çanta ve cüzdan", accessories: "Aksesuar",
        bath: "Banyo ve güzellik", ceramics: "Seramik", candles: "Mum", textiles: "Tekstil", craft: "Hobi malzemeleri", paper: "Kırtasiye ve parti",
        wedding: "Düğün", kids: "Çocuk ve bebek", vintage: "Vintage", toys: "Oyun ve oyuncak", pets: "Evcil hayvan", shoes: "Ayakkabı",
        books: "Kitap, film ve müzik", electronics: "Elektronik", other: "Diğer el yapımı", digital: "Dijital ürünler" } },
    fr: { cta: "Devenir vendeur fondateur", kick: "100 premiers vendeurs", h: "Gratuit à vie pour nos 100 premiers vendeurs.",
      p: "Ouvrez votre boutique sur PeerCraft sans jamais payer l'abonnement mensuel, jusqu'à 500 annonces sur le site. En échange, gardez au moins 5 articles dans votre boutique et partagez-la sur Instagram ou Pinterest une fois par mois. Nous envoyons l'application à chaque vendeur accepté.",
      name: "Votre nom", email: "E-mail", cat: "Que vendez-vous ?", pick: "Choisissez une catégorie", link: "Votre boutique ou Instagram (facultatif)",
      join: "Rejoindre la liste", wait: "Rejoindre la liste d'attente", left: "{n} places sur {t}", full: "Complet : vous rejoignez la liste d'attente",
      ok: "Vous êtes sur la liste. Nous vous écrirons bientôt avec l'application.", okWait: "Vous êtes sur la liste d'attente de cette catégorie. Nous vous écrirons dès qu'une place se libère.",
      check: "Presque fini : nous vous avons envoyé un e-mail. Cliquez sur le lien pour confirmer votre demande.", again: "Vous êtes déjà sur la liste avec cet e-mail.", err: "Indiquez votre nom et un e-mail valide (sans accents).", slow: "Trop d'essais. Réessayez dans une heure.",
      fail: "Une erreur s'est produite. Réessayez.", close: "Fermer", fine: "Pas de spam. Nous vous écrivons seulement au sujet de votre place.", inst: "Déjà accepté ? Installer PeerCraft",
      c: { jewelry: "Bijoux", clothing: "Vêtements", home: "Maison et déco", handmade_art: "Art et impressions", bags: "Sacs", accessories: "Accessoires",
        bath: "Bain et beauté", ceramics: "Céramique", candles: "Bougies", textiles: "Textile", craft: "Fournitures créatives", paper: "Papeterie et fête",
        wedding: "Mariage", kids: "Enfants et bébés", vintage: "Vintage", toys: "Jeux et jouets", pets: "Animaux", shoes: "Chaussures",
        books: "Livres, films et musique", electronics: "Électronique", other: "Autre fait main", digital: "Produits numériques" } },
  };
  // The page sets <html lang> from the visitor's choice; read it each time so a language switch is followed.
  const curLang = () => { let l = document.documentElement.lang || ""; if (!l) try { l = localStorage.getItem("pc-lang") || ""; } catch (e) {} return (l || navigator.language || "en").slice(0, 2).toLowerCase(); };
  let lang = curLang(), t = T[lang] || T.en, c = t.c;
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

  const css = `
#pcf{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(10,14,12,.55);padding:16px;font-family:inherit}
#pcf.on{display:flex}
#pcf .bx{background:#fff;color:#17201c;border-radius:22px;max-width:460px;width:100%;padding:28px 26px 22px;box-shadow:0 30px 80px rgba(0,0,0,.35);position:relative;max-height:94vh;overflow:auto}
#pcf .x{position:absolute;top:12px;right:14px;border:0;background:none;font-size:26px;line-height:1;cursor:pointer;color:#666}
#pcf .k{display:inline-block;background:#123a32;color:#fff;border-radius:99px;padding:5px 12px;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
#pcf h2{font-size:26px;line-height:1.15;margin:14px 0 8px;text-transform:none;letter-spacing:-.01em;font-weight:800}
#pcf p{margin:0 0 16px;color:#4b5550;font-size:15px;line-height:1.45}
#pcf label{display:block;font-size:13px;font-weight:600;margin:10px 0 4px}
#pcf input,#pcf select{width:100%;box-sizing:border-box;border:1.5px solid #d6dbd8;border-radius:12px;padding:11px 12px;font:inherit;font-size:15px;background:#fff;color:#17201c}
#pcf input:focus,#pcf select:focus{outline:none;border-color:#123a32}
#pcf .s{font-size:13px;margin-top:6px;color:#2f7d5b;min-height:18px}
#pcf .s.f{color:#b0521c}
#pcf .go{width:100%;margin-top:16px;border:0;border-radius:99px;padding:14px;font:inherit;font-size:16px;font-weight:700;background:#123a32;color:#fff;cursor:pointer}
#pcf .go:disabled{opacity:.6;cursor:default}
#pcf .m{margin-top:10px;font-size:14px;min-height:20px}
#pcf .m.e{color:#b3261e}
#pcf .fine{font-size:12px;color:#7a837f;margin-top:8px;text-align:center}
#pcf .inst{display:block;text-align:center;margin-top:12px;font-size:14px;font-weight:600;color:#123a32}
#pcf .done{text-align:center;padding:24px 4px 8px;font-size:17px;line-height:1.45}
#pcf .done b{display:block;font-size:40px;margin-bottom:8px}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const box = document.createElement("div");
  box.id = "pcf";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  document.body.appendChild(box);
  const render = () => {
    lang = curLang(); t = T[lang] || T.en; c = t.c;
  box.innerHTML = `<div class="bx"><button class="x" type="button" aria-label="${esc(t.close)}">×</button>
<span class="k">${esc(t.kick)}</span><h2>${esc(t.h)}</h2><p>${esc(t.p)}</p>
<form novalidate><label for="pcf-n">${esc(t.name)}</label><input id="pcf-n" name="name" autocomplete="name" maxlength="80">
<label for="pcf-e">${esc(t.email)}</label><input id="pcf-e" name="email" type="email" autocomplete="email" maxlength="120">
<label for="pcf-c">${esc(t.cat)}</label><select id="pcf-c" name="category"><option value="">${esc(t.pick)}</option>${CATS.map(k => `<option value="${k}">${esc(c[k])}</option>`).join("")}</select>
<div class="s" id="pcf-s"></div>
<label for="pcf-l">${esc(t.link)}</label><input id="pcf-l" name="link" maxlength="200" placeholder="instagram.com/…">
<button class="go" type="submit">${esc(t.join)}</button><div class="m" id="pcf-m"></div><div class="fine">${esc(t.fine)}</div></form><a class="inst" href="/start/">${esc(t.inst)}</a></div>`;
    $(".x").addEventListener("click", close);
    $("#pcf-c").addEventListener("change", showSeat);
    $("form").addEventListener("submit", submit);
  };
  const $ = s => box.querySelector(s);
  let seats = null;
  const fill = (s, n, tot) => s.replace("{n}", n).replace("{t}", tot);
  const showSeat = () => {
    const k = $("#pcf-c").value, s = seats && seats[k], el = $("#pcf-s");
    el.className = "s"; el.textContent = "";
    $(".go").textContent = t.join;
    if (!s) return;
    if (s.left > 0) el.textContent = fill(t.left, s.left, s.total);
    else { el.className = "s f"; el.textContent = t.full; $(".go").textContent = t.wait; }
  };
  const loadSeats = () => fetch("/api/founders/seats").then(r => r.ok ? r.json() : null).then(d => { if (d) { seats = d.seats; showSeat(); } }).catch(() => {});
  const open = () => { render(); box.classList.add("on"); if (!seats) loadSeats(); else showSeat(); setTimeout(() => $("#pcf-n").focus(), 50); };
  const close = () => { box.classList.remove("on"); try { localStorage.setItem("pc-founders-seen", "1"); } catch (e) {} };
  box.addEventListener("click", e => { if (e.target === box) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && box.classList.contains("on")) close(); });
  async function submit(e) {
    e.preventDefault();
    const m = $("#pcf-m"), btn = $(".go");
    const body = { name: $("#pcf-n").value.trim(), email: $("#pcf-e").value.trim(), category: $("#pcf-c").value, link: $("#pcf-l").value.trim(), lang };
    m.className = "m e";
    if (!body.name || !/^[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/.test(body.email)) { m.textContent = t.err; return; }
    if (!body.category) { m.textContent = t.pick; return; }
    btn.disabled = true; m.textContent = "";
    try {
      const r = await fetch("/api/founders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { m.textContent = d.error === "name_email" ? t.err : d.error === "slow" ? t.slow : t.fail; btn.disabled = false; return; }
      try { localStorage.setItem("pc-founders-seen", "1"); } catch (e) {}
      $("form").outerHTML = `<div class="done"><b>${d.check ? "✉️" : d.waitlist ? "⏳" : "🎉"}</b>${esc(d.check ? t.check : d.again ? t.again : d.waitlist ? t.okWait : t.ok)}</div>`;
    } catch (err) { m.textContent = t.fail; btn.disabled = false; }
  }

  // Every download link opens the list instead; the app goes to accepted sellers.
  const relabel = () => {
    const tt = T[curLang()] || T.en;
    for (const a of document.querySelectorAll('a[href="/download"], [data-founders]')) {
      a.textContent = tt.cta;
      a.setAttribute("href", "#founders");
      a.setAttribute("data-founders", "");
    }
  };
  relabel();
  new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest('a[href="#founders"]');
    if (a) { e.preventDefault(); open(); }
  });
  if (location.hash === "#founders") open();
  // On the home page it opens by itself once, a few seconds after arriving.
  const home = location.pathname === "/" || location.pathname === "/index.html";
  let seen = false; try { seen = !!localStorage.getItem("pc-founders-seen"); } catch (e) {}
  if (home && !seen && location.hash !== "#founders") setTimeout(open, 4000);
  window.PeerCraftFounders = { open };
})();
