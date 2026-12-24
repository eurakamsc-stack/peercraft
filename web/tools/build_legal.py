"""Writes public/terms/index.html and public/privacy/index.html (terms of use, privacy) in
English, Turkish and French; other languages see English. Edit the texts here, change DATE,
then run this file. Keep the privacy list true: it names what src/*.js really stores."""
import html, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
MAIL = "info@aillo.ca"

UI = {
 "en": dict(date="December 22, 2026", upd="Last updated", short="In short", terms="Terms of use", priv="Privacy", q="Questions? Write to us:"),
 "tr": dict(date="22 Aralık 2026", upd="Son güncelleme", short="Kısaca", terms="Kullanım şartları", priv="Gizlilik", q="Sorun mu var? Bize yaz:"),
 "fr": dict(date="22 décembre 2026", upd="Dernière mise à jour", short="En bref", terms="Conditions d'utilisation", priv="Confidentialité", q="Une question ? Écrivez-nous :"),
}

# Each section: (id, title, [paragraph or [list items]])
TERMS = {
 "en": dict(date="December 23, 2026", lead="The rules for buying and selling on PeerCraft, in plain words.",
  short=["You buy from the maker, not from PeerCraft.", "Money goes straight to the seller. We take 0% of sales.", "Sellers send what they promised. Shops that cheat are removed from the website.", "Nothing here takes away rights the law gives you."],
  s=[
  ("what", "What PeerCraft is", ["PeerCraft is an app and a website where people run their own shops and sell directly to each other. It is run by Groupe Aillo, a business registered in Québec, Canada (“PeerCraft”, “we”).", "Each shop lives on its owner's computer and on the PeerCraft network. The website peer-craft.com shows what shops publish and passes orders to the seller.", "By using PeerCraft you accept these terms. If you do not agree with them, please do not use it."]),
  ("who", "Who you deal with", ["When you buy, your contract is with the seller named on the shop page. PeerCraft is not the seller, does not hold your money or the item, and is not a party to the sale."]),
  ("buyers", "If you buy", [["Read the description and the shop's shipping and return rules before you order.", "Pay the amount shown and give a correct delivery address.", "Keep your order link safe. Anyone who has it can open your order.", "If something goes wrong, write to the seller first."]]),
  ("sellers", "If you sell", ["You must be old enough to make a contract where you live. You agree to:", ["describe items honestly, use photos that show the real item, and keep prices and stock up to date;", "send orders within the time you stated and add tracking for physical items when you have it;", "publish your return rules and keep to them;", "answer buyers within a reasonable time;", "follow the consumer, tax and product-safety laws of your country and of the countries you ship to;", "use a buyer's address and e-mail only for their order."], "What you upload stays yours. You allow PeerCraft to show it on the website, in the app and in search results so buyers can find it."]),
  ("ai", "Your work and AI", ["We never use your photos, listings or designs to train AI, and we never sell them or give them to anyone for that.", "Our website tells the known AI training robots to stay away. Shops are public, so we cannot promise that nobody ever copies a picture, but no one gets permission from us.", "PeerCraft has an optional writing helper. It only runs when you press its button, and the company behind it, Anthropic, may not train its models on what we send."]),
  ("pay", "Payments", ["Buyers pay sellers directly by card, PayPal or HOT, through the seller's own account. PeerCraft never receives or holds that money and takes no commission. Stripe, PayPal and banks may charge their own fees.", "Refunds come from the seller. Card and PayPal payments also follow the buyer-protection rules of those companies. HOT payments cannot be reversed."]),
  ("plan", "Website plan for sellers", ["The app is free. Showing a shop on peer-craft.com is free for the first 3 months, then costs the price on the Pricing page.", "The plan renews by itself each month or year until you cancel. You can cancel at any time: your shop stays on the website until the end of the time you paid for. If you do not pay, your shop still works in the app.", "If the price changes, we tell you by e-mail or in the app at least 30 days before."]),
  ("founders", "Founding sellers", ["The first 100 sellers we accept do not pay the monthly plan for as long as PeerCraft runs the website and they keep to these points:", ["keep an active shop with at least 5 items;", "share the shop on Instagram, Pinterest or a similar network about once a month."], "If you stop, we remind you first. If nothing is shared for 2 months, your shop moves to the normal plan. We never charge you without your agreement. Paid extras, such as future ads, are not included."]),
  ("banned", "What you may not sell", [["anything illegal where you or your buyer live;", "weapons, drugs, tobacco or medicines;", "fakes and copies of brands, or work you have no right to sell;", "stolen goods;", "sexual content, or anything that promotes hate or violence."]]),
  ("reports", "Reports and removed shops", ["Anyone can report an order or a shop. We look at reports and can stop showing a shop on the website if it breaks these terms. We tell the seller why when we can reach them, and they can ask us to look again.", "Because PeerCraft is a peer-to-peer network, we cannot delete a shop from its owner's computer.", "If your work was copied, write to us with a link to the item and proof that the work is yours."]),
  ("disputes", "If a sale goes wrong", ["Buyer and seller try to solve it by message first. If you paid by card or PayPal, you can also open a claim with them. We can look at a report and act on the shop, but we cannot refund money we never received."]),
  ("limits", "What we can and cannot promise", ["We work to keep PeerCraft running well, but it is new software and can have errors or be offline at times. Sellers should make regular backups in the app.", "As far as the law allows, we are not responsible for what sellers sell, or for losses from a sale between users. Nothing in these terms limits rights that consumer law gives you, or our responsibility for our own faults where the law does not allow it to be limited."]),
  ("changes", "Changes and law", ["We may update these terms. The date at the top shows the current version. We announce important changes on the website or in the app at least 30 days before they apply.", "These terms follow the laws of Québec, Canada. If you are a consumer, you also keep the protection of the law of the place where you live, and you can go to the courts there."]),
  ]),
 "tr": dict(date="23 Aralık 2026", lead="PeerCraft'ta alım satımın kuralları, sade bir dille.",
  short=["Ürünü PeerCraft'tan değil, yapan kişiden alırsın.", "Para doğrudan satıcıya gider. Satıştan %0 alırız.", "Satıcı söz verdiği ürünü gönderir. Hile yapan dükkân siteden kaldırılır.", "Buradaki hiçbir şey kanunun sana verdiği hakları azaltmaz."],
  s=[
  ("what", "PeerCraft nedir", ["PeerCraft, insanların kendi dükkânını açıp doğrudan birbirine satış yaptığı bir uygulama ve web sitesidir. Kanada'nın Québec eyaletinde kayıtlı Groupe Aillo tarafından yürütülür (“PeerCraft”, “biz”).", "Her dükkân, sahibinin bilgisayarında ve PeerCraft ağında durur. peer-craft.com sitesi dükkânların yayınladıklarını gösterir ve siparişleri satıcıya iletir.", "PeerCraft'ı kullanarak bu şartları kabul edersin. Kabul etmiyorsan lütfen kullanma."]),
  ("who", "Kiminle alışveriş yaparsın", ["Satın aldığında anlaşman, dükkân sayfasında adı yazan satıcıyladır. PeerCraft satıcı değildir, paranı veya ürünü tutmaz ve satışın tarafı değildir."]),
  ("buyers", "Alıcıysan", [["Sipariş vermeden önce ürün açıklamasını ve dükkânın kargo ve iade kurallarını oku.", "Gösterilen tutarı öde ve doğru teslimat adresi ver.", "Sipariş bağlantını kimseyle paylaşma. Bağlantı kimdeyse siparişini açabilir.", "Bir sorun olursa önce satıcıya yaz."]]),
  ("sellers", "Satıcıysan", ["Yaşadığın yerde sözleşme yapabilecek yaşta olmalısın. Şunları kabul edersin:", ["ürünü dürüstçe anlatmak, gerçek ürünü gösteren fotoğraf kullanmak, fiyat ve stoku güncel tutmak;", "siparişi yazdığın sürede göndermek ve varsa takip numarasını eklemek;", "iade kurallarını yazmak ve onlara uymak;", "alıcılara makul sürede cevap vermek;", "kendi ülkenin ve gönderim yaptığın ülkelerin tüketici, vergi ve ürün güvenliği kanunlarına uymak;", "alıcının adresini ve e-postasını sadece siparişi için kullanmak."], "Yüklediklerin senin kalır. Alıcılar bulabilsin diye PeerCraft'ın bunları sitede, uygulamada ve arama sonuçlarında göstermesine izin verirsin."]),
  ("ai", "Eserlerin ve yapay zekâ", ["Fotoğraflarını, ilanlarını ve tasarımlarını yapay zekâ eğitmek için asla kullanmayız. Bu amaçla kimseye satmayız ve vermeyiz.", "Sitemiz, bilinen yapay zekâ eğitim robotlarına uzak durmalarını söyler. Dükkânlar herkese açık olduğu için bir resmi hiç kimsenin kopyalamayacağına söz veremeyiz, ama kimse bizden izin alamaz.", "PeerCraft'ta isteğe bağlı bir yazı yardımcısı var. Yalnızca düğmesine basarsan çalışır ve arkasındaki şirket Anthropic, gönderdiklerimizle modellerini eğitemez."]),
  ("pay", "Ödemeler", ["Alıcı satıcıya kart, PayPal veya HOT ile, satıcının kendi hesabı üzerinden doğrudan öder. PeerCraft bu parayı hiç almaz, tutmaz ve komisyon kesmez. Stripe, PayPal ve bankalar kendi ücretlerini alabilir.", "İadeyi satıcı yapar. Kart ve PayPal ödemelerinde bu şirketlerin alıcı koruma kuralları da geçerlidir. HOT ödemeleri geri alınamaz."]),
  ("plan", "Satıcılar için site planı", ["Uygulama ücretsizdir. Dükkânın peer-craft.com'da görünmesi ilk 3 ay ücretsizdir, sonra Fiyatlar sayfasındaki ücret geçerlidir.", "Plan, sen iptal edene kadar her ay veya her yıl kendiliğinden yenilenir. İstediğin zaman iptal edebilirsin: dükkânın, ödediğin sürenin sonuna kadar sitede kalır. Ödemezsen dükkânın uygulamada çalışmaya devam eder.", "Fiyat değişirse en az 30 gün önce e-postayla veya uygulamada haber veririz."]),
  ("founders", "Kurucu satıcılar", ["Kabul ettiğimiz ilk 100 satıcı, PeerCraft siteyi sürdürdüğü ve şu iki noktaya uydukları sürece aylık ücret ödemez:", ["en az 5 ürünlü, açık bir dükkân tutmak;", "dükkânı ayda yaklaşık bir kez Instagram, Pinterest veya benzeri bir yerde paylaşmak."], "Ara verirsen önce hatırlatırız. 2 ay hiç paylaşım olmazsa dükkânın normal plana geçer. Senin onayın olmadan asla para çekmeyiz. İleride çıkacak reklam gibi ücretli ekler buna dahil değildir."]),
  ("banned", "Satılamayacak şeyler", [["senin veya alıcının ülkesinde yasak olan her şey;", "silah, uyuşturucu, tütün, ilaç;", "sahte veya taklit markalı ürünler, satma hakkın olmayan eserler;", "çalıntı mallar;", "cinsel içerik, nefret veya şiddeti öven şeyler."]]),
  ("reports", "Şikâyetler ve kaldırılan dükkânlar", ["Herkes bir siparişi veya dükkânı şikâyet edebilir. Şikâyetlere bakarız ve şartları çiğneyen dükkânı sitede göstermeyi durdurabiliriz. Ulaşabilirsek satıcıya nedenini söyleriz; satıcı yeniden bakmamızı isteyebilir.", "PeerCraft kişiden kişiye bir ağ olduğu için bir dükkânı sahibinin bilgisayarından silemeyiz.", "Eserin kopyalandıysa ürünün bağlantısı ve eserin sana ait olduğunun kanıtıyla bize yaz."]),
  ("disputes", "Bir satışta sorun çıkarsa", ["Alıcı ve satıcı önce mesajla çözmeyi dener. Kartla veya PayPal ile ödediysen onlara da başvurabilirsin. Biz şikâyete bakıp dükkân hakkında karar verebiliriz, ama hiç almadığımız parayı iade edemeyiz."]),
  ("limits", "Neye söz verebiliriz, neye veremeyiz", ["PeerCraft'ın iyi çalışması için uğraşırız, ama bu yeni bir yazılımdır; hataları olabilir veya bazen kapalı kalabilir. Satıcılar uygulamada düzenli yedek almalıdır.", "Kanunun izin verdiği ölçüde, satıcıların sattıklarından ve kullanıcılar arasındaki bir satıştan doğan zararlardan sorumlu değiliz. Bu şartlardaki hiçbir şey tüketici kanununun sana verdiği hakları ya da kanunun sınırlanmasına izin vermediği durumlarda kendi kusurumuzdan doğan sorumluluğumuzu azaltmaz."]),
  ("changes", "Değişiklikler ve geçerli kanun", ["Bu şartları güncelleyebiliriz. Üstteki tarih geçerli sürümü gösterir. Önemli değişiklikleri, geçerli olmadan en az 30 gün önce sitede veya uygulamada duyururuz.", "Bu şartlar Kanada'nın Québec eyaletinin kanunlarına bağlıdır. Tüketiciysen yaşadığın yerin kanunlarının koruması da geçerlidir ve oradaki mahkemelere gidebilirsin."]),
  ]),
 "fr": dict(date="23 décembre 2026", lead="Les règles pour acheter et vendre sur PeerCraft, en mots simples.",
  short=["Vous achetez à l'artisan, pas à PeerCraft.", "L'argent va directement au vendeur. Nous prenons 0 % des ventes.", "Le vendeur envoie ce qu'il a promis. Les boutiques qui trichent sont retirées du site.", "Rien ici ne réduit les droits que la loi vous donne."],
  s=[
  ("what", "Ce qu'est PeerCraft", ["PeerCraft est une application et un site où chacun tient sa propre boutique et vend directement aux autres. Il est exploité par Groupe Aillo, entreprise immatriculée au Québec, Canada (« PeerCraft », « nous »).", "Chaque boutique se trouve sur l'ordinateur de son propriétaire et sur le réseau PeerCraft. Le site peer-craft.com affiche ce que les boutiques publient et transmet les commandes au vendeur.", "En utilisant PeerCraft, vous acceptez ces conditions. Si vous n'êtes pas d'accord, merci de ne pas l'utiliser."]),
  ("who", "Avec qui vous traitez", ["Quand vous achetez, votre contrat est conclu avec le vendeur nommé sur la page de la boutique. PeerCraft n'est pas le vendeur, ne détient ni votre argent ni l'article, et n'est pas partie à la vente."]),
  ("buyers", "Si vous achetez", [["Lisez la description et les règles de livraison et de retour de la boutique avant de commander.", "Payez le montant affiché et donnez une adresse de livraison exacte.", "Gardez votre lien de commande pour vous. Toute personne qui l'a peut ouvrir votre commande.", "En cas de problème, écrivez d'abord au vendeur."]]),
  ("sellers", "Si vous vendez", ["Vous devez avoir l'âge de conclure un contrat là où vous vivez. Vous vous engagez à :", ["décrire honnêtement les articles, utiliser des photos du véritable article et tenir à jour les prix et le stock ;", "expédier dans le délai annoncé et ajouter le suivi des articles physiques quand vous l'avez ;", "publier vos règles de retour et les respecter ;", "répondre aux acheteurs dans un délai raisonnable ;", "respecter les lois sur la consommation, les taxes et la sécurité des produits de votre pays et des pays où vous livrez ;", "n'utiliser l'adresse et l'e-mail d'un acheteur que pour sa commande."], "Ce que vous publiez reste à vous. Vous autorisez PeerCraft à l'afficher sur le site, dans l'application et dans les résultats de recherche pour que les acheteurs le trouvent."]),
  ("ai", "Vos créations et l'IA", ["Nous n'utilisons jamais vos photos, annonces ou créations pour entraîner une IA, et nous ne les vendons ni ne les donnons à personne pour cela.", "Notre site demande aux robots connus d'entraînement d'IA de rester à l'écart. Les boutiques étant publiques, nous ne pouvons pas promettre que personne ne copiera jamais une image, mais personne n'en reçoit la permission de notre part.", "PeerCraft propose une aide à la rédaction facultative. Elle ne fonctionne que si vous appuyez sur son bouton, et l'entreprise qui la fournit, Anthropic, ne peut pas entraîner ses modèles avec ce que nous envoyons."]),
  ("pay", "Paiements", ["Les acheteurs paient directement les vendeurs par carte, PayPal ou HOT, sur le compte du vendeur. PeerCraft ne reçoit ni ne détient jamais cet argent et ne prend aucune commission. Stripe, PayPal et les banques peuvent facturer leurs propres frais.", "Les remboursements viennent du vendeur. Les paiements par carte et PayPal suivent aussi les règles de protection de ces entreprises. Les paiements en HOT sont irréversibles."]),
  ("plan", "Forfait du site pour les vendeurs", ["L'application est gratuite. L'affichage d'une boutique sur peer-craft.com est gratuit les 3 premiers mois, puis au prix indiqué sur la page Tarifs.", "Le forfait se renouvelle automatiquement chaque mois ou chaque année jusqu'à son annulation. Vous pouvez annuler à tout moment : votre boutique reste sur le site jusqu'à la fin de la période payée. Sans paiement, votre boutique continue de fonctionner dans l'application.", "Si le prix change, nous vous prévenons par e-mail ou dans l'application au moins 30 jours avant."]),
  ("founders", "Vendeurs fondateurs", ["Les 100 premiers vendeurs acceptés ne paient pas le forfait mensuel tant que PeerCraft exploite le site et qu'ils respectent ces points :", ["garder une boutique active d'au moins 5 articles ;", "partager la boutique sur Instagram, Pinterest ou un réseau semblable environ une fois par mois."], "Si vous arrêtez, nous vous le rappelons d'abord. Sans aucun partage pendant 2 mois, votre boutique passe au forfait normal. Nous ne vous facturons jamais sans votre accord. Les options payantes, comme de futures publicités, ne sont pas incluses."]),
  ("banned", "Ce qu'il est interdit de vendre", [["tout ce qui est illégal là où vous ou votre acheteur vivez ;", "armes, drogues, tabac ou médicaments ;", "contrefaçons et copies de marques, ou œuvres que vous n'avez pas le droit de vendre ;", "objets volés ;", "contenu sexuel, ou tout ce qui encourage la haine ou la violence."]]),
  ("reports", "Signalements et boutiques retirées", ["Tout le monde peut signaler une commande ou une boutique. Nous examinons les signalements et pouvons cesser d'afficher sur le site une boutique qui enfreint ces conditions. Nous en donnons la raison au vendeur quand nous pouvons le joindre, et il peut demander un nouvel examen.", "PeerCraft étant un réseau pair à pair, nous ne pouvons pas supprimer une boutique de l'ordinateur de son propriétaire.", "Si votre œuvre a été copiée, écrivez-nous avec le lien de l'article et la preuve que l'œuvre est à vous."]),
  ("disputes", "Si une vente se passe mal", ["L'acheteur et le vendeur cherchent d'abord une solution par message. Si vous avez payé par carte ou PayPal, vous pouvez aussi faire une réclamation auprès d'eux. Nous pouvons examiner un signalement et agir sur la boutique, mais nous ne pouvons pas rembourser de l'argent que nous n'avons jamais reçu."]),
  ("limits", "Ce que nous pouvons promettre ou non", ["Nous travaillons à ce que PeerCraft fonctionne bien, mais c'est un logiciel récent : il peut comporter des erreurs ou être parfois hors ligne. Les vendeurs devraient faire des sauvegardes régulières dans l'application.", "Dans la mesure permise par la loi, nous ne sommes pas responsables de ce que vendent les vendeurs ni des pertes liées à une vente entre utilisateurs. Rien dans ces conditions ne limite les droits que vous donne la loi sur la consommation, ni notre responsabilité pour nos propres fautes lorsque la loi interdit de la limiter."]),
  ("changes", "Modifications et loi applicable", ["Nous pouvons mettre à jour ces conditions. La date en haut indique la version en vigueur. Nous annonçons les changements importants sur le site ou dans l'application au moins 30 jours avant leur application.", "Ces conditions suivent les lois du Québec, Canada. Si vous êtes consommateur, vous gardez aussi la protection de la loi de votre lieu de résidence et pouvez vous adresser aux tribunaux de ce lieu."]),
  ]),
}

