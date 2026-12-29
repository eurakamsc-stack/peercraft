// Texts added with app 1.0.1 (refunded late orders, late-rule retry, recovery copy notes, own-backup
// warning, AI text by click). Merged into i18n.ts.
export const EN12 = {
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
