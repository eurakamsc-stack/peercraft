"""Writes public/roadmap/index.html: the public PeerCraft roadmap for sellers, in English, Turkish
and French; other languages see English. Edit the texts here, change DATE, then run this file.
Only write what is decided or really being built; mark plans without a date as such."""
import html, json, os
HERE = os.path.dirname(os.path.abspath(__file__))

UI = {
 "en": dict(title="Roadmap", date="December 28, 2026", upd="Last updated", short="In short",
            ideas="Something missing? Tell us on the Ideas page.", ideasBtn="Share an idea"),
 "tr": dict(title="Yol haritası", date="28 Aralık 2026", upd="Son güncelleme", short="Kısaca",
            ideas="Eksik bir şey mi var? Fikirler sayfasında bize söyle.", ideasBtn="Fikrini yaz"),
 "fr": dict(title="Feuille de route", date="28 décembre 2026", upd="Dernière mise à jour", short="En bref",
            ideas="Il manque quelque chose ? Dites-le-nous sur la page Idées.", ideasBtn="Proposer une idée"),
}

# Each section: (id, tag kind, tag text, title, [items])
# tag kind: live | now | next | plan | later
DATA = {
 "en": dict(lead="What we are building for sellers, in plain words. Plans can change: what sellers and buyers ask for decides what comes next.",
  short=["The app is free and we take 0% of your sales.", "Safety comes first: banned items are stopped before they reach the website.", "App updates come bundled, so you do not have to update often.", "Before any update that needs a new install, we tell you well in advance."],
  s=[
  ("live", "live", "Already here", "What you can use today", ["Your own shop, on your computer and on the PeerCraft network.", "Buyers pay you directly by card, PayPal or HOT. No commission.", "Buyers can order in their browser on peer-craft.com, without the app.", "Gift cards, reviews, free downloads and refunds.", "Buyers can write to your shop from the website."]),
  ("now", "now", "Working on it now", "Safety", ["New listings and new shops are checked before the website shows them.", "Anything doubtful waits for a person to look at it. Nothing is deleted by a machine.", "A “Report” link on every listing and shop.", "Clearer rules about what may not be sold.", "Real sales are never blocked: there is no limit for a shop or for the site. Only one person placing hundreds of orders in the same shop is slowed down."]),
  ("next", "next", "Next app update", "Small improvements", ["A clear “Starting, please wait” screen instead of a dark window while the app starts.", "Preparation so that your orders, reviews and messages can come with you to the big update."]),
  ("big", "plan", "Planned, no date yet", "Big update: PeerCraft 1.0", ["Everyone installs the app once more. We will tell you well before.", "Your orders, reviews and messages come with you.", "Stronger protection against spam on the network.", "Blocking that really keeps a blocked person away.", "Shop and listing lists that stay fast with thousands of shops."]),
  ("later", "later", "Later", "Ideas we are studying", ["A community credit that buyers and sellers can use. Sellers are always paid in real money.", "Opening and managing your shop from the browser, still on Holochain, once that technology is ready.", "Running the PeerCraft server on Holo hosting."]),
  ]),
 "tr": dict(lead="Satıcılar için neler yapıyoruz, sade bir dille. Planlar değişebilir: sırayı satıcıların ve alıcıların istekleri belirler.",
  short=["Uygulama ücretsiz ve satışlarından %0 alıyoruz.", "Önce güvenlik: yasak ürünler siteye çıkmadan durduruluyor.", "Uygulama güncellemeleri toplu çıkıyor, sık sık güncellemen gerekmiyor.", "Yeniden kurulum gerektiren bir güncellemeden önce sana çok önceden haber veriyoruz."],
  s=[
  ("live", "live", "Şimdi var", "Bugün kullanabildiklerin", ["Kendi dükkânın, kendi bilgisayarında ve PeerCraft ağında.", "Alıcılar sana doğrudan kart, PayPal veya HOT ile öder. Komisyon yok.", "Alıcılar uygulama olmadan, peer-craft.com'da tarayıcıdan sipariş verebilir.", "Hediye kartları, yorumlar, ücretsiz indirmeler ve iadeler.", "Alıcılar siteden dükkânına mesaj yazabilir."]),
  ("now", "now", "Şu an üzerinde çalışıyoruz", "Güvenlik", ["Yeni ilanlar ve yeni dükkânlar, site göstermeden önce kontrol ediliyor.", "Şüpheli olan, bir insan bakana kadar bekler. Makine hiçbir şeyi silmez.", "Her ilanda ve dükkânda “Şikâyet et” bağlantısı.", "Nelerin satılamayacağına dair daha açık kurallar.", "Gerçek satışlar asla engellenmez: bir dükkân veya site için sınır yok. Sadece aynı dükkânda yüzlerce sipariş veren tek bir kişi yavaşlatılır."]),
  ("next", "next", "Sonraki uygulama güncellemesi", "Küçük iyileştirmeler", ["Uygulama açılırken karanlık pencere yerine açık bir “Açılıyor, lütfen bekleyin” ekranı.", "Siparişlerin, yorumların ve mesajların büyük güncellemeye seninle gelebilsin diye hazırlık."]),
  ("big", "plan", "Planlandı, tarihi henüz yok", "Büyük güncelleme: PeerCraft 1.0", ["Herkes uygulamayı bir kez daha kurar. Sana çok önceden haber veririz.", "Siparişlerin, yorumların ve mesajların seninle gelir.", "Ağda spama karşı daha güçlü koruma.", "Engellenen kişiyi gerçekten uzak tutan engelleme.", "Binlerce dükkânda da hızlı kalan dükkân ve ilan listeleri."]),
  ("later", "later", "Daha sonra", "Üzerinde düşündüğümüz fikirler", ["Alıcıların ve satıcıların kullanabileceği bir topluluk kredisi. Satıcılara her zaman gerçek para ödenir.", "Dükkânını tarayıcıdan açıp yönetmek, yine Holochain üzerinde, bu teknoloji hazır olunca.", "PeerCraft sunucusunu Holo barındırmaya taşımak."]),
  ]),
 "fr": dict(lead="Ce que nous construisons pour les vendeurs, en mots simples. Les plans peuvent changer : ce que demandent les vendeurs et les acheteurs décide de la suite.",
  short=["L'application est gratuite et nous prenons 0 % de vos ventes.", "La sécurité d'abord : les articles interdits sont arrêtés avant d'arriver sur le site.", "Les mises à jour de l'application sont groupées : pas besoin de mettre à jour souvent.", "Avant toute mise à jour qui demande une nouvelle installation, nous vous prévenons longtemps à l'avance."],
  s=[
  ("live", "live", "Déjà là", "Ce que vous pouvez utiliser aujourd'hui", ["Votre propre boutique, sur votre ordinateur et sur le réseau PeerCraft.", "Les acheteurs vous paient directement par carte, PayPal ou HOT. Sans commission.", "Les acheteurs peuvent commander dans leur navigateur sur peer-craft.com, sans l'application.", "Cartes-cadeaux, avis, téléchargements gratuits et remboursements.", "Les acheteurs peuvent écrire à votre boutique depuis le site."]),
  ("now", "now", "En cours", "Sécurité", ["Les nouvelles annonces et les nouvelles boutiques sont vérifiées avant que le site les affiche.", "Ce qui est douteux attend qu'une personne le regarde. Aucune machine ne supprime quoi que ce soit.", "Un lien « Signaler » sur chaque annonce et chaque boutique.", "Des règles plus claires sur ce qu'il est interdit de vendre.", "Les vraies ventes ne sont jamais bloquées : aucune limite pour une boutique ni pour le site. Seule une personne qui passe des centaines de commandes dans la même boutique est ralentie."]),
  ("next", "next", "Prochaine mise à jour de l'application", "Petites améliorations", ["Un écran clair « Démarrage, veuillez patienter » au lieu d'une fenêtre sombre au démarrage.", "Une préparation pour que vos commandes, avis et messages vous suivent lors de la grande mise à jour."]),
  ("big", "plan", "Prévu, pas encore de date", "Grande mise à jour : PeerCraft 1.0", ["Tout le monde réinstalle l'application une fois. Nous vous prévenons longtemps avant.", "Vos commandes, avis et messages vous suivent.", "Une meilleure protection contre le spam sur le réseau.", "Un blocage qui tient vraiment à l'écart la personne bloquée.", "Des listes de boutiques et d'annonces qui restent rapides avec des milliers de boutiques."]),
  ("later", "later", "Plus tard", "Idées à l'étude", ["Un crédit communautaire utilisable par les acheteurs et les vendeurs. Les vendeurs sont toujours payés en vrai argent.", "Ouvrir et gérer votre boutique depuis le navigateur, toujours sur Holochain, quand cette technologie sera prête.", "Faire tourner le serveur PeerCraft sur l'hébergement Holo."]),
  ]),
}