PRIV = {
 "en": dict(lead="What we keep, what we do not keep, and who sees it.",
  short=["We do not sell your data and we show no tracking ads.", "Your address is locked for the seller of your order. Other users cannot read it.", "We never see your card number.", "Write to us and we delete what we hold about you."],
  s=[
  ("orders", "When you order", ["You give an e-mail and, for physical items, a delivery address. They pass through our server for a moment, are encrypted there for the seller, and only then saved on the PeerCraft network. The seller opens them in the app; other users cannot. We do not read your address or keep a readable copy of it.", "We send you one confirmation e-mail with your order link. Our e-mail service, Resend, handles that message."]),
  ("pay", "When you pay", ["You pay on the page of Stripe or PayPal, on the seller's account. They receive your card details and handle them under their own privacy rules. We only save that an order was paid, without your name or card, for about 13 months."]),
  ("device", "What stays on your device", ["Your basket, favourites, recently seen items, order links, country and language are saved in your own browser. We do not use advertising or tracking cookies."]),
  ("keep", "What we keep on our side", [["Founding seller list: name, e-mail, category and link, to write to you about your seat.", "“Tell me when it's back”: your e-mail, until the item returns or for 180 days at most, then it is deleted.", "Seller order e-mails: the address you confirmed in the app, until you stop them.", "Seller plan: shop name, plan and payment status. Stripe keeps the payment details.", "Shop look: the colours, banner and settings you choose for your shop.", "App downloads: date, country and type of computer, without your name or address.", "Ideas you send us: your words, and your e-mail only if you leave it, to answer you.", "To stop abuse, some forms count tries per internet address for one hour."], "Safety copies of the founding seller list and seller plans are deleted after 35 days."]),
  ("public", "What everyone can see", ["Shops, products, photos and reviews are public. Because the network is peer-to-peer, copies are held on other users' computers. If you delete something, it disappears from the shop, but copies already received may remain for some time."]),
  ("helpers", "Companies that help us", [["Cloudflare runs the website and, like any host, sees normal web traffic such as internet addresses. It also counts page visits for us, without cookies.", "Resend sends our e-mails.", "Stripe handles card payments and seller plans.", "Google Fonts delivers the lettering on our pages.", "Anthropic writes listing drafts, only when a seller presses “Write it for me from the photos”; it then receives the photos and words of that listing."], "Some of these companies are outside Québec and Canada, for example in the United States, so your data can be handled there."]),
  ("rights", "Your rights", ["You can ask us what we hold about you, correct it, receive a copy or have it deleted. We answer within 30 days. If you are not satisfied, you can complain to the privacy authority where you live; in Québec it is the Commission d'accès à l'information.", "For data that a seller holds about your order, write to the seller.", "The person responsible for personal information is the head of Groupe Aillo, at the address below."]),
  ("changes", "Changes", ["If we change what we keep, we update this page and the date at the top first."]),
  ]),
 "tr": dict(lead="Neyi saklarız, neyi saklamayız, kim görür.",
  short=["Verini satmayız, seni izleyen reklam göstermeyiz.", "Adresin siparişinin satıcısı için kilitlenir. Diğer kullanıcılar okuyamaz.", "Kart numaranı hiç görmeyiz.", "Bize yaz, senin hakkında tuttuklarımızı silelim."],
  s=[
  ("orders", "Sipariş verdiğinde", ["E-postanı ve kargolanan ürünler için teslimat adresini verirsin. Bunlar bir an sunucumuzdan geçer, orada satıcı için şifrelenir ve ancak ondan sonra PeerCraft ağına kaydedilir. Satıcı bunları uygulamada açar; diğer kullanıcılar açamaz. Adresini okumayız ve okunabilir bir kopyasını saklamayız.", "Sana sipariş bağlantını içeren bir onay e-postası göndeririz. Bu mesajı e-posta hizmetimiz Resend taşır."]),
  ("pay", "Ödeme yaptığında", ["Ödemeyi Stripe veya PayPal'ın sayfasında, satıcının hesabına yaparsın. Kart bilgilerini onlar alır ve kendi gizlilik kurallarına göre işler. Biz sadece bir siparişin ödendiğini, adın ve kartın olmadan, yaklaşık 13 ay saklarız."]),
  ("device", "Senin cihazında kalanlar", ["Sepetin, favorilerin, son baktıkların, sipariş bağlantıların, ülken ve dilin kendi tarayıcında saklanır. Reklam veya izleme çerezi kullanmayız."]),
  ("keep", "Bizde kalanlar", [["Kurucu satıcı listesi: yerin hakkında sana yazabilmek için ad, e-posta, kategori ve bağlantı.", "“Gelince haber ver”: e-postan, ürün gelene kadar veya en fazla 180 gün; sonra silinir.", "Satıcı sipariş e-postaları: uygulamada onayladığın adres, sen durdurana kadar.", "Satıcı planı: dükkân adı, plan ve ödeme durumu. Ödeme bilgilerini Stripe tutar.", "Dükkân görünümü: dükkânın için seçtiğin renkler, kapak ve ayarlar.", "Uygulama indirmeleri: tarih, ülke ve bilgisayar türü; adın ve adresin olmadan.", "Bize gönderdiğin istekler: yazdıkların ve yalnızca bırakırsan e-postan, sana cevap vermek için.", "Kötüye kullanımı önlemek için bazı formlarda internet adresi başına deneme sayısı bir saat tutulur."], "Kurucu satıcı listesinin ve satıcı planlarının güvenlik kopyaları 35 gün sonra silinir."]),
  ("public", "Herkesin görebildikleri", ["Dükkânlar, ürünler, fotoğraflar ve yorumlar herkese açıktır. Ağ kişiden kişiye çalıştığı için kopyalar başka kullanıcıların bilgisayarlarında da durur. Bir şeyi silersen dükkândan kalkar, ama daha önce alınmış kopyalar bir süre kalabilir."]),
  ("helpers", "Bize yardım eden şirketler", [["Cloudflare siteyi çalıştırır; her sunucu gibi internet adresi türünden normal trafiği görür. Sayfa ziyaretlerini de çerez kullanmadan bizim için sayar.", "Resend e-postalarımızı gönderir.", "Stripe kart ödemelerini ve satıcı planlarını yürütür.", "Google Fonts sayfalarımızdaki yazı tipini sağlar.", "Anthropic, yalnızca satıcı “Fotoğraflardan benim için yaz”a basınca ilan taslağı yazar; o ilanın fotoğraflarını ve yazısını alır."], "Bu şirketlerin bazıları Québec ve Kanada dışındadır, örneğin ABD'de; verin orada işlenebilir."]),
  ("rights", "Hakların", ["Hakkında ne tuttuğumuzu sorabilir, düzelttirebilir, bir kopyasını isteyebilir veya sildirebilirsin. 30 gün içinde cevap veririz. Memnun kalmazsan yaşadığın yerdeki gizlilik kurumuna şikâyet edebilirsin; Québec'te bu kurum Commission d'accès à l'information'dur.", "Satıcının siparişin hakkında tuttuğu bilgiler için satıcıya yaz.", "Kişisel bilgilerden sorumlu kişi, aşağıdaki adresten ulaşabileceğin Groupe Aillo yöneticisidir."]),
  ("changes", "Değişiklikler", ["Sakladıklarımız değişirse önce bu sayfayı ve üstteki tarihi güncelleriz."]),
  ]),
 "fr": dict(lead="Ce que nous gardons, ce que nous ne gardons pas, et qui le voit.",
  short=["Nous ne vendons pas vos données et n'affichons aucune publicité qui vous suit.", "Votre adresse est verrouillée pour le vendeur de votre commande. Les autres utilisateurs ne peuvent pas la lire.", "Nous ne voyons jamais votre numéro de carte.", "Écrivez-nous et nous effaçons ce que nous détenons sur vous."],
  s=[
  ("orders", "Quand vous commandez", ["Vous donnez un e-mail et, pour les articles physiques, une adresse de livraison. Ils passent un instant par notre serveur, y sont chiffrés pour le vendeur, puis seulement enregistrés sur le réseau PeerCraft. Le vendeur les ouvre dans l'application ; les autres utilisateurs ne le peuvent pas. Nous ne lisons pas votre adresse et n'en gardons pas de copie lisible.", "Nous vous envoyons un e-mail de confirmation avec votre lien de commande. Notre service d'e-mail, Resend, traite ce message."]),
  ("pay", "Quand vous payez", ["Vous payez sur la page de Stripe ou de PayPal, sur le compte du vendeur. Ils reçoivent vos données de carte et les traitent selon leurs propres règles. Nous enregistrons seulement qu'une commande est payée, sans votre nom ni votre carte, pendant environ 13 mois."]),
  ("device", "Ce qui reste sur votre appareil", ["Votre panier, vos favoris, les articles vus récemment, vos liens de commande, votre pays et votre langue sont enregistrés dans votre navigateur. Nous n'utilisons aucun témoin publicitaire ou de suivi."]),
  ("keep", "Ce que nous gardons", [["Liste des vendeurs fondateurs : nom, e-mail, catégorie et lien, pour vous écrire au sujet de votre place.", "« Me prévenir du retour » : votre e-mail, jusqu'au retour de l'article ou 180 jours au plus, puis il est effacé.", "E-mails de commande du vendeur : l'adresse confirmée dans l'application, jusqu'à ce que vous les arrêtiez.", "Forfait du vendeur : nom de la boutique, forfait et état du paiement. Stripe garde les données de paiement.", "Apparence : les couleurs, la bannière et les réglages choisis pour votre boutique.", "Téléchargements de l'application : date, pays et type d'ordinateur, sans votre nom ni votre adresse.", "Idées que vous nous envoyez : votre texte, et votre e-mail seulement si vous le laissez, pour vous répondre.", "Pour éviter les abus, certains formulaires comptent les essais par adresse internet pendant une heure."], "Les copies de sécurité de la liste des fondateurs et des forfaits sont effacées après 35 jours."]),
  ("public", "Ce que tout le monde peut voir", ["Les boutiques, articles, photos et avis sont publics. Comme le réseau est pair à pair, des copies se trouvent sur les ordinateurs d'autres utilisateurs. Si vous supprimez quelque chose, cela disparaît de la boutique, mais des copies déjà reçues peuvent subsister un certain temps."]),
  ("helpers", "Les entreprises qui nous aident", [["Cloudflare héberge le site et, comme tout hébergeur, voit le trafic normal, dont les adresses internet. Il compte aussi les visites pour nous, sans témoins.", "Resend envoie nos e-mails.", "Stripe traite les paiements par carte et les forfaits des vendeurs.", "Google Fonts fournit la police de nos pages.", "Anthropic rédige des brouillons d'annonces, seulement quand un vendeur appuie sur « Write it for me from the photos » ; il reçoit alors les photos et les mots de cette annonce."], "Certaines de ces entreprises sont hors du Québec et du Canada, par exemple aux États-Unis ; vos données peuvent y être traitées."]),
  ("rights", "Vos droits", ["Vous pouvez nous demander ce que nous détenons sur vous, le faire corriger, en recevoir une copie ou le faire effacer. Nous répondons sous 30 jours. Si vous n'êtes pas satisfait, vous pouvez porter plainte auprès de l'autorité de protection des données de votre lieu de résidence ; au Québec, c'est la Commission d'accès à l'information.", "Pour les données qu'un vendeur détient sur votre commande, écrivez au vendeur.", "La personne responsable des renseignements personnels est la direction de Groupe Aillo, à l'adresse ci-dessous."]),
  ("changes", "Modifications", ["Si ce que nous gardons change, nous mettons d'abord à jour cette page et la date en haut."]),
  ]),
}

