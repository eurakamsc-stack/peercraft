// Terms, privacy and pricing texts for shops run in the browser (owner's OK: January 2, 2027).
// The Worker adds this file to /terms/, /privacy/ and /pricing/ only while the browser shop is open
// (web/src/sell.js, SELL_OPEN). pcSell(kind, texts) is called by those pages before they draw.
(function () {
  const P = {
    en: {
      date: "January 2, 2027",
      short: "Your address and your messages to a shop are locked for that shop. Other users cannot read them. If the shop is run in the browser, its key is kept on our server, so our server can open them for the shop (see section 12).",
      see: "For shops run in the browser, the key is kept on our server: see section 12.",
      hetzner: "Hetzner (Finland) hosts our server, including the keys of shops run in the browser.",
      sec: ["browser", "Shops run in the browser", [
        "A seller can run their shop in the desktop app or in the browser at peer-craft.com/sell. Each shop page says when a shop is run in the browser.",
        ["Desktop app: the shop's key stays on the seller's computer. Your address and messages are opened there, and nowhere else.",
          "Browser: the shop's key is kept on PeerCraft's server, so the shop can work from any browser. When the seller opens an order or a message, our server uses that key to open it and shows it to the seller. This means our server can technically read your address and messages to that shop."],
        "What we do with that: we open them only to show them to the seller. We do not read them ourselves, keep a separate readable copy, use them for ads, or sell or share them. Our server does not write addresses or messages to its logs.",
        "For the seller we keep: their e-mail address (for sign-in codes), when they signed in, and their app settings. If the seller closes their browser shop, we delete the e-mail address, the settings and the sign-in records. The shop's key stays locked on our server, because Holochain cannot erase a single key yet, and it is never used again. What is already on the PeerCraft network (listings, orders) stays there, as for any shop.",
        "When Holochain's browser tools are ready, the key goes back to the seller and this section will change. We will update this page before that happens."]],
    },
    tr: {
      date: "2 Ocak 2027",
      short: "Adresin ve bir dükkâna yazdığın mesajlar o dükkân için kilitlenir. Diğer kullanıcılar okuyamaz. Dükkân tarayıcıdan yönetiliyorsa anahtarı sunucumuzda durur; yani sunucumuz bunları dükkân için açabilir (12. bölüme bak).",
      see: "Tarayıcıdan yönetilen dükkânların anahtarı sunucumuzda durur: 12. bölüme bak.",
      hetzner: "Hetzner (Finlandiya), tarayıcıdan yönetilen dükkânların anahtarları dahil, sunucumuzu barındırır.",
      sec: ["browser", "Tarayıcıdan yönetilen dükkânlar", [
        "Satıcı dükkânını masaüstü uygulamadan ya da peer-craft.com/sell adresinde tarayıcıdan yönetebilir. Dükkân tarayıcıdan yönetiliyorsa dükkân sayfasında yazar.",
        ["Masaüstü uygulama: dükkânın anahtarı satıcının bilgisayarında kalır. Adresin ve mesajların orada açılır, başka hiçbir yerde açılmaz.",
          "Tarayıcı: dükkân her tarayıcıdan çalışabilsin diye anahtarı PeerCraft'ın sunucusunda tutulur. Satıcı bir siparişi ya da mesajı açınca sunucumuz o anahtarla açar ve satıcıya gösterir. Yani sunucumuz o dükkâna verdiğin adresi ve yazdığın mesajları teknik olarak okuyabilir."],
        "Bununla ne yaparız: bunları sadece satıcıya göstermek için açarız. Kendimiz okumayız, ayrıca okunabilir bir kopya saklamayız, reklamda kullanmayız, satmayız ve paylaşmayız. Sunucumuz adresleri ve mesajları kayıt dosyalarına yazmaz.",
        "Satıcı için tuttuklarımız: e-posta adresi (giriş kodları için), ne zaman giriş yaptığı ve uygulama ayarları. Satıcı tarayıcı dükkânını kapatırsa e-posta adresini, ayarları ve giriş kayıtlarını sileriz. Holochain henüz tek bir anahtarı silemediği için dükkânın anahtarı sunucumuzda kilitli kalır ve bir daha asla kullanılmaz. PeerCraft ağında olanlar (ilanlar, siparişler) her dükkânda olduğu gibi orada kalır.",
        "Holochain'in tarayıcı araçları hazır olunca anahtar satıcıya geri verilir ve bu bölüm değişir. O zamandan önce bu sayfayı güncelleriz."]],
    },
    fr: {
      date: "2 janvier 2027",
      short: "Votre adresse et vos messages à une boutique sont verrouillés pour cette boutique. Les autres utilisateurs ne peuvent pas les lire. Si la boutique est gérée dans le navigateur, sa clé est gardée sur notre serveur, qui peut donc les ouvrir pour la boutique (voir la section 12).",
      see: "Pour les boutiques gérées dans le navigateur, la clé est gardée sur notre serveur : voir la section 12.",
      hetzner: "Hetzner (Finlande) héberge notre serveur, y compris les clés des boutiques gérées dans le navigateur.",
      sec: ["browser", "Boutiques gérées dans le navigateur", [
        "Un vendeur peut gérer sa boutique dans l'application de bureau ou dans le navigateur, sur peer-craft.com/sell. La page de la boutique indique quand elle est gérée dans le navigateur.",
        ["Application de bureau : la clé de la boutique reste sur l'ordinateur du vendeur. Votre adresse et vos messages y sont ouverts, et nulle part ailleurs.",
          "Navigateur : la clé de la boutique est gardée sur le serveur de PeerCraft, pour que la boutique fonctionne depuis n'importe quel navigateur. Quand le vendeur ouvre une commande ou un message, notre serveur utilise cette clé pour l'ouvrir et le lui montrer. Notre serveur peut donc, techniquement, lire votre adresse et vos messages à cette boutique."],
        "Ce que nous en faisons : nous les ouvrons uniquement pour les montrer au vendeur. Nous ne les lisons pas nous-mêmes, n'en gardons pas de copie lisible à part, ne les utilisons pas pour la publicité, ne les vendons pas et ne les partageons pas. Notre serveur n'écrit ni adresses ni messages dans ses journaux.",
        "Pour le vendeur, nous gardons : son adresse courriel (pour les codes de connexion), ses dates de connexion et ses réglages. Si le vendeur ferme sa boutique dans le navigateur, nous supprimons l'adresse courriel, les réglages et les connexions. La clé de la boutique reste verrouillée sur notre serveur, car Holochain ne permet pas encore d'effacer une seule clé, et elle n'est plus jamais utilisée. Ce qui est déjà sur le réseau PeerCraft (annonces, commandes) y reste, comme pour toute boutique.",
        "Quand les outils de navigateur de Holochain seront prêts, la clé reviendra au vendeur et cette section changera. Nous mettrons cette page à jour avant."]],
    },
  };
  const S = {
    en: ["Running your shop in the browser", "A shop can also be run in the browser; its key is then kept on our server (see “Running your shop in the browser” below).", [
      "You can run your shop in the desktop app or in the browser. You can switch from the browser to the app at any time, for free: make a backup in Settings, then restore it in the app.",
      "In the browser, PeerCraft keeps your shop's key on its server for you. You agree that our server uses it to sign what you do in your shop (listings, orders, messages) and to open orders and messages for you.",
      "You sign in with a code sent to your e-mail. Keep your e-mail account safe: anyone who can read it can sign in to your shop.",
      "Your shop stays on the PeerCraft network when you close the page. Automatic delivery of digital files and automatic replies run only while your shop page is open.",
      "If our server is down, you cannot manage your shop in the browser until it is back. Your listings stay visible on the network meanwhile.",
      "You can close your browser shop in Settings. We then take your shop off PeerCraft, delete your sign-in and settings from our server, and never use its key again. Make a backup first: without the backup or the key, a closed browser shop cannot be brought back.",
      "When Holochain's browser tools are ready, we will offer to hand the key back to you. We will tell you before anything changes."]],
    tr: ["Dükkânını tarayıcıdan yönetmek", "Dükkân tarayıcıdan da yönetilebilir; o zaman anahtarı sunucumuzda durur (aşağıda “Dükkânını tarayıcıdan yönetmek” bölümüne bak).", [
      "Dükkânını masaüstü uygulamadan ya da tarayıcıdan yönetebilirsin. Tarayıcıdan uygulamaya istediğin zaman ücretsiz geçebilirsin: Ayarlar'da yedek al, sonra uygulamada geri yükle.",
      "Tarayıcıda dükkânının anahtarını PeerCraft senin için sunucusunda tutar. Sunucumuzun bu anahtarla dükkânında yaptıklarını (ilan, sipariş, mesaj) imzalamasını ve sipariş ile mesajları senin için açmasını kabul edersin.",
      "E-postana gelen kodla giriş yaparsın. E-posta hesabını iyi koru: onu okuyabilen herkes dükkânına girebilir.",
      "Sayfayı kapatınca dükkânın PeerCraft ağında kalır. Dijital dosyaların kendiliğinden teslimi ve otomatik cevaplar yalnızca dükkân sayfan açıkken çalışır.",
      "Sunucumuz çalışmazsa, düzelene kadar dükkânını tarayıcıdan yönetemezsin. İlanların bu sırada ağda görünmeye devam eder.",
      "Tarayıcı dükkânını Ayarlar'dan kapatabilirsin. O zaman dükkânını PeerCraft'tan kaldırır, giriş bilgini ve ayarlarını sunucumuzdan siler, anahtarını bir daha asla kullanmayız. Önce yedek al: yedek ya da anahtar olmadan kapatılan tarayıcı dükkânı geri gelmez.",
      "Holochain'in tarayıcı araçları hazır olunca anahtarı sana geri vermeyi önereceğiz. Bir şey değişmeden önce sana haber veririz."]],
    fr: ["Gérer votre boutique dans le navigateur", "Une boutique peut aussi être gérée dans le navigateur ; sa clé est alors gardée sur notre serveur (voir « Gérer votre boutique dans le navigateur » ci-dessous).", [
      "Vous pouvez gérer votre boutique dans l'application de bureau ou dans le navigateur. Vous pouvez passer du navigateur à l'application à tout moment, gratuitement : faites une sauvegarde dans les Réglages, puis restaurez-la dans l'application.",
      "Dans le navigateur, PeerCraft garde pour vous la clé de votre boutique sur son serveur. Vous acceptez que notre serveur l'utilise pour signer ce que vous faites dans votre boutique (annonces, commandes, messages) et pour ouvrir pour vous les commandes et les messages.",
      "Vous vous connectez avec un code envoyé à votre adresse courriel. Protégez bien ce compte : toute personne qui peut le lire peut entrer dans votre boutique.",
      "Votre boutique reste sur le réseau PeerCraft quand vous fermez la page. La livraison automatique des fichiers numériques et les réponses automatiques ne fonctionnent que lorsque la page de votre boutique est ouverte.",
      "Si notre serveur est en panne, vous ne pouvez pas gérer votre boutique dans le navigateur jusqu'à son retour. Vos annonces restent visibles sur le réseau pendant ce temps.",
      "Vous pouvez fermer votre boutique dans les Réglages. Nous retirons alors votre boutique de PeerCraft, supprimons votre connexion et vos réglages de notre serveur et n'utilisons plus jamais sa clé. Faites d'abord une sauvegarde : sans la sauvegarde ou la clé, une boutique fermée ne peut pas être rétablie.",
      "Quand les outils de navigateur de Holochain seront prêts, nous vous proposerons de vous rendre la clé. Nous vous préviendrons avant tout changement."]],
  };
  const M = {
    en: { h: "Two ways to run your shop", c: ["", "Desktop app", "Browser"], r: [["Install", "Windows, Mac or Linux", "Nothing, any browser"], ["Your shop's key", "On your own computer", "Kept for you on our server"], ["Start in", "About 20 minutes", "About 2 minutes"], ["Up to 100 listings", "$5 a month", "$9.99 a month"], ["Up to 500 listings", "$10 a month", "$14.99 a month"], ["Up to 1,000 listings", "$20 a month", "$24.99 a month"], ["Commission", "0%", "0%"]],
      q: [["Why does the browser cost more?", "In the app, your own computer does the work: it keeps your shop on the network and does the locking and signing. In the browser, our server does that work for you, all day, for every browser shop. That server, its backups and the e-mails with your sign-in codes cost us money each month, so the browser way costs a little more."], ["Can I switch from the browser to the app?", "Yes, at any time and for free. Make a backup in Settings and restore it in the app. Your shop, listings and shop link come with you."]],
      n: "First 3 months free both ways. The first 100 founding sellers are free for life, whichever way they choose." },
    tr: { h: "Dükkânını yönetmenin iki yolu", c: ["", "Masaüstü uygulama", "Tarayıcı"], r: [["Kurulum", "Windows, Mac ya da Linux", "Yok, her tarayıcıda açılır"], ["Dükkânının anahtarı", "Kendi bilgisayarında", "Senin için sunucumuzda"], ["Başlama süresi", "Yaklaşık 20 dakika", "Yaklaşık 2 dakika"], ["100 ürüne kadar", "ayda 5 $", "ayda 9,99 $"], ["500 ürüne kadar", "ayda 10 $", "ayda 14,99 $"], ["1.000 ürüne kadar", "ayda 20 $", "ayda 24,99 $"], ["Komisyon", "%0", "%0"]],
      q: [["Tarayıcı neden daha pahalı?", "Uygulamada işi kendi bilgisayarın yapar: dükkânını ağda tutar, kilitler ve imzalar. Tarayıcıda bu işi her tarayıcı dükkânı için bütün gün bizim sunucumuz yapar. O sunucu, yedekleri ve giriş kodu e-postaları bize her ay para tutar; bu yüzden tarayıcı biraz daha pahalı."], ["Tarayıcıdan uygulamaya geçebilir miyim?", "Evet, istediğin zaman ve ücretsiz. Ayarlar'da yedek al, uygulamada geri yükle. Dükkânın, ilanların ve dükkân bağlantın seninle gelir."]],
      n: "İki yolda da ilk 3 ay bedava. İlk 100 kurucu satıcı hangi yolu seçerse seçsin ömür boyu ücretsiz." },
    fr: { h: "Deux façons de gérer votre boutique", c: ["", "Application de bureau", "Navigateur"], r: [["Installation", "Windows, Mac ou Linux", "Aucune, dans tout navigateur"], ["La clé de votre boutique", "Sur votre ordinateur", "Gardée pour vous sur notre serveur"], ["Démarrage", "Environ 20 minutes", "Environ 2 minutes"], ["Jusqu'à 100 annonces", "5 $ par mois", "9,99 $ par mois"], ["Jusqu'à 500 annonces", "10 $ par mois", "14,99 $ par mois"], ["Jusqu'à 1 000 annonces", "20 $ par mois", "24,99 $ par mois"], ["Commission", "0 %", "0 %"]],
      q: [["Pourquoi le navigateur coûte-t-il plus cher ?", "Dans l'application, votre ordinateur fait le travail : il garde votre boutique sur le réseau, chiffre et signe. Dans le navigateur, notre serveur le fait pour vous, toute la journée, pour chaque boutique. Ce serveur, ses sauvegardes et les courriels avec vos codes de connexion nous coûtent de l'argent chaque mois ; cette façon coûte donc un peu plus."], ["Puis-je passer du navigateur à l'application ?", "Oui, à tout moment et gratuitement. Faites une sauvegarde dans les Réglages et restaurez-la dans l'application. Votre boutique, vos annonces et le lien de votre boutique vous suivent."]],
      n: "Les 3 premiers mois sont gratuits dans les deux cas. Les 100 premiers vendeurs fondateurs ont la gratuité à vie, quelle que soit la façon choisie." },
  };
  const sec = (d, id) => d.s.find(x => x[0] === id);
  function legal(kind, D) {
    for (const l of ["en", "tr", "fr"]) {
      const d = D[l]; if (!d) continue;
      if (kind === "privacy") {
        const p = P[l];
        d.date = p.date; d.short[1] = p.short;
        // Where the page says that only the shop's own computer can open something.
        for (const id of ["orders", "messages", "public"]) sec(d, id)[2].push(p.see);
        sec(d, "helpers")[2][0].push(p.hetzner);
        d.s.push(p.sec);
      } else if (kind === "terms") {
        const [h, see, list] = S[l];
        d.date = P[l].date; sec(d, "what")[2].splice(2, 0, see);
        d.s.push(["browser", h, [list]]);
      }
    }
  }
  const mk = (t, x, c) => { const e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; };
  function pricing(T) {
    for (const l of ["en", "tr", "fr"]) if (T[l]) T[l].faq = [...(T[l].faq || T.en.faq), ...M[l].q];
    const box = mk("section"); box.id = "ways";
    box.append(Object.assign(mk("style"), { textContent: "#ways .wt{overflow-x:auto}#ways table{border-collapse:collapse;width:100%;max-width:860px;font-size:17px}#ways th,#ways td{text-align:left;padding:13px 16px 13px 0;border-bottom:1px solid currentColor;border-color:color-mix(in srgb,currentColor 18%,transparent);vertical-align:top}#ways td:first-child{opacity:.7}#ways p{margin:18px 0 0;opacity:.8}" }));
    const inner = mk("div"); box.append(inner);
    document.getElementById("plans").after(box);
    const draw = () => {
      const m = M[document.documentElement.lang] || M.en, t = mk("table"), tr = (c, tag) => { const r = mk("tr"); r.append(...c.map(x => mk(tag, x))); return r; };
      t.append(tr(m.c, "th"), ...m.r.map(r => tr(r, "td")));
      const w = mk("div", null, "wt"); w.append(t);
      inner.replaceChildren(mk("h2", m.h), w, mk("p", m.n));
    };
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
    draw();
  }
  window.pcSell = (kind, D) => (kind === "pricing" ? pricing(D) : legal(kind, D));
})();
