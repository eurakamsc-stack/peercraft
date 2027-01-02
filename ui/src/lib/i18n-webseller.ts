// Browser version only (VITE_TARGET=web): texts that talk about "the app" or "your computer"
// where the browser seller has neither. Merged over the normal texts in i18n.ts.
export const ENWEB = {
  autoDeliver: "Check and deliver new sales automatically while this page is open",
  rkFailed: "The last copy couldn't be sent. It will try again by itself while this page is open.",
  bkFullHelp: "This file is a full copy of your shop: listings, past orders with buyers' addresses, messages and your settings. Keep it safe. It also lets you move your shop to the desktop app.",
  hq4: "Does my computer need to be on?",
  ha4: "No. Your shop stays on the PeerCraft network when you close this page. Only automatic delivery of digital files and automatic replies wait until you open it again.",
  // A shop run in the browser costs more than one run from the desktop app (we keep it running).
  // Example price on the test site; the real price is not decided yet.
  vitHelp: "A shop run in the browser is free for the first 3 months, then $9.99 a month for up to 100 listings ($14.99 up to 500, $24.99 up to 1,000), because we keep your shop running for you. With the free desktop app it starts at $5 a month.",
  vitMonth: "Join for $9.99 a month",
};
export const TRWEB: typeof ENWEB = {
  autoDeliver: "Bu sayfa açıkken yeni satışları kendiliğinden kontrol et ve teslim et",
  rkFailed: "Son kopya gönderilemedi. Bu sayfa açıkken kendiliğinden yeniden dener.",
  bkFullHelp: "Bu dosya dükkânının tam kopyası: ilanlar, alıcı adresleriyle geçmiş siparişler, mesajlar ve ayarların. Güvenli bir yerde sakla. Dükkânını masaüstü uygulamaya taşımak için de bu dosya kullanılır.",
  hq4: "Bilgisayarımın açık kalması gerekiyor mu?",
  ha4: "Hayır. Bu sayfayı kapatınca da dükkânın PeerCraft ağında kalır. Yalnızca dijital dosyaların kendiliğinden teslimi ve otomatik cevaplar, sayfayı yeniden açınca yapılır.",
  vitHelp: "Tarayıcıdan yönetilen dükkân ilk 3 ay bedava, sonra 100 ürüne kadar ayda $9,99 (500'e kadar $14,99, 1.000'e kadar $24,99), çünkü dükkânını senin yerine biz çalışır tutuyoruz. Ücretsiz masaüstü uygulamayla ayda $5'dan başlar.",
  vitMonth: "Aylık $9,99 ile katıl",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FRWEB: typeof ENWEB = {
  autoDeliver: "Vérifier et livrer automatiquement les nouvelles ventes tant que cette page est ouverte",
  rkFailed: "La dernière copie n'a pas pu être envoyée. Elle réessaiera toute seule tant que cette page est ouverte.",
  bkFullHelp: "Ce fichier est une copie complète de votre boutique : fiches, anciennes commandes avec l'adresse des acheteurs, messages et réglages. Gardez-le en lieu sûr. Il vous permet aussi de déplacer votre boutique vers l'application de bureau.",
  hq4: "Mon ordinateur doit-il rester allumé ?",
  ha4: "Non. Votre boutique reste sur le réseau PeerCraft quand vous fermez cette page. Seules la livraison automatique des fichiers numériques et les réponses automatiques attendent que vous la rouvriez.",
  vitHelp: "Une boutique gérée dans le navigateur est gratuite les 3 premiers mois, puis coûte 9,99 $ par mois jusqu'à 100 annonces (14,99 $ jusqu'à 500, 24,99 $ jusqu'à 1 000), car nous faisons tourner votre boutique pour vous. Avec l'application de bureau gratuite, c'est à partir de 5 $ par mois.",
  vitMonth: "S'abonner pour 9,99 $ par mois",
};
