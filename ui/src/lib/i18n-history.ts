// Texts for orders, messages and reviews kept from earlier big versions (history.ts). Merged into i18n.ts.
export const EN7 = {
  phSales: "Sales from version {n} ({m})", phPurchases: "Purchases from version {n} ({m})", phMessages: "Messages from version {n} ({m})",
  phNote: "Kept on this computer when the app moved to a new network. They can't be changed any more, but you can still read them.",
  phReviews: "Reviews", phStars: "{n} stars", phReply: "Your answer", phCancelled: "Cancelled", phRefunded: "Refunded {n}",
  phNoteWeb: "Kept in your account when PeerCraft moved to a new network. They can't be changed any more, but you can still read them.",
  phDeleteWeb: "Delete this copy",
  phNoPrivate: "This computer had no safe place to lock them, so addresses, e-mails and message texts were not kept.",
  phDelete: "Delete this copy from this computer", phDeleteSure: "Press again to delete it for good (sales, purchases and messages of this version)",
  phDelivered: "Delivered", phWeb: "website", phShop: "Shop", phWith: "With", phMe: "You", phThem: "Them", phTracking: "Tracking",
};
export const TR7: Record<keyof typeof EN7, string> = {
  phSales: "{n} sürümünden satışlar ({m})", phPurchases: "{n} sürümünden alışverişler ({m})", phMessages: "{n} sürümünden mesajlar ({m})",
  phNote: "Uygulama yeni ağa geçerken bu bilgisayarda saklandı. Artık değiştirilemez ama okuyabilirsin.",
  phReviews: "Yorumlar", phStars: "{n} yıldız", phReply: "Senin cevabın", phCancelled: "İptal edildi", phRefunded: "{n} iade edildi",
  phNoteWeb: "PeerCraft yeni ağa geçerken hesabında saklandı. Artık değiştirilemez ama okuyabilirsin.",
  phDeleteWeb: "Bu kopyayı sil",
  phNoPrivate: "Bu bilgisayarda onları kilitleyecek güvenli bir yer yoktu, bu yüzden adresler, e-postalar ve mesaj yazıları saklanmadı.",
  phDelete: "Bu kopyayı bu bilgisayardan sil", phDeleteSure: "Kalıcı olarak silmek için bir daha bas (bu sürümün satışları, alışverişleri ve mesajları)",
  phDelivered: "Teslim edildi", phWeb: "site", phShop: "Dükkân", phWith: "Kiminle", phMe: "Sen", phThem: "Karşı taraf", phTracking: "Takip",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FR7: Record<keyof typeof EN7, string> = {
  phSales: "Ventes de la version {n} ({m})",
  phPurchases: "Achats de la version {n} ({m})",
  phMessages: "Messages de la version {n} ({m})",
  phNote: "Gardés sur cet ordinateur quand l'application est passée à un nouveau réseau. Ils ne peuvent plus être modifiés, mais vous pouvez toujours les lire.",
  phReviews: "Avis",
  phStars: "{n} étoiles",
  phReply: "Votre réponse",
  phCancelled: "Annulée",
  phRefunded: "Remboursé {n}",
  phNoteWeb: "Gardés dans votre compte quand PeerCraft est passé à un nouveau réseau. Ils ne peuvent plus être modifiés, mais vous pouvez toujours les lire.",
  phDeleteWeb: "Supprimer cette copie",
  phNoPrivate: "Cet ordinateur n'avait pas d'endroit sûr pour les verrouiller : les adresses, les courriels et le texte des messages n'ont donc pas été gardés.",
  phDelete: "Supprimer cette copie de cet ordinateur",
  phDeleteSure: "Appuyez de nouveau pour la supprimer définitivement (ventes, achats et messages de cette version)",
  phDelivered: "Livrée",
  phWeb: "site web",
  phShop: "Boutique",
  phWith: "Avec",
  phMe: "Vous",
  phThem: "L'autre personne",
  phTracking: "Suivi",
};
