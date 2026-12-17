import { derived, writable } from "svelte/store";

const en = {
  discover: "Discover", myShop: "My shop", orders: "My orders", sales: "Sales", settings: "Payment settings",
  search: "Search for templates, e-books, music…", all: "All",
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
  fileAttached: "File attached", noFile: "No file attached: buyers cannot receive it yet.", replaceFile: "Replace file",
  delete: "Delete", yourProducts: "Your products", none: "None yet.",
  noOrders: "You have not bought anything yet.", waiting: "Waiting for the seller to confirm payment",
  ready: "Ready to download", download: "Download", review: "Leave a review", send: "Send", thanks: "Thanks for your review.",
  noSales: "No sales yet.", buyer: "Buyer wallet", check: "Check payment & deliver", delivered: "Delivered",
  autoDeliver: "Check and deliver new sales automatically while the app is open",
  pending: "Payment not confirmed yet", dupTx: "This transaction was already used for another order",
  net: "Network", token: "Token contract", rpc: "Payment check server (RPC)", reset: "Use HOT on Ethereum mainnet",
  testnet: "Use Sepolia test network", netNote: "Change these only for testing. Buyers and sellers must use the same settings.",
  needShop: "Open your shop first.", saving: "Saving…", errors: "Something went wrong",
};
type Dict = typeof en;
const tr: Dict = {
  discover: "Keşfet", myShop: "Mağazam", orders: "Siparişlerim", sales: "Satışlarım", settings: "Ödeme ayarları",
  search: "Şablon, e-kitap, müzik ara…", all: "Tümü",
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
  fileAttached: "Dosya ekli", noFile: "Dosya ekli değil: alıcılar henüz teslim alamaz.", replaceFile: "Dosyayı değiştir",
  delete: "Sil", yourProducts: "Ürünlerin", none: "Henüz yok.",
  noOrders: "Henüz bir şey satın almadın.", waiting: "Satıcının ödemeyi doğrulaması bekleniyor",
  ready: "İndirmeye hazır", download: "İndir", review: "Yorum yaz", send: "Gönder", thanks: "Yorumun için teşekkürler.",
  noSales: "Henüz satış yok.", buyer: "Alıcı cüzdanı", check: "Ödemeyi kontrol et ve teslim et", delivered: "Teslim edildi",
  autoDeliver: "Uygulama açıkken yeni satışları otomatik kontrol et ve teslim et",
  pending: "Ödeme henüz onaylanmadı", dupTx: "Bu işlem numarası başka bir siparişte kullanılmış",
  net: "Ağ", token: "Token sözleşmesi", rpc: "Ödeme kontrol sunucusu (RPC)", reset: "Ethereum ana ağında HOT kullan",
  testnet: "Sepolia test ağını kullan", netNote: "Bunları sadece test için değiştir. Alıcı ve satıcı aynı ayarları kullanmalı.",
  needShop: "Önce mağazanı aç.", saving: "Kaydediliyor…", errors: "Bir şeyler ters gitti",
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
