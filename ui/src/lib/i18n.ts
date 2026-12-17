import { derived, writable } from "svelte/store";

const en = {
  discover: "Discover", myShop: "My shop", orders: "My orders", sales: "Sales", settings: "Payment settings",
  search: "Search for jewelry, ceramics, templates, music…", all: "All",
  templates: "Templates", ebooks: "E-books", music: "Music", fonts: "Fonts", art: "Printable art", courses: "Courses",
  emptyShelves: "No products yet. Open a shop and list the first one.", noMatch: "Nothing matches that search.",
  by: "by", instant: "Instant download", reviews: "Reviews", noReviews: "No reviews yet.",
  buy: "Buy with HOT", yourProduct: "This is your product.", back: "Back",
  payTitle: "Pay the seller", payStep1: "Send exactly this amount of HOT to the seller's wallet:",
  payStep2: "Then paste the transaction ID and your wallet address below.",
  payWallet: "Pay with browser wallet", walletMissing: "No browser wallet here. Pay from any wallet and paste the transaction ID.",
  yourWallet: "Your wallet address (the one you paid from)", txId: "Transaction ID (0x…)", placeOrder: "Place order",
  ordered: "Order placed. The file unlocks as soon as the seller's app confirms the payment.",
  copy: "Copy", copied: "Copied",
  openShop: "Open your shop", shopName: "Shop name", shopDesc: "About your shop", payoutWallet: "Payout wallet (receives HOT)",
  useWallet: "Use my browser wallet", logo: "Logo (optional)", create: "Create shop", save: "Save",
  editShop: "Edit shop", addProduct: "Add a product", title: "Title", description: "Description", price: "Price in HOT",
  category: "Category", cover: "Cover image", file: "File to sell (max 3 MB)", publish: "List product",
  fileAttached: "File attached", noFile: "No file yet: buyers will see this product once you attach its file.", replaceFile: "Replace file",
  delete: "Delete", yourProducts: "Your products", none: "None yet.",
  noOrders: "You have not bought anything yet.", waiting: "Waiting for the seller to confirm payment",
  ready: "Ready to download", download: "Download", review: "Leave a review", send: "Send", thanks: "Thanks for your review.",
  noSales: "No sales yet.", buyer: "Buyer wallet", check: "Check payment & deliver", delivered: "Delivered",
  autoDeliver: "Check and deliver new sales automatically while the app is open",
  pending: "Payment not confirmed yet", dupTx: "This transaction was already used for another order",
  net: "Network", token: "Token contract", rpc: "Payment check server (RPC)", reset: "Use HOT on Ethereum mainnet",
  testnet: "Use Sepolia test network", netNote: "Change these only for testing. Buyers and sellers must use the same settings.",
  impTitle: "Import from another marketplace", impHelp: "Export your listings as a CSV file from Etsy (Shop Manager → Settings → Options → Download Data), Shopify, Amazon, WooCommerce or Gumroad, then choose it here. Digital files are not part of those exports: attach each file afterwards. Products appear to buyers once their file is attached.",
  impFile: "CSV file", impEmpty: "This file has no listings.", impColumns: "Check which column is which",
  col_title: "Title", col_description: "Description", col_price: "Price", col_currency: "Currency", col_image: "Image URL", col_tags: "Tags / category",
  impRate: "How many HOT for one unit of your current currency? You can change each price later.",
  impGo: "Import {n} products", impDone: "Imported {n} products. Now attach a file to each one.", impNoImg: "{n} photos could not be copied; add covers by hand.",
  needShop: "Open your shop first.", saving: "Saving…", errors: "Something went wrong",
  jewelry: "Jewelry", ceramics: "Ceramics", candles: "Candles", textiles: "Knitwear & textiles", accessories: "Bags & accessories", home: "Home & living", handmade_art: "Handmade art", other: "Other handmade",
  kindDigital: "Digital file", kindPhysical: "Handmade item (shipped)", shipping: "Shipping in HOT (0 = free)", stock: "Items in stock (empty = no limit)",
  shipsTo: "Ships to (country codes like TR, DE, US; empty = worldwide)", processing: "Days to prepare before shipping",
  freeShipping: "Free shipping", plusShipping: "+ {n} HOT shipping", soldOut: "Sold out", left: "{n} left", worldwide: "Ships worldwide", shipsOnly: "Ships to: {n}", readyIn: "Ships in {n} days",
  quantity: "Quantity", total: "Total", address: "Delivery address (name, street, city, postcode, country)", addressNote: "Encrypted: only the seller can read it.",
  shipFile: "Shipped by post", paidShip: "Paid: ready to ship", carrier: "Carrier", tracking: "Tracking number", note: "Note to buyer (optional)",
  markShipped: "Mark as shipped", shipped: "Shipped", shipTo: "Ship to", waitingShip: "Waiting for the seller to ship", trackingInfo: "Tracking",
  noFileNeeded: "Shipped by you: no file needed.",
  manager: "Shop Manager", dashboard: "Dashboard", listings: "Listings", ordersShipping: "Orders & shipping", purchases: "Purchases",
  viewWindow: "Shop window", hello: "Hello {n}!", salesN: "{n} sales", activeN: "{n} active listings", noRating: "No reviews yet",
  topTasks: "Top tasks", toCheck: "{n} orders waiting for a payment check", toShip: "{n} orders to ship", soldOutN: "{n} items sold out",
  needFile: "{n} digital listings without a file", lowStock: "{n} items with 2 or fewer left", allClear: "Nothing waiting. Nice work.",
  tasksNote: "Tasks show work from your whole shop history.", stats: "Statistics", period: "Period", d7: "Last 7 days", d30: "Last 30 days", d365: "Last 12 months",
  statOrders: "Orders", statRevenue: "Revenue", statItems: "Items sold", statBuyers: "Buyers", recent: "Recent activity", noActivity: "No orders yet.",
  advisor: "Shop advisor", tipWallet: "Add a payout wallet", tipWalletP: "Buyers can only pay you once your shop has a wallet address.",
  tipLogo: "Add a shop logo", tipLogoP: "Shops with a logo look more trustworthy in the shop window.",
  tipFirst: "List your first product", tipFirstP: "Add something handmade or digital. It shows up for buyers right away.",
  tipImport: "Bring your listings from Etsy", tipImportP: "Upload the CSV file Etsy gives you and your products come across in one go.",
  tipShip: "Say where you ship", tipShipP: "Leave countries empty to ship worldwide, or list the countries you send to.",
  tipReview: "Ask happy buyers for a review", tipReviewP: "Reviews help new buyers trust your shop.", go: "Open", paidOrders: "paid",
  openShopFirst: "Open your shop to see your dashboard.", toShipShort: "To ship",

};
type Dict = typeof en;
const tr: Dict = {
  discover: "Keşfet", myShop: "Mağazam", orders: "Siparişlerim", sales: "Satışlarım", settings: "Ödeme ayarları",
  search: "Takı, seramik, şablon, müzik ara…", all: "Tümü",
  templates: "Şablonlar", ebooks: "E-kitaplar", music: "Müzik", fonts: "Fontlar", art: "Basılabilir sanat", courses: "Kurslar",
  emptyShelves: "Henüz ürün yok. Bir mağaza açıp ilk ürünü ekle.", noMatch: "Bu aramaya uygun ürün yok.",
  by: "satıcı:", instant: "Anında indirme", reviews: "Yorumlar", noReviews: "Henüz yorum yok.",
  buy: "HOT ile satın al", yourProduct: "Bu senin ürünün.", back: "Geri",
  payTitle: "Satıcıya öde", payStep1: "Satıcının cüzdanına tam olarak bu kadar HOT gönder:",
  payStep2: "Sonra işlem numarasını ve cüzdan adresini aşağıya yapıştır.",
  payWallet: "Tarayıcı cüzdanıyla öde", walletMissing: "Burada tarayıcı cüzdanı yok. Herhangi bir cüzdandan öde ve işlem numarasını yapıştır.",
  yourWallet: "Cüzdan adresin (ödemeyi yaptığın)", txId: "İşlem numarası (0x…)", placeOrder: "Siparişi ver",
  ordered: "Sipariş verildi. Satıcının uygulaması ödemeyi doğrulayınca dosya açılacak.",
  copy: "Kopyala", copied: "Kopyalandı",
  openShop: "Mağazanı aç", shopName: "Mağaza adı", shopDesc: "Mağazan hakkında", payoutWallet: "Ödeme cüzdanı (HOT alır)",
  useWallet: "Tarayıcı cüzdanımı kullan", logo: "Logo (isteğe bağlı)", create: "Mağazayı oluştur", save: "Kaydet",
  editShop: "Mağazayı düzenle", addProduct: "Ürün ekle", title: "Başlık", description: "Açıklama", price: "HOT cinsinden fiyat",
  category: "Kategori", cover: "Kapak görseli", file: "Satılacak dosya (en fazla 3 MB)", publish: "Ürünü yayınla",
  fileAttached: "Dosya ekli", noFile: "Henüz dosya yok: dosyayı ekleyince ürün alıcılara görünür.", replaceFile: "Dosyayı değiştir",
  delete: "Sil", yourProducts: "Ürünlerin", none: "Henüz yok.",
  noOrders: "Henüz bir şey satın almadın.", waiting: "Satıcının ödemeyi doğrulaması bekleniyor",
  ready: "İndirmeye hazır", download: "İndir", review: "Yorum yaz", send: "Gönder", thanks: "Yorumun için teşekkürler.",
  noSales: "Henüz satış yok.", buyer: "Alıcı cüzdanı", check: "Ödemeyi kontrol et ve teslim et", delivered: "Teslim edildi",
  autoDeliver: "Uygulama açıkken yeni satışları otomatik kontrol et ve teslim et",
  pending: "Ödeme henüz onaylanmadı", dupTx: "Bu işlem numarası başka bir siparişte kullanılmış",
  net: "Ağ", token: "Token sözleşmesi", rpc: "Ödeme kontrol sunucusu (RPC)", reset: "Ethereum ana ağında HOT kullan",
  testnet: "Sepolia test ağını kullan", netNote: "Bunları sadece test için değiştir. Alıcı ve satıcı aynı ayarları kullanmalı.",
  impTitle: "Başka bir pazar yerinden aktar", impHelp: "İlanlarını Etsy (Shop Manager → Settings → Options → Download Data), Shopify, Amazon, WooCommerce veya Gumroad'dan CSV dosyası olarak indir ve burada seç. Dijital dosyalar bu dışa aktarımlarda yer almaz: her ürüne dosyasını sonra ekle. Ürünler dosyası eklenince alıcılara görünür.",
  impFile: "CSV dosyası", impEmpty: "Bu dosyada ilan yok.", impColumns: "Hangi sütunun ne olduğunu kontrol et",
  col_title: "Başlık", col_description: "Açıklama", col_price: "Fiyat", col_currency: "Para birimi", col_image: "Görsel linki", col_tags: "Etiketler / kategori",
  impRate: "Şu anki para biriminin 1 birimi kaç HOT olsun? Her fiyatı sonra değiştirebilirsin.",
  impGo: "{n} ürünü aktar", impDone: "{n} ürün aktarıldı. Şimdi her birine dosyasını ekle.", impNoImg: "{n} fotoğraf kopyalanamadı, kapakları elle ekle.",
  needShop: "Önce mağazanı aç.", saving: "Kaydediliyor…", errors: "Bir şeyler ters gitti",
  jewelry: "Takı", ceramics: "Seramik", candles: "Mumlar", textiles: "Örgü ve tekstil", accessories: "Çanta ve aksesuar", home: "Ev ve yaşam", handmade_art: "El yapımı sanat", other: "Diğer el yapımı",
  kindDigital: "Dijital dosya", kindPhysical: "El yapımı ürün (kargoyla)", shipping: "HOT cinsinden kargo (0 = ücretsiz)", stock: "Stok adedi (boş = sınırsız)",
  shipsTo: "Gönderilen ülkeler (TR, DE, US gibi kodlar; boş = tüm dünya)", processing: "Kargoya vermeden önce hazırlık günü",
  freeShipping: "Ücretsiz kargo", plusShipping: "+ {n} HOT kargo", soldOut: "Tükendi", left: "{n} adet kaldı", worldwide: "Tüm dünyaya gönderim", shipsOnly: "Gönderim: {n}", readyIn: "{n} günde kargoda",
  quantity: "Adet", total: "Toplam", address: "Teslimat adresi (ad, sokak, şehir, posta kodu, ülke)", addressNote: "Şifrelenir: yalnızca satıcı okuyabilir.",
  shipFile: "Kargoyla gönderilir", paidShip: "Ödendi: kargoya hazır", carrier: "Kargo firması", tracking: "Takip numarası", note: "Alıcıya not (isteğe bağlı)",
  markShipped: "Kargoya verildi olarak işaretle", shipped: "Kargoda", shipTo: "Gönderim adresi", waitingShip: "Satıcının kargolaması bekleniyor", trackingInfo: "Kargo takibi",
  noFileNeeded: "Sen kargolayacaksın: dosya gerekmez.",
  manager: "Mağaza yöneticisi", dashboard: "Kontrol paneli", listings: "Ürünler", ordersShipping: "Siparişler ve kargo", purchases: "Satın aldıklarım",
  viewWindow: "Vitrin", hello: "Merhaba {n}!", salesN: "{n} satış", activeN: "{n} aktif ürün", noRating: "Henüz yorum yok",
  topTasks: "Önemli işler", toCheck: "{n} siparişin ödemesi kontrol bekliyor", toShip: "{n} sipariş kargolanacak", soldOutN: "{n} ürün tükendi",
  needFile: "{n} dijital üründe dosya yok", lowStock: "{n} üründe 2 veya daha az kaldı", allClear: "Bekleyen iş yok. Harika.",
  tasksNote: "İşler mağazanın tüm geçmişinden gösterilir.", stats: "İstatistikler", period: "Dönem", d7: "Son 7 gün", d30: "Son 30 gün", d365: "Son 12 ay",
  statOrders: "Sipariş", statRevenue: "Gelir", statItems: "Satılan ürün", statBuyers: "Alıcı", recent: "Son hareketler", noActivity: "Henüz sipariş yok.",
  advisor: "Mağaza danışmanı", tipWallet: "Ödeme cüzdanı ekle", tipWalletP: "Mağazanda cüzdan adresi olmadan alıcılar sana ödeme yapamaz.",
  tipLogo: "Mağaza logosu ekle", tipLogoP: "Logosu olan mağazalar vitrinde daha güvenilir görünür.",
  tipFirst: "İlk ürününü ekle", tipFirstP: "El yapımı ya da dijital bir şey ekle. Hemen alıcılara görünür.",
  tipImport: "Etsy'deki ürünlerini getir", tipImportP: "Etsy'nin verdiği CSV dosyasını yükle, ürünlerin tek seferde aktarılsın.",
  tipShip: "Nereye kargoladığını yaz", tipShipP: "Tüm dünyaya göndermek için ülkeleri boş bırak, ya da gönderdiğin ülkeleri yaz.",
  tipReview: "Memnun alıcılardan yorum iste", tipReviewP: "Yorumlar yeni alıcıların mağazana güvenmesini sağlar.", go: "Aç", paidOrders: "ödendi",
  openShopFirst: "Kontrol panelini görmek için önce mağazanı aç.", toShipShort: "Kargolanacak",

};

const start = (() => {
  try {
    return localStorage.getItem("peercraft.lang") || (navigator.language.startsWith("tr") ? "tr" : "en");
  } catch {
    return "en";
  }
})();
export const lang = writable<"en" | "tr">(start as "en" | "tr");
lang.subscribe(l => {
  try { localStorage.setItem("peercraft.lang", l); } catch {}
});
export const t = derived(lang, l => (k: keyof Dict) => (l === "tr" ? tr : en)[k]);

/** Fill "{n}" in a translated text. */
export const fill = (text: string, n: string | number) => text.replace("{n}", String(n));
