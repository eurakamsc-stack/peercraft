// Browser version only (VITE_TARGET=web): texts that talk about "the app" or "your computer"
// where the browser seller has neither. Merged over the normal texts in i18n.ts.
export const ENWEB = {
  autoDeliver: "Check and deliver new sales automatically while this page is open",
  rkFailed: "The last copy couldn't be sent. It will try again by itself while this page is open.",
  bkFullHelp: "This file is a full copy of your shop: listings, past orders with buyers' addresses, messages and your settings. Keep it safe. It also lets you move your shop to the desktop app.",
  hq4: "Does my computer need to be on?",
  ha4: "No. Your shop stays on the PeerCraft network when you close this page. Only automatic delivery of digital files and automatic replies wait until you open it again.",
  // A shop run in the browser costs more than one run from the desktop app (we keep it running).
  // The prices are in web/src/members.js (WEB_TIERS).
  vitHelp: "A shop run in the browser is free for the first 3 months, then $9.99 a month for up to 100 listings ($14.99 up to 500, $24.99 up to 1,000), because we keep your shop running for you. With the free desktop app it starts at $5 a month.",
  csTitle: "Hide my shop for a while",
  csHelp: "Takes your shop off the website and out of other people's apps. Nothing is deleted: you can open it again here at any time.",
  csOrders: "Before you hide it: send the files and parcels of orders that are still open. Buyers keep their order pages and downloads.",
  csKeep: "Your listings, orders and settings stay as they are.",
  rkOffHelp: "PeerCraft keeps a locked copy of your shop and renews it while this page is open. With your recovery key you can open your shop again in another place, for example in the desktop app. The copy opens only with your key.",
  vitMonth: "Join for $9.99 a month",
  // The app's footer says "no central server": not true for a shop whose key we keep.
  sloganSub: "PeerCraft runs on Holochain: shops and buyers deal with each other directly, and we take no cut. While your shop is in the browser we run it for you; you can take it to your own computer at any time.",
  fNoMiddle: "No middleman between you and your buyers. No cut.",
};
export const TRWEB: typeof ENWEB = {
  autoDeliver: "Bu sayfa açıkken yeni satışları kendiliğinden kontrol et ve teslim et",
  rkFailed: "Son kopya gönderilemedi. Bu sayfa açıkken kendiliğinden yeniden dener.",
  bkFullHelp: "Bu dosya dükkânının tam kopyası: ilanlar, alıcı adresleriyle geçmiş siparişler, mesajlar ve ayarların. Güvenli bir yerde sakla. Dükkânını masaüstü uygulamaya taşımak için de bu dosya kullanılır.",
  hq4: "Bilgisayarımın açık kalması gerekiyor mu?",
  ha4: "Hayır. Bu sayfayı kapatınca da dükkânın PeerCraft ağında kalır. Yalnızca dijital dosyaların kendiliğinden teslimi ve otomatik cevaplar, sayfayı yeniden açınca yapılır.",
  vitHelp: "Tarayıcıdan yönetilen dükkân ilk 3 ay bedava, sonra 100 ürüne kadar ayda $9,99 (500'e kadar $14,99, 1.000'e kadar $24,99), çünkü dükkânını senin yerine biz çalışır tutuyoruz. Ücretsiz masaüstü uygulamayla ayda $5'dan başlar.",
  csTitle: "Dükkânımı bir süre gizle",
  csHelp: "Dükkânını siteden ve başkalarının uygulamalarından kaldırır. Hiçbir şey silinmez: istediğin zaman buradan yeniden açabilirsin.",
  csOrders: "Gizlemeden önce: hâlâ açık siparişlerin dosyalarını ve kargolarını gönder. Alıcılar sipariş sayfalarını ve indirmelerini korur.",
  csKeep: "İlanların, siparişlerin ve ayarların olduğu gibi kalır.",
  rkOffHelp: "PeerCraft dükkânının kilitli bir kopyasını saklar ve bu sayfa açıkken yeniler. Kurtarma anahtarınla dükkânını başka bir yerde, örneğin masaüstü uygulamada, yeniden açabilirsin. Kopyayı yalnızca senin anahtarın açar.",
  vitMonth: "Aylık $9,99 ile katıl",
  sloganSub: "PeerCraft Holochain üzerinde çalışır: dükkânlar ve alıcılar doğrudan anlaşır, biz komisyon almayız. Dükkânın tarayıcıdayken onu senin yerine biz çalıştırırız; istediğin zaman kendi bilgisayarına taşıyabilirsin.",
  fNoMiddle: "Alıcınla arana kimse girmez. Komisyon yok.",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FRWEB: typeof ENWEB = {
  autoDeliver: "Vérifier et livrer automatiquement les nouvelles ventes tant que cette page est ouverte",
  rkFailed: "La dernière copie n'a pas pu être envoyée. Elle réessaiera toute seule tant que cette page est ouverte.",
  bkFullHelp: "Ce fichier est une copie complète de votre boutique : fiches, anciennes commandes avec l'adresse des acheteurs, messages et réglages. Gardez-le en lieu sûr. Il vous permet aussi de déplacer votre boutique vers l'application de bureau.",
  hq4: "Mon ordinateur doit-il rester allumé ?",
  ha4: "Non. Votre boutique reste sur le réseau PeerCraft quand vous fermez cette page. Seules la livraison automatique des fichiers numériques et les réponses automatiques attendent que vous la rouvriez.",
  vitHelp: "Une boutique gérée dans le navigateur est gratuite les 3 premiers mois, puis coûte 9,99 $ par mois jusqu'à 100 annonces (14,99 $ jusqu'à 500, 24,99 $ jusqu'à 1 000), car nous faisons tourner votre boutique pour vous. Avec l'application de bureau gratuite, c'est à partir de 5 $ par mois.",
  csTitle: "Masquer ma boutique un moment",
  csHelp: "Retire votre boutique du site et des applications des autres. Rien n'est supprimé : vous pouvez la rouvrir ici à tout moment.",
  csOrders: "Avant de la masquer : envoyez les fichiers et les colis des commandes encore ouvertes. Les acheteurs gardent leurs pages de commande et leurs téléchargements.",
  csKeep: "Vos fiches, commandes et réglages restent tels quels.",
  rkOffHelp: "PeerCraft garde une copie verrouillée de votre boutique et la renouvelle tant que cette page est ouverte. Avec votre clé de récupération, vous pouvez rouvrir votre boutique ailleurs, par exemple dans l'application de bureau. Seule votre clé ouvre la copie.",
  vitMonth: "S'abonner pour 9,99 $ par mois",
  sloganSub: "PeerCraft fonctionne sur Holochain : boutiques et acheteurs traitent directement, sans commission. Tant que votre boutique est dans le navigateur, nous la faisons tourner pour vous ; vous pouvez la déplacer sur votre ordinateur à tout moment.",
  fNoMiddle: "Personne entre vous et vos acheteurs. Pas de commission.",
};
