// Texts for "Close my shop" and removing PeerCraft (away.ts, views/CloseShop.svelte). Merged into i18n.ts.
export const EN8 = {
  csTitle: "Close my shop or remove PeerCraft",
  csOpen: "Your shop is open on peer-craft.com.",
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
  csClosed: "Dükkânın kapalı: site ve diğer insanların PeerCraft uygulamaları onu göstermiyor. Hiçbir şey silinmedi.",
  csHelp: "PeerCraft'ı Windows'tan veya Linux'tan (.deb) internete bağlıyken kaldırırsan dükkânın sitede kendiliğinden gizlenir. PeerCraft'ı yeniden kurup açınca geri gelir. Mac'te veya internet yokken uygulamayı kaldırmak kimseye haber vermez: önce \"Dükkânımı kapat\"a bas.",
  csOrders: "Kapatmadan önce: hâlâ açık siparişlerin dosyalarını ve kargolarını gönder, çünkü onları sadece senin uygulaman teslim edebilir. Alıcıların sipariş sayfaları ve indirmeleri çalışmaya devam eder.",
  csKeep: "Dükkânın bu bilgisayarda PeerCraft'ın veri klasöründe duruyor. Uygulamayı kaldırmak bu klasörü silmez. Onu da silersen dükkân ancak bir yedekten geri gelir (yukarıdaki Yedek).",
  csClose: "Dükkânımı kapat", csSure: "Dükkânın şimdi kapansın mı? Siteden ve diğer insanların uygulamalarından kaybolur. Buradan yeniden açabilirsin.",
  csYes: "Evet, kapat", csReopen: "Dükkânımı yeniden aç", csFail: "Site cevap vermedi. İnternetini kontrol edip yeniden dene.",
};
