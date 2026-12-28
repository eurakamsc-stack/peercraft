// Texts for orders, messages and reviews kept from earlier big versions (history.ts). Merged into i18n.ts.
export const EN6 = {
  phSales: "Sales from version {n} ({m})", phPurchases: "Purchases from version {n} ({m})", phMessages: "Messages from version {n} ({m})",
  phNote: "Kept on this computer when the app moved to a new network. They can't be changed any more, but you can still read them.",
  phReviews: "Reviews", phStars: "{n} stars", phReply: "Your answer", phCancelled: "Cancelled", phRefunded: "Refunded {n}",
  phNoPrivate: "This computer had no safe place to lock them, so addresses, e-mails and message texts were not kept.",
  phDelete: "Delete this copy from this computer", phDeleteSure: "Press again to delete it for good (sales, purchases and messages of this version)",
  phDelivered: "Delivered", phWeb: "website", phShop: "Shop", phWith: "With", phMe: "You", phThem: "Them", phTracking: "Tracking",
};
export const TR6: Record<keyof typeof EN6, string> = {
  phSales: "{n} sürümünden satışlar ({m})", phPurchases: "{n} sürümünden alışverişler ({m})", phMessages: "{n} sürümünden mesajlar ({m})",
  phNote: "Uygulama yeni ağa geçerken bu bilgisayarda saklandı. Artık değiştirilemez ama okuyabilirsin.",
  phReviews: "Yorumlar", phStars: "{n} yıldız", phReply: "Senin cevabın", phCancelled: "İptal edildi", phRefunded: "{n} iade edildi",
  phNoPrivate: "Bu bilgisayarda onları kilitleyecek güvenli bir yer yoktu, bu yüzden adresler, e-postalar ve mesaj yazıları saklanmadı.",
  phDelete: "Bu kopyayı bu bilgisayardan sil", phDeleteSure: "Kalıcı olarak silmek için bir daha bas (bu sürümün satışları, alışverişleri ve mesajları)",
  phDelivered: "Teslim edildi", phWeb: "site", phShop: "Dükkân", phWith: "Kiminle", phMe: "Sen", phThem: "Karşı taraf", phTracking: "Takip",
};
