// Texts for "Close my shop" and removing PeerCraft (away.ts, views/CloseShop.svelte). Merged into i18n.ts.
export const EN8 = {
  csTitle: "Close my shop or remove PeerCraft",
  csOpen: "Your shop is open on peer-craft.com.",
  csPaused: "PeerCraft paused your shop, so buyers can't see it now. Nothing is deleted: you can finish open orders, answer messages and download your backup.", csPausedAsk: "Write to PeerCraft",
  csClosed: "Your shop is closed: the website and other people's PeerCraft apps don't show it. Nothing is deleted.",
  csHelp: "If you remove PeerCraft from Windows, or from Linux (.deb), while online, your shop is hidden on the website by itself. It comes back when you install PeerCraft again and open it. On a Mac, or offline, removing the app tells nobody: press \"Close my shop\" first.",
  csOrders: "Before you close: send the files and parcels of orders that are still open, because only your app can deliver them. Buyers keep their order pages and downloads.",
  csKeep: "Your shop lives in PeerCraft's data folder on this computer. Removing the app keeps that folder. If you delete it too, the shop can only come back from a backup (Backup above).",
  csClose: "Close my shop", csSure: "Close your shop now? It disappears from the website and from other people's apps. You can open it again here.",
  csYes: "Yes, close it", csReopen: "Open my shop again", csFail: "The website did not answer. Check your internet and try again.",
};
export const TR8: Record<keyof typeof EN8, string> = {
  csTitle: "Dükkânımı kapat veya PeerCraft'ı kaldır",
  csOpen: "Dükkânın peer-craft.com'da açık.",
  csPaused: "PeerCraft dükkânını durdurdu, alıcılar şu an göremiyor. Hiçbir şey silinmedi: açık siparişlerini bitirebilir, mesajlara cevap verebilir ve yedeğini indirebilirsin.", csPausedAsk: "PeerCraft'a yaz",
  csClosed: "Dükkânın kapalı: site ve diğer insanların PeerCraft uygulamaları onu göstermiyor. Hiçbir şey silinmedi.",
  csHelp: "PeerCraft'ı Windows'tan veya Linux'tan (.deb) internete bağlıyken kaldırırsan dükkânın sitede kendiliğinden gizlenir. PeerCraft'ı yeniden kurup açınca geri gelir. Mac'te veya internet yokken uygulamayı kaldırmak kimseye haber vermez: önce \"Dükkânımı kapat\"a bas.",
  csOrders: "Kapatmadan önce: hâlâ açık siparişlerin dosyalarını ve kargolarını gönder, çünkü onları sadece senin uygulaman teslim edebilir. Alıcıların sipariş sayfaları ve indirmeleri çalışmaya devam eder.",
  csKeep: "Dükkânın bu bilgisayarda PeerCraft'ın veri klasöründe duruyor. Uygulamayı kaldırmak bu klasörü silmez. Onu da silersen dükkân ancak bir yedekten geri gelir (yukarıdaki Yedek).",
  csClose: "Dükkânımı kapat", csSure: "Dükkânın şimdi kapansın mı? Siteden ve diğer insanların uygulamalarından kaybolur. Buradan yeniden açabilirsin.",
  csYes: "Evet, kapat", csReopen: "Dükkânımı yeniden aç", csFail: "Site cevap vermedi. İnternetini kontrol edip yeniden dene.",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FR8: Record<keyof typeof EN8, string> = {
  csTitle: "Fermer ma boutique ou désinstaller PeerCraft",
  csOpen: "Votre boutique est ouverte sur peer-craft.com.",
  csPaused: "PeerCraft a mis votre boutique en pause : les acheteurs ne la voient pas pour le moment. Rien n'est supprimé : vous pouvez terminer vos commandes, répondre aux messages et télécharger votre sauvegarde.", csPausedAsk: "Écrire à PeerCraft",
  csClosed: "Votre boutique est fermée : le site web et les applications PeerCraft des autres ne l'affichent plus. Rien n'est supprimé.",
  csHelp: "Si vous désinstallez PeerCraft de Windows ou de Linux (.deb) en étant connecté, votre boutique est masquée sur le site web toute seule. Elle revient quand vous réinstallez PeerCraft et l'ouvrez. Sur un Mac, ou hors ligne, désinstaller l'application ne prévient personne : appuyez d'abord sur « Fermer ma boutique ».",
  csOrders: "Avant de fermer : envoyez les fichiers et les colis des commandes encore ouvertes, car seule votre application peut les livrer. Les acheteurs gardent leurs pages de commande et leurs téléchargements.",
  csKeep: "Votre boutique vit dans le dossier de données de PeerCraft sur cet ordinateur. Désinstaller l'application garde ce dossier. Si vous le supprimez aussi, la boutique ne peut revenir qu'à partir d'une sauvegarde (Sauvegarde ci-dessus).",
  csClose: "Fermer ma boutique",
  csSure: "Fermer votre boutique maintenant ? Elle disparaît du site web et des applications des autres. Vous pourrez la rouvrir ici.",
  csYes: "Oui, la fermer",
  csReopen: "Rouvrir ma boutique",
  csFail: "Le site web n'a pas répondu. Vérifiez votre connexion Internet et réessayez.",
};