PAGE = r'''<!DOCTYPE html>
<html lang="en">
<head>
<!-- Generated by web/tools/build_legal.py -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>__TITLE__ · PeerCraft</title>
<meta name="description" content="__LEAD__">
<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="canonical" href="https://peer-craft.com/__SLUG__/">
<meta property="og:type" content="website"><meta property="og:site_name" content="PeerCraft"><meta property="og:title" content="__TITLE__ · PeerCraft"><meta property="og:description" content="__LEAD__"><meta property="og:url" content="https://peer-craft.com/__SLUG__/"><meta property="og:image" content="https://peer-craft.com/img/og.jpg"><meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600;800&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;background:#111;color:#fff;font:17px/1.6 "Inter Tight",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
:focus-visible{outline:3px solid #ff5b1f;outline-offset:2px}
.head{background:#fff;color:#111}
.hero{display:flex;justify-content:space-between;align-items:flex-end;gap:40px;padding:clamp(40px,6vw,90px) 3.4vw clamp(30px,3.4vw,50px)}
h1{font-weight:800;font-size:clamp(42px,8vw,128px);letter-spacing:-.05em;line-height:.9;margin:0;text-transform:uppercase}
.hero p{margin:0;color:#555;font-size:19px;line-height:1.45;max-width:34ch}
.hero small{display:block;margin-top:10px;font-size:14px;color:#6b6b6b}
.tabs{display:flex;gap:10px;padding:0 3.4vw}
.tabs a{text-decoration:none;font-weight:600;font-size:18px;padding:16px 26px 18px;border-radius:18px 18px 0 0;background:#ececea;color:#444}
.tabs a[aria-current]{background:#111;color:#fff}
main{display:grid;grid-template-columns:minmax(220px,300px) minmax(0,1fr);gap:clamp(30px,6vw,110px);padding:clamp(40px,5vw,76px) 3.4vw 90px}
aside{position:sticky;top:24px;align-self:start;display:flex;flex-direction:column}
aside a{text-decoration:none;color:#a5a5a5;padding:7px 0;font-size:16px;line-height:1.35}
aside a:hover{color:#fff}
.body{max-width:760px}
.short{background:#ff5b1f;color:#111;border-radius:22px;padding:28px 30px 26px;margin-bottom:56px}
.short h2{font-size:22px;margin:0 0 12px}
.short ul{margin:0;padding-left:1.1em;font-size:18px;font-weight:500;line-height:1.45}.short li{margin:0 0 8px}
section{padding-bottom:34px;margin-bottom:34px;border-bottom:1px solid #2c2c2e;scroll-margin-top:24px}
section:last-of-type{border-bottom:0}
h2{font-weight:600;font-size:clamp(24px,2.2vw,32px);letter-spacing:-.03em;line-height:1.15;margin:0 0 16px}
section p,section ul{margin:0 0 14px;color:#d2d2d2}section ul{padding-left:1.15em}section li{margin-bottom:8px}section li::marker{color:#ff5b1f}
.mail{background:#1b1b1d;border-radius:18px;padding:22px 26px}.mail a{font-weight:600}
footer{padding:20px 3.4vw 26px;overflow:hidden}
footer .big{font-weight:800;font-size:clamp(60px,17.5vw,300px);letter-spacing:-.06em;line-height:.8;text-transform:uppercase;white-space:nowrap}
.foot{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:26px;font-size:14px;color:#9a9a9a}
@media (max-width:860px){.hero{flex-direction:column;align-items:flex-start}main{grid-template-columns:1fr;gap:30px}aside{display:none}}
@media (max-width:560px){.hero,.tabs,main,footer{padding-left:18px;padding-right:18px}.tabs a{flex:1;padding:14px 12px 16px;font-size:16px;text-align:center}.short{padding:22px 20px}}
</style>
</head>
<body>
<div class="head">
<header id="pchead"></header>
<div class="hero"><h1 id="h1">__TITLE__</h1><p><span id="lead">__LEAD__</span><small id="date">__DATE__</small></p></div>
<nav class="tabs" aria-label="Legal"><a href="/terms/" id="tT">Terms of use</a><a href="/privacy/" id="tP">Privacy</a></nav>
</div>
<main><aside id="toc"></aside><div class="body" id="body">__STATIC__</div></main>
<footer><div class="big" aria-hidden="true">PeerCraft</div><div class="foot"><span>Built on Holochain</span><a href="/help/">Help</a><span>© 2026 PeerCraft</span></div></footer>
<script src="/nav.js"></script>
<script src="/social.js" defer></script>
<script src="/visit.js" defer></script>
<script>
const KIND="__KIND__",UI=__UI__,D=__DATA__,MAIL="__MAIL__";
document.getElementById(KIND==="terms"?"tT":"tP").setAttribute("aria-current","page");
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
const list=a=>{const u=el("ul");u.append(...a.map(x=>el("li",x)));return u};
function set(l){const u=UI[l]||UI.en,d=D[l]||D.en;document.documentElement.lang=D[l]?l:"en";
document.getElementById("tT").textContent=u.terms;document.getElementById("tP").textContent=u.priv;
const title=KIND==="terms"?u.terms:u.priv;document.title=title+" · PeerCraft";
document.getElementById("h1").textContent=title;document.getElementById("lead").textContent=d.lead;document.getElementById("date").textContent=u.upd+": "+(d.date||u.date);
const s=el("div");s.className="short";s.append(el("h2",u.short),list(d.short));
const secs=d.s.map(([id,h,ps],i)=>{const e=el("section");e.id=id;e.append(el("h2",(i+1)+". "+h),...ps.map(p=>Array.isArray(p)?list(p):el("p",p)));return e});
const m=el("p",u.q+" ");m.className="mail";const a=el("a",MAIL);a.href="mailto:"+MAIL;m.append(a);
document.getElementById("body").replaceChildren(s,...secs,m);
document.getElementById("toc").replaceChildren(...d.s.map(([id,h],i)=>{const a=el("a",(i+1)+". "+h);a.href="#"+id;return a}))}
pcHeader(document.getElementById("pchead"),"",set);
if(location.hash){const e=document.getElementById(location.hash.slice(1));if(e)e.scrollIntoView()}
</script>
</body>
</html>
'''