PAGE = r'''<!DOCTYPE html>
<html lang="en">
<head>
<!-- Generated by web/tools/build_roadmap.py -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__ · PeerCraft</title>
<meta name="description" content="__LEAD__">
<link rel="icon" href="/brand/peercraft-logo-black.svg" type="image/svg+xml"><link rel="canonical" href="https://peer-craft.com/roadmap/">
<meta property="og:type" content="website"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="__TITLE__ · PeerCraft"><meta property="og:description" content="__LEAD__"><meta property="og:url" content="https://peer-craft.com/roadmap/"><meta property="og:image" content="https://peer-craft.com/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;800&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;background:#111;color:#fff;font:17px/1.6 "Inter Tight",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:3px solid #ff5b1f;outline-offset:2px}
.head{background:#fff;color:#111}
.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:40px;padding:clamp(40px,6vw,90px) 3.4vw clamp(40px,4vw,60px)}
h1{font-weight:800;font-size:clamp(42px,8vw,128px);letter-spacing:-.05em;line-height:.9;margin:0;text-transform:uppercase}
.hero p{margin:0;color:#555;font-size:19px;line-height:1.45;max-width:38ch}
.hero small{display:block;margin-top:10px;font-size:14px;color:#6b6b6b}
main{padding:clamp(40px,5vw,76px) 3.4vw 90px;max-width:1100px}
.short{background:#ff5b1f;color:#111;border-radius:22px;padding:28px 30px 26px;margin-bottom:56px}
.short h2{font-size:22px;margin:0 0 12px}
.short ul{margin:0;padding-left:1.1em;font-size:18px;font-weight:500;line-height:1.45}.short li{margin:0 0 8px}
.steps{position:relative;padding-left:44px}
.steps::before{content:"";position:absolute;left:11px;top:8px;bottom:8px;width:2px;background:#2c2c2e}
section{position:relative;padding-bottom:30px;margin-bottom:30px;border-bottom:1px solid #2c2c2e}
section:last-of-type{border-bottom:0}
section::before{content:"";position:absolute;left:-41px;top:6px;width:16px;height:16px;border-radius:50%;background:#111;border:3px solid #555}
section.live::before{background:#3ddc84;border-color:#3ddc84}section.now::before{background:#ff5b1f;border-color:#ff5b1f}section.next::before{border-color:#ffb020}
.tag{display:inline-block;font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;border-radius:99px;padding:4px 12px;margin-bottom:10px;background:#2c2c2e;color:#d2d2d2}
.live .tag{background:#173d27;color:#7ff0ab}.now .tag{background:#ff5b1f;color:#111}.next .tag{background:#3a2c0b;color:#ffcf6b}
h2{font-weight:600;font-size:clamp(24px,2.2vw,32px);letter-spacing:-.03em;line-height:1.15;margin:0 0 14px}
section ul{margin:0;padding-left:1.15em;color:#d2d2d2}section li{margin-bottom:8px}section li::marker{color:#ff5b1f}
.ideas{display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;background:#1b1b1d;border-radius:18px;padding:22px 26px;margin-top:20px;font-size:18px}
.ideas a{font-weight:600;text-decoration:none;background:#fff;color:#111;border-radius:99px;padding:12px 24px}
footer{padding:20px 3.4vw 26px;overflow:hidden}
footer .big{font-weight:800;font-size:clamp(40px,min(15.4vw,calc((100vw - 60px)/6)),270px);letter-spacing:.03em;line-height:.8;text-transform:uppercase;white-space:nowrap;text-align:center;padding-left:.03em}footer .big .bp{color:#fff}footer .big .bc{color:#ff5b1f}
.foot{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:26px;font-size:14px;color:#9a9a9a}.foot .fg{display:contents}.foot .fg>b{display:none}@media (max-width:560px){.foot{display:grid;grid-template-columns:1fr 1fr;gap:22px 18px;justify-content:start;font-size:14px}.foot .fg{display:block}.foot .fg>b{display:block;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#ff5b1f;margin-bottom:8px;font-weight:600}.foot .fg a{display:block;padding:3px 0}.foot>span{grid-row:2;font-size:12px;color:#666;border-top:1px solid #2a2a2a;padding-top:14px}.foot>span:last-child{text-align:right}}
@media (max-width:860px){.hero{flex-direction:column;align-items:flex-start}}
@media (max-width:560px){.hero,main,footer{padding-left:18px;padding-right:18px}.short{padding:22px 20px}.steps{padding-left:34px}.steps::before{left:7px}section::before{left:-34px}}
</style>
</head>
<body>
<div class="head">
<header id="pchead"></header>
<div class="hero"><h1 id="h1">__TITLE__</h1><p><span id="lead">__LEAD__</span><small id="date">__DATE__</small></p></div>
</div>
<main id="body">__STATIC__</main>
<footer><div class="big" style="padding:0"><img src="/brand/peercraft-logo.svg" alt="Peer Craft" width="1030" height="325" loading="lazy" style="display:block;width:102.79%;max-width:none;height:auto;margin:-1.9% 0 -1.6% -1.65%"></div><div class="foot"><span>Built on Holochain</span><div class="fg"><b>Shop</b><a href="/help/">Help</a><a href="/ideas/">Ideas</a><a href="/roadmap/">Roadmap</a><a href="/contact/">Contact us</a></div><div class="fg"><b>Rules</b><a href="/terms/">Terms</a><a href="/privacy/">Privacy</a><a href="/prohibited/">Banned items</a></div><span>© 2026 PeerCraft</span></div></footer>
<script src="/nav.js"></script>
<script src="/social.js" defer></script>
<script src="/visit.js" defer></script>
<script>
const UI=__UI__,D=__DATA__;
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
const list=a=>{const u=el("ul");u.append(...a.map(x=>el("li",x)));return u};
function set(l){const u=UI[l]||UI.en,d=D[l]||D.en;document.documentElement.lang=D[l]?l:"en";
document.title=u.title+" · PeerCraft";document.getElementById("h1").textContent=u.title;
document.getElementById("lead").textContent=d.lead;document.getElementById("date").textContent=u.upd+": "+u.date;
const s=el("div");s.className="short";s.append(el("h2",u.short),list(d.short));
const st=el("div");st.className="steps";
st.append(...d.s.map(([id,k,tag,h,items])=>{const e=el("section");e.id=id;e.className=k;const t=el("span",tag);t.className="tag";e.append(t,el("h2",h),list(items));return e}));
const i=el("div");i.className="ideas";const a=el("a",u.ideasBtn);a.href="/ideas/";i.append(el("span",u.ideas),a);
document.getElementById("body").replaceChildren(s,st,i)}
pcHeader(document.getElementById("pchead"),"",set);
</script>
</body>
</html>
'''

