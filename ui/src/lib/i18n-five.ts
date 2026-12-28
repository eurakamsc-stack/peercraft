// Texts for blocking, free listings, Stripe refunds and gift cards (Dec 27). Merged into i18n.ts.
export const EN5 = {
  // blocking
  blkDo: "Block", blkAsk: "Block {n}? You won't see their messages or get notified about them. They are not told.",
  blkWebAsk: "Block {n}? Their messages leave this list, and the website stops taking new messages from their browser. They are not told.",
  blkList: "Blocked people", blkNone: "Nobody is blocked.", blkUndo: "Unblock", blkDone: "Blocked. You can unblock them under \"Blocked people\".",
  blkHelp: "Blocked people can still see your shop. If a blocked person orders, the order shows in Sales and you can cancel it.",
  blkOrder: "You blocked this buyer",
  // free listings
  freeOn: "Free download (price 0)", freeHelp: "Buyers get the file for free. On the website they still leave their e-mail. The file goes out as soon as your app is open, like a paid one. Needs card or PayPal turned on in your payment settings.",
  freeNeedMethod: "To give files for free, turn on card or PayPal in your payment settings first.", freeDigital: "Only digital files can be free.",
  freeGet: "Get it free", freePrice: "Free", freeOrder: "Free download",
  freeOrdered: "Done. Your file arrives here as soon as the seller's app is open.", freeWait: "The file arrives when the seller's app is open",
  // Stripe refunds
  rfStripe: "Give the money back with Stripe", rfStripeHow: "The money goes back to the buyer's card from your own Stripe account. This can't be undone. Card refunds usually reach the buyer in 5 to 10 days.",
  rfConfirm: "Give {n} back to the buyer's card now? This can't be undone.", rfYes: "Yes, give it back", rfDone: "Refund sent: {n}. The buyer gets it on their card.",
  rfFailed: "Stripe did not make the refund: {n}", rfTooMuch: "That is more than the order still has to give back ({n}).", rfGift: "{n} of this order was paid with a gift card: that part goes back onto the gift card.",
  rfByHand: "Or note a refund you made yourself",
  // gift cards
  gcT: "Gift cards", gcP: "Buyers can buy a gift card for your shop on peer-craft.com and give it to someone. The money goes straight to your Stripe account when the card is bought; the person who gets it pays with it later in your shop.",
  gcOn: "Sell gift cards", gcAmounts: "Amounts", gcAmountsPh: "25, 50, 100", gcBad: "Write 1 to 6 amounts between 5 and 500, like 25, 50, 100.",
  gcNeedStripe: "Gift cards need Stripe connected (Payment settings, Card payments).",
  gcRules: "Gift cards never expire and have no fees. If you close your shop, give the buyers of unused cards their money back.",
  gcSold: "Sold gift cards", gcNoneSold: "No gift cards sold yet.", gcLeft: "{n} left", gcUsed: "Used up", gcOf: "{n} card",
  gcSaved: "Saved. Buyers see \"Gift card\" on your shop page on the website.", gcPaidGift: "Paid with a gift card",
};
export const TR5: Record<keyof typeof EN5, string> = {
  blkDo: "Engelle", blkAsk: "{n} engellensin mi? Mesajlarını görmezsin, onlar için bildirim almazsın. Kişiye haber verilmez.",
  blkWebAsk: "{n} engellensin mi? Mesajları bu listeden çıkar ve site onun tarayıcısından yeni mesaj almaz. Kişiye haber verilmez.",
  blkList: "Engellenenler", blkNone: "Engellenen kimse yok.", blkUndo: "Engeli kaldır", blkDone: "Engellendi. \"Engellenenler\" bölümünden engeli kaldırabilirsin.",
  blkHelp: "Engellenen kişi dükkânını yine görebilir. Sipariş verirse sipariş Satışlar'da görünür ve iptal edebilirsin.",
  blkOrder: "Bu alıcıyı engelledin",
  freeOn: "Ücretsiz indirme (fiyat 0)", freeHelp: "Alıcılar dosyayı ücretsiz alır. Sitede yine de e-postalarını bırakırlar. Dosya, ücretli bir satış gibi, uygulaman açılır açılmaz gider. Ödeme ayarlarında kart veya PayPal açık olmalı.",
  freeNeedMethod: "Dosyaları ücretsiz vermek için önce ödeme ayarlarında kart veya PayPal'ı aç.", freeDigital: "Sadece dijital dosyalar ücretsiz olabilir.",
  freeGet: "Ücretsiz al", freePrice: "Ücretsiz", freeOrder: "Ücretsiz indirme",
  freeOrdered: "Tamam. Satıcının uygulaması açılınca dosyan buraya gelir.", freeWait: "Satıcının uygulaması açılınca dosyan gelir",
  rfStripe: "Parayı Stripe ile iade et", rfStripeHow: "Para kendi Stripe hesabından alıcının kartına geri gider. Bu geri alınamaz. Kart iadeleri alıcıya genelde 5-10 günde ulaşır.",
  rfConfirm: "{n} şimdi alıcının kartına iade edilsin mi? Bu geri alınamaz.", rfYes: "Evet, iade et", rfDone: "İade gönderildi: {n}. Alıcı kartına alır.",
  rfFailed: "Stripe iadeyi yapmadı: {n}", rfTooMuch: "Bu, siparişte iade edilebilecek tutardan fazla ({n}).", rfGift: "Bu siparişin {n} kısmı hediye kartıyla ödendi: o kısım hediye kartına geri yüklenir.",
  rfByHand: "Ya da kendin yaptığın bir iadeyi yaz",
  gcT: "Hediye kartları", gcP: "Alıcılar peer-craft.com'da dükkânın için hediye kartı alıp birine hediye edebilir. Kart alındığında para doğrudan senin Stripe hesabına gelir; kartı alan kişi sonra dükkânında onunla öder.",
  gcOn: "Hediye kartı sat", gcAmounts: "Tutarlar", gcAmountsPh: "25, 50, 100", gcBad: "5 ile 500 arasında 1-6 tutar yaz, örneğin 25, 50, 100.",
  gcNeedStripe: "Hediye kartı için Stripe bağlı olmalı (Ödeme ayarları, Kart ödemeleri).",
  gcRules: "Hediye kartlarının süresi dolmaz ve ücreti yoktur. Dükkânını kapatırsan kullanılmamış kartların parasını alanlara geri ver.",
  gcSold: "Satılan hediye kartları", gcNoneSold: "Henüz hediye kartı satılmadı.", gcLeft: "{n} kaldı", gcUsed: "Bitti", gcOf: "{n} kart",
  gcSaved: "Kaydedildi. Alıcılar sitede dükkân sayfanda \"Hediye kartı\" görür.", gcPaidGift: "Hediye kartıyla ödendi",
};
