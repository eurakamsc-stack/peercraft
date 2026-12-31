// Texts for the modern Shop Manager home (views/Dashboard.svelte, Dec 30). Merged into i18n.ts.
export const EN12 = {
  dsWaiting: "{n} things are waiting for you today.", dsWaiting1: "1 thing is waiting for you today.", dsNothing: "Nothing is waiting for you today.",
  dsMore: "You earned {n} more than the period before.", dsLess: "You earned {n} less than the period before.",
  dsP7: "7 days", dsP30: "30 days", dsP365: "1 year",
  dsVsPrev: "Compared with the period before", dsAvg: "Average order {n}", dsConv: "Visits that became sales", dsConvP: "{n} of 100 visitors bought",
  dsNoVisits: "No visits counted yet", dsBuyers: "Buyers", dsBuyersP: "Different people who bought",
  dsSales: "Sales", dsSalesP: "Dashed line: the period before.", dsRunning: "Added up since the start of the period.", dsUntil: "Up to {n}", dsPrevShort: "Period before", dsEarn: "Earnings", dsOrders: "Orders", dsVisits: "Visits",
  dsNoChart: "Your sales will show here after your first order.",
  dsRecent: "Latest orders", dsAll: "All", dsNoOrders: "No orders yet. Share your shop link to get your first sale.",
  dsTop: "Top earners", dsListings: "Listings", dsSalesN: "{n} sales", dsNoTop: "Nothing sold in this period yet.",
  stLate: "Late", stShip: "To ship", stShipped: "Shipped", stDone: "Delivered", stWait: "Waiting", stCancel: "Cancelled",
  dsReviews: "{n} reviews", langLabel: "Language",
};
export const TR12: Record<keyof typeof EN12, string> = {
  dsWaiting: "Bugün {n} iş seni bekliyor.", dsWaiting1: "Bugün 1 iş seni bekliyor.", dsNothing: "Bugün seni bekleyen iş yok.",
  dsMore: "Önceki döneme göre {n} daha fazla kazandın.", dsLess: "Önceki döneme göre {n} daha az kazandın.",
  dsP7: "7 gün", dsP30: "30 gün", dsP365: "1 yıl",
  dsVsPrev: "Önceki döneme göre", dsAvg: "Ortalama sipariş {n}", dsConv: "Satışa dönen ziyaret", dsConvP: "100 ziyaretçiden {n} kişi aldı",
  dsNoVisits: "Henüz ziyaret sayılmadı", dsBuyers: "Alıcılar", dsBuyersP: "Satın alan farklı kişi",
  dsSales: "Satışlar", dsSalesP: "Kesik çizgi: önceki dönem.", dsRunning: "Dönem başından beri toplam.", dsUntil: "{n} tarihine kadar", dsPrevShort: "Önceki dönem", dsEarn: "Kazanç", dsOrders: "Sipariş", dsVisits: "Ziyaret",
  dsNoChart: "İlk siparişinden sonra satışların burada görünecek.",
  dsRecent: "Son siparişler", dsAll: "Tümü", dsNoOrders: "Henüz sipariş yok. İlk satış için dükkân bağlantını paylaş.",
  dsTop: "En çok kazandıranlar", dsListings: "Ürünler", dsSalesN: "{n} satış", dsNoTop: "Bu dönemde henüz satış yok.",
  stLate: "Geç kaldı", stShip: "Kargolanacak", stShipped: "Kargolandı", stDone: "Teslim edildi", stWait: "Bekliyor", stCancel: "İptal edildi",
  dsReviews: "{n} yorum", langLabel: "Dil",
};