def static(d, u):
    e = html.escape
    ul = lambda a: "<ul>" + "".join(f"<li>{e(x)}</li>" for x in a) + "</ul>"
    out = f'<div class="short"><h2>{e(u["short"])}</h2>{ul(d["short"])}</div><div class="steps">'
    for k, kind, tag, h, items in d["s"]:
        out += f'<section id="{k}" class="{kind}"><span class="tag">{e(tag)}</span><h2>{e(h)}</h2>{ul(items)}</section>'
    return out + f'</div><div class="ideas"><span>{e(u["ideas"])}</span><a href="/ideas/">{e(u["ideasBtn"])}</a></div>'

ref = DATA["en"]
for l, d in DATA.items():  # the three languages must have the same shape
    assert [x[:2] for x in d["s"]] == [x[:2] for x in ref["s"]], l
    assert [len(x[4]) for x in d["s"]] == [len(x[4]) for x in ref["s"]], l
    assert len(d["short"]) == len(ref["short"]), l
js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
page = PAGE
for k, v in {"__TITLE__": UI["en"]["title"], "__LEAD__": html.escape(ref["lead"]),
             "__DATE__": UI["en"]["upd"] + ": " + UI["en"]["date"], "__STATIC__": static(ref, UI["en"]),
             "__UI__": js(UI), "__DATA__": js(DATA)}.items():
    page = page.replace(k, v)
out = os.path.join(HERE, "..", "public", "roadmap", "index.html")
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, "w", encoding="utf-8").write(page)
