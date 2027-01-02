// Texts added with app 1.0.1 (refunded late orders, late-rule retry, recovery copy notes, own-backup
// warning, AI text by click). Merged into i18n.ts.
export const EN12 = {
  oAccount: "Sign out or close shop",
  oCloseTab: "Close shop",
  lateClosed: "The buyer's money has gone back. Do not send this order.",
  lrCantAsk: "peer-craft.com couldn't be asked about the rule for late orders yet. With a new shop this can take a few minutes; without internet it can't work. It is tried again by itself.",
  lrAgain: "Try again",
  lrNotSaved: "The rule couldn't be saved on peer-craft.com, so Stripe was not opened. Check your internet and try again in a few minutes.",
  rkPhotosFirst: "Your shop has too many photos for the copy: it holds only the first photos of each listing, not the extra photos and videos. Keep a full backup file too (below).",
  rkPhotosNone: "Your shop has too many photos for the copy: photos and videos are not in it. Keep a full backup file too (below), or your listings could come back without photos.",
  bkOwnOnly: "Only restore a backup file you made yourself. A file from someone else is not safe to load.",
  rkOwnOnly: "Only type a key you made yourself. Never use a key someone else gave you.",
  lwAboutWithAi: "Write it with AI",
  lwAboutSends: "The button sends your answers and your first 3 photos to peer-craft.com, where an AI (Claude) writes the text. Nothing is sent before you press it.",
};
export const TR12: Record<keyof typeof EN12, string> = {
  oAccount: "Çıkış ve dükkânı kapat",
  oCloseTab: "Dükkânı kapat",
  lateClosed: "Alıcının parası geri gitti. Bu siparişi gönderme.",
  lrCantAsk: "Geciken sipariş kuralı için peer-craft.com'a henüz ulaşılamadı. Yeni açılan dükkânda bu birkaç dakika sürebilir; internet yoksa çalışmaz. Kendiliğinden tekrar denenir.",
  lrAgain: "Tekrar dene",
  lrNotSaved: "Kural peer-craft.com'a kaydedilemedi, bu yüzden Stripe açılmadı. İnternetini kontrol et ve birkaç dakika sonra tekrar dene.",
  rkPhotosFirst: "Dükkânında kopyaya sığmayacak kadar çok fotoğraf var: kopyada her ürünün sadece ilk fotoğrafları duruyor, ek fotoğraflar ve videolar yok. Aşağıdan tam yedek dosyası da al.",
  rkPhotosNone: "Dükkânında kopyaya sığmayacak kadar çok fotoğraf var: fotoğraflar ve videolar kopyada yok. Aşağıdan tam yedek dosyası da al, yoksa ürünlerin fotoğrafsız geri gelebilir.",
  bkOwnOnly: "Sadece kendi aldığın yedek dosyasını geri yükle. Başkasının verdiği dosyayı yüklemek güvenli değildir.",
  rkOwnOnly: "Sadece kendi oluşturduğun anahtarı yaz. Başkasının verdiği anahtarı asla kullanma.",
  lwAboutWithAi: "Yapay zekâ yazsın",
  lwAboutSends: "Bu düğme cevaplarını ve ilk 3 fotoğrafını peer-craft.com'a gönderir; metni orada bir yapay zekâ (Claude) yazar. Sen basmadan hiçbir şey gönderilmez.",
};
export const FR12: Record<keyof typeof EN12, string> = {
  oAccount: "Se déconnecter ou fermer",
  oCloseTab: "Fermer la boutique",
  lateClosed: "L'argent a été rendu à l'acheteur. N'envoyez pas cette commande.",
  lrCantAsk: "Impossible de joindre peer-craft.com pour la règle des commandes en retard. Avec une nouvelle boutique, cela peut prendre quelques minutes ; sans Internet, cela ne peut pas marcher. Un nouvel essai se fait tout seul.",
  lrAgain: "Réessayer",
  lrNotSaved: "La règle n'a pas pu être enregistrée sur peer-craft.com, donc Stripe ne s'est pas ouvert. Vérifiez votre connexion et réessayez dans quelques minutes.",
  rkPhotosFirst: "Votre boutique a trop de photos pour la copie : elle ne garde que les premières photos de chaque annonce, sans les photos supplémentaires ni les vidéos. Gardez aussi un fichier de sauvegarde complet (ci-dessous).",
  rkPhotosNone: "Votre boutique a trop de photos pour la copie : les photos et les vidéos n'y sont pas. Gardez aussi un fichier de sauvegarde complet (ci-dessous), sinon vos annonces pourraient revenir sans photos.",
  bkOwnOnly: "Ne restaurez qu'un fichier de sauvegarde que vous avez créé vous-même. Charger le fichier de quelqu'un d'autre n'est pas sûr.",
  rkOwnOnly: "Ne saisissez qu'une clé que vous avez créée vous-même. N'utilisez jamais une clé donnée par quelqu'un d'autre.",
  lwAboutWithAi: "Écrire avec l'IA",
  lwAboutSends: "Ce bouton envoie vos réponses et vos 3 premières photos à peer-craft.com, où une IA (Claude) écrit le texte. Rien n'est envoyé avant que vous appuyiez.",
};