def static(d, u):
    e = html.escape
    ul = lambda a: "<ul>" + "".join(f"<li>{e(x)}</li>" for x in a) + "</ul>"
    out = f'<div class="short"><h2>{e(u["short"])}</h2>{ul(d["short"])}</div>'
    for i, (k, h, ps) in enumerate(d["s"], 1):
        out += f'<section id="{k}"><h2>{i}. {e(h)}</h2>' + "".join(ul(p) if isinstance(p, list) else f"<p>{e(p)}</p>" for p in ps) + "</section>"
    return out + f'<p class="mail">{e(u["q"])} <a href="mailto:{MAIL}">{MAIL}</a></p>'

for slug, kind, data, title in (("terms", "terms", TERMS, "terms"), ("privacy", "privacy", PRIV, "priv")):
    ref = data["en"]
    for l, d in data.items():  # the three languages must have the same shape
        assert [x[0] for x in d["s"]] == [x[0] for x in ref["s"]], (slug, l)
        for a, b in zip(d["s"], ref["s"]):
            assert [len(p) if isinstance(p, list) else 0 for p in a[2]] == [len(p) if isinstance(p, list) else 0 for p in b[2]], (slug, l, a[0])
    js = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    page = PAGE
    for k, v in {"__TITLE__": UI["en"][title], "__LEAD__": html.escape(ref["lead"]), "__SLUG__": slug, "__KIND__": kind,
                 "__DATE__": UI["en"]["upd"] + ": " + ref.get("date", UI["en"]["date"]), "__STATIC__": static(ref, UI["en"]),
                 "__UI__": js(UI), "__DATA__": js(data), "__MAIL__": MAIL}.items():
        page = page.replace(k, v)
    out = os.path.join(HERE, "..", "public", slug, "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(page)
