# Builds web/public/subcats.json (fixed subcategories, 10 languages, title keywords, emoji).
# The app imports the same file (ui/src/lib/subcats.ts). Run: python3 web/tools/build_subcats.py
import json, os
L=['en','tr','fr','de','es','it','pt','nl','pl','ja']
D={
'jewelry':[
 ('rings','Rings','Yüzük','Bagues','Ringe','Anillos','Anelli','Anéis','Ringen','Pierścionki','リング','ring bague yüzük anillo anello anel pierścion'),
 ('necklaces','Necklaces','Kolye','Colliers','Halsketten','Collares','Collane','Colares','Kettingen','Naszyjniki','ネックレス','necklace pendant collier kolye kette collar collana colar ketting naszyjnik pendentif'),
 ('earrings','Earrings','Küpe','Boucles d\'oreilles','Ohrringe','Pendientes','Orecchini','Brincos','Oorbellen','Kolczyki','イヤリング','earring boucle küpe ohrring pendiente orecchin brinco oorbel kolczyk stud hoop'),
 ('bracelets','Bracelets','Bileklik','Bracelets','Armbänder','Pulseras','Bracciali','Pulseiras','Armbanden','Bransoletki','ブレスレット','bracelet bileklik armband pulsera bracciale pulseira bransolet bangle'),
 ('anklets','Anklets','Halhal','Chaînes de cheville','Fußkettchen','Tobilleras','Cavigliere','Tornozeleiras','Enkelbandjes','Bransoletki na kostkę','アンクレット','anklet halhal cheville'),
 ('brooches','Brooches & pins','Broş','Broches','Broschen','Broches','Spille','Broches','Broches','Broszki','ブローチ','brooch broche broş brosche spilla pin'),
 ('body','Body jewelry','Vücut takısı','Bijoux de corps','Körperschmuck','Joyas corporales','Gioielli per il corpo','Joias corporais','Lichaamssieraden','Biżuteria do ciała','ボディジュエリー','piercing nose body'),
 ('sets','Jewelry sets','Takı setleri','Parures','Schmucksets','Juegos de joyas','Parure','Conjuntos','Sieradensets','Komplety','ジュエリーセット','set parure'),
],
'clothing':[
 ('women','Women','Kadın','Femme','Damen','Mujer','Donna','Feminino','Dames','Damskie','レディース','women femme kadın damen mujer donna blouse'),
 ('men','Men','Erkek','Homme','Herren','Hombre','Uomo','Masculino','Heren','Męskie','メンズ','men homme erkek herren hombre uomo shirt chemise gömlek'),
 ('kidswear','Kids','Çocuk','Enfant','Kinder','Niños','Bambini','Infantil','Kinderen','Dziecięce','キッズ','kids child enfant çocuk kinder niño bambin'),
 ('knit','Knitwear','Örgü','Tricots','Strickwaren','Punto','Maglieria','Tricô','Breiwerk','Dzianina','ニット','knit sweater pull tricot örgü kazak strick jersey'),
 ('outer','Coats & jackets','Mont ve ceket','Manteaux et vestes','Mäntel & Jacken','Abrigos y chaquetas','Cappotti e giacche','Casacos','Jassen','Płaszcze i kurtki','コート・ジャケット','coat jacket manteau veste mont ceket mantel jacke abrigo chaqueta'),
 ('tshirts','T-shirts & tops','Tişört ve üstler','T-shirts et hauts','T-Shirts & Tops','Camisetas','T-shirt e top','Camisetas','T-shirts','Koszulki','Tシャツ','t-shirt tshirt tee top tişört'),
],
'shoes':[
 ('womens','Women\'s shoes','Kadın ayakkabı','Chaussures femme','Damenschuhe','Zapatos de mujer','Scarpe donna','Sapatos femininos','Damesschoenen','Buty damskie','レディースシューズ','heel talon topuk sandal'),
 ('mens','Men\'s shoes','Erkek ayakkabı','Chaussures homme','Herrenschuhe','Zapatos de hombre','Scarpe uomo','Sapatos masculinos','Herenschoenen','Buty męskie','メンズシューズ','men homme erkek'),
 ('kidshoes','Kids\' shoes','Çocuk ayakkabı','Chaussures enfant','Kinderschuhe','Zapatos de niños','Scarpe bambini','Sapatos infantis','Kinderschoenen','Buty dziecięce','キッズシューズ','baby bébé bebek kid'),
 ('slippers','Slippers','Terlik','Chaussons','Hausschuhe','Pantuflas','Pantofole','Chinelos','Pantoffels','Kapcie','スリッパ','slipper chausson terlik'),
],
'bags':[
 ('handbags','Handbags','El çantası','Sacs à main','Handtaschen','Bolsos de mano','Borse a mano','Bolsas de mão','Handtassen','Torebki','ハンドバッグ','handbag sac à main el çantası'),
 ('totes','Tote bags','Bez çanta','Sacs cabas','Tragetaschen','Bolsos tote','Borse tote','Sacolas','Draagtassen','Torby na zakupy','トートバッグ','tote cabas bez'),
 ('backpacks','Backpacks','Sırt çantası','Sacs à dos','Rucksäcke','Mochilas','Zaini','Mochilas','Rugzakken','Plecaki','リュック','backpack sac à dos sırt'),
 ('wallets','Wallets','Cüzdan','Portefeuilles','Geldbörsen','Carteras','Portafogli','Carteiras','Portemonnees','Portfele','財布','wallet purse portefeuille cüzdan'),
 ('pouches','Pouches & cases','Kılıf ve kese','Pochettes','Etuis','Estuches','Astucci','Estojos','Etuis','Etui','ポーチ','pouch pochette kese case trousse'),
],
'home':[
 ('wall','Wall decor','Duvar dekoru','Déco murale','Wanddeko','Decoración de pared','Decorazioni da parete','Decoração de parede','Wanddecoratie','Dekoracje ścienne','ウォールデコ','wall mural duvar poster frame cadre'),
 ('kitchen','Kitchen & dining','Mutfak','Cuisine et repas','Küche','Cocina','Cucina','Cozinha','Keuken','Kuchnia','キッチン','kitchen cuisine mutfak plate bowl mug tasse fincan'),
 ('lighting','Lighting','Aydınlatma','Luminaires','Beleuchtung','Iluminación','Illuminazione','Iluminação','Verlichting','Oświetlenie','照明','lamp lampe lamba light luminaire'),
 ('pillows','Pillows & throws','Yastık ve örtü','Coussins et plaids','Kissen & Decken','Cojines y mantas','Cuscini e coperte','Almofadas e mantas','Kussens & plaids','Poduszki i koce','クッション','pillow cushion coussin yastık plaid blanket örtü'),
 ('storage','Storage','Düzenleme','Rangement','Aufbewahrung','Almacenaje','Organizzazione','Organização','Opbergen','Przechowywanie','収納','storage basket panier sepet box'),
 ('plants','Plants & vases','Saksı ve vazo','Plantes et vases','Pflanzen & Vasen','Plantas y jarrones','Piante e vasi','Plantas e vasos','Planten & vazen','Rośliny i wazony','植物・花瓶','vase plant pot saksı vazo'),
],
'ceramics':[
 ('mugs','Mugs & cups','Kupa ve fincan','Mugs et tasses','Tassen','Tazas','Tazze','Canecas','Mokken','Kubki','マグカップ','mug cup tasse fincan kupa'),
 ('plates','Plates & bowls','Tabak ve kase','Assiettes et bols','Teller & Schalen','Platos y cuencos','Piatti e ciotole','Pratos e tigelas','Borden & kommen','Talerze i miski','皿・ボウル','plate bowl assiette bol tabak kase'),
 ('vases','Vases','Vazo','Vases','Vasen','Jarrones','Vasi','Vasos','Vazen','Wazony','花瓶','vase vazo'),
 ('figures','Figurines','Biblo','Figurines','Figuren','Figuras','Statuine','Estatuetas','Beeldjes','Figurki','置物','figurine biblo sculpture'),
],
'candles':[
 ('scented','Scented candles','Kokulu mum','Bougies parfumées','Duftkerzen','Velas aromáticas','Candele profumate','Velas aromáticas','Geurkaarsen','Świece zapachowe','アロマキャンドル','scented parfumée kokulu soy'),
 ('decor','Decorative candles','Dekoratif mum','Bougies décoratives','Dekokerzen','Velas decorativas','Candele decorative','Velas decorativas','Decoratieve kaarsen','Świece dekoracyjne','デコキャンドル','pillar taper decorative'),
 ('holders','Candle holders','Mumluk','Bougeoirs','Kerzenhalter','Portavelas','Portacandele','Castiçais','Kandelaars','Świeczniki','キャンドルホルダー','holder bougeoir mumluk'),
 ('melts','Wax melts','Koku tableti','Fondants parfumés','Duftwachs','Ceras perfumadas','Cere profumate','Ceras','Wax melts','Wosk zapachowy','ワックスメルト','melt fondant'),
],
'textiles':[
 ('quilts','Quilts & blankets','Yorgan ve battaniye','Couettes et couvertures','Quilts & Decken','Colchas y mantas','Trapunte e coperte','Colchas','Quilts & dekens','Kołdry i koce','キルト','quilt blanket couverture battaniye'),
 ('table','Table linen','Masa örtüsü','Linge de table','Tischwäsche','Mantelería','Tovaglie','Toalhas de mesa','Tafellinnen','Bielizna stołowa','テーブルリネン','tablecloth napkin nappe serviette'),
 ('rugs','Rugs','Halı ve kilim','Tapis','Teppiche','Alfombras','Tappeti','Tapetes','Vloerkleden','Dywany','ラグ','rug tapis halı kilim carpet'),
 ('macrame','Macramé & weaving','Makrome ve dokuma','Macramé et tissage','Makramee & Weben','Macramé','Macramè','Macramê','Macramé','Makrama','マクラメ','macrame macramé makrome weaving tissage'),
],
'accessories':[
 ('hair','Hair accessories','Saç aksesuarı','Accessoires cheveux','Haarschmuck','Accesorios para el pelo','Accessori per capelli','Acessórios de cabelo','Haaraccessoires','Ozdoby do włosów','ヘアアクセ','hair cheveux saç scrunchie clip barrette'),
 ('hats','Hats & caps','Şapka','Chapeaux','Hüte','Sombreros','Cappelli','Chapéus','Hoeden','Kapelusze','帽子','hat cap chapeau şapka bere beanie'),
 ('scarves','Scarves','Atkı ve şal','Écharpes','Schals','Bufandas','Sciarpe','Cachecóis','Sjaals','Szaliki','スカーフ','scarf écharpe atkı şal foulard'),
 ('keychains','Keychains','Anahtarlık','Porte-clés','Schlüsselanhänger','Llaveros','Portachiavi','Chaveiros','Sleutelhangers','Breloki','キーホルダー','keychain porte-clé anahtarlık keyring'),
 ('sunglasses','Sunglasses','Güneş gözlüğü','Lunettes de soleil','Sonnenbrillen','Gafas de sol','Occhiali da sole','Óculos de sol','Zonnebrillen','Okulary','サングラス','sunglass lunette gözlük'),
],
'handmade_art':[
 ('paintings','Paintings','Tablo','Peintures','Gemälde','Pinturas','Dipinti','Pinturas','Schilderijen','Obrazy','絵画','painting peinture tablo acrylic oil aquarelle watercolor'),
 ('prints','Prints','Baskı','Impressions','Drucke','Láminas','Stampe','Gravuras','Prints','Grafiki','プリント','print poster affiche baskı'),
 ('photo','Photography','Fotoğraf','Photographie','Fotografie','Fotografía','Fotografia','Fotografia','Fotografie','Fotografia','写真','photo photograph fotoğraf'),
 ('sculpture','Sculpture','Heykel','Sculpture','Skulptur','Escultura','Scultura','Escultura','Beeldhouwwerk','Rzeźba','彫刻','sculpture heykel statue'),
 ('drawings','Drawings','Çizim','Dessins','Zeichnungen','Dibujos','Disegni','Desenhos','Tekeningen','Rysunki','ドローイング','drawing dessin çizim illustration'),
],
'bath':[
 ('soap','Soap','Sabun','Savons','Seife','Jabones','Saponi','Sabonetes','Zeep','Mydła','石鹸','soap savon sabun'),
 ('skincare','Skin care','Cilt bakımı','Soins de la peau','Hautpflege','Cuidado de la piel','Cura della pelle','Cuidados com a pele','Huidverzorging','Pielęgnacja skóry','スキンケア','cream crème krem balm serum oil huile'),
 ('bathbombs','Bath bombs & salts','Banyo topu ve tuzu','Bombes et sels de bain','Badekugeln & Salze','Bombas y sales de baño','Bombe e sali da bagno','Bombas de banho','Bruisballen','Kule do kąpieli','バスボム','bath bomb salt sel tuz'),
 ('fragrance','Fragrance','Parfüm','Parfums','Düfte','Perfumes','Profumi','Perfumes','Geuren','Zapachy','フレグランス','perfume parfum parfüm fragrance'),
],
'books':[
 ('booksb','Books','Kitap','Livres','Bücher','Libros','Libri','Livros','Boeken','Książki','本','book livre kitap'),
 ('zines','Zines & comics','Fanzin ve çizgi roman','Fanzines et BD','Zines & Comics','Fanzines y cómics','Fanzine e fumetti','Zines e quadrinhos','Zines & strips','Ziny i komiksy','ジン・コミック','zine comic bd'),
 ('vinyl','Music & vinyl','Müzik ve plak','Musique et vinyles','Musik & Vinyl','Música y vinilos','Musica e vinili','Música e vinil','Muziek & vinyl','Muzyka i winyle','音楽・レコード','vinyl record cd plak'),
 ('films','Films','Film','Films','Filme','Películas','Film','Filmes','Films','Filmy','映画','film movie dvd'),
],
'craft':[
 ('beads','Beads & findings','Boncuk ve aparat','Perles et apprêts','Perlen & Zubehör','Cuentas y fornituras','Perline','Contas','Kralen','Koraliki','ビーズ','bead perle boncuk finding'),
 ('yarn','Yarn & fibre','İp ve yün','Laine et fils','Garn & Wolle','Hilo y lana','Filati','Fios','Garen & wol','Włóczka','毛糸','yarn wool laine yün ip fil'),
 ('fabric','Fabric','Kumaş','Tissus','Stoffe','Telas','Tessuti','Tecidos','Stoffen','Tkaniny','生地','fabric tissu kumaş'),
 ('patterns','Patterns & kits','Desen ve kit','Patrons et kits','Muster & Sets','Patrones y kits','Schemi e kit','Moldes e kits','Patronen & pakketten','Wzory i zestawy','型紙・キット','pattern patron desen kit'),
 ('tools','Tools','Aletler','Outils','Werkzeug','Herramientas','Strumenti','Ferramentas','Gereedschap','Narzędzia','道具','tool outil alet'),
],
'paper':[
 ('cards','Cards','Kart','Cartes','Karten','Tarjetas','Biglietti','Cartões','Kaarten','Kartki','カード','card carte kart'),
 ('stationery','Stationery','Kırtasiye','Papeterie','Schreibwaren','Papelería','Cancelleria','Papelaria','Briefpapier','Papeteria','文房具','notebook carnet defter stationery sticker'),
 ('party','Party supplies','Parti malzemeleri','Articles de fête','Partybedarf','Artículos de fiesta','Articoli per feste','Artigos de festa','Feestartikelen','Artykuły imprezowe','パーティー用品','party fête parti balloon banner'),
 ('wrap','Gift wrap','Hediye paketi','Emballage cadeau','Geschenkverpackung','Envoltorio','Carta regalo','Embrulho','Cadeaupapier','Opakowania','ラッピング','wrap emballage paket ribbon'),
],
'wedding':[
 ('bridal','Bridal accessories','Gelin aksesuarı','Accessoires de mariée','Brautaccessoires','Accesorios de novia','Accessori sposa','Acessórios de noiva','Bruidsaccessoires','Dodatki ślubne','ブライダル','bridal mariée gelin veil voile'),
 ('invites','Invitations','Davetiye','Faire-part','Einladungen','Invitaciones','Partecipazioni','Convites','Uitnodigingen','Zaproszenia','招待状','invitation faire-part davetiye'),
 ('wdecor','Decorations','Süsleme','Décorations','Dekoration','Decoración','Decorazioni','Decoração','Decoratie','Dekoracje','装飾','decoration décor süs'),
 ('favors','Favors & gifts','Nikah şekeri ve hediye','Cadeaux invités','Gastgeschenke','Detalles','Bomboniere','Lembrancinhas','Bedankjes','Upominki','ギフト','favor cadeau invité şeker'),
],
'kids':[
 ('baby','Baby','Bebek','Bébé','Baby','Bebé','Neonato','Bebê','Baby','Niemowlę','ベビー','baby bébé bebek'),
 ('kidsroom','Kids\' room','Çocuk odası','Chambre d\'enfant','Kinderzimmer','Habitación infantil','Cameretta','Quarto infantil','Kinderkamer','Pokój dziecięcy','子ども部屋','nursery room chambre oda'),
 ('kclothes','Kids\' clothing','Çocuk giyim','Vêtements enfant','Kinderkleidung','Ropa infantil','Abbigliamento bambini','Roupa infantil','Kinderkleding','Ubranka','子ども服','clothes vêtement giysi'),
 ('learning','Learning','Eğitici','Éveil','Lernen','Aprendizaje','Apprendimento','Aprendizagem','Leren','Nauka','知育','montessori learning éveil eğitici'),
],
'toys':[
 ('plush','Plush toys','Peluş','Peluches','Kuscheltiere','Peluches','Peluche','Pelúcias','Knuffels','Pluszaki','ぬいぐるみ','plush peluche peluş amigurumi'),
 ('wooden','Wooden toys','Ahşap oyuncak','Jouets en bois','Holzspielzeug','Juguetes de madera','Giocattoli in legno','Brinquedos de madeira','Houten speelgoed','Zabawki drewniane','木のおもちゃ','wood bois ahşap'),
 ('games','Games & puzzles','Oyun ve yapboz','Jeux et puzzles','Spiele & Puzzles','Juegos y puzles','Giochi e puzzle','Jogos e quebra-cabeças','Spellen & puzzels','Gry i puzzle','ゲーム・パズル','game jeu oyun puzzle'),
 ('dolls','Dolls','Bebek ve figür','Poupées','Puppen','Muñecas','Bambole','Bonecas','Poppen','Lalki','人形','doll poupée'),
],
'pets':[
 ('collars','Collars & leashes','Tasma','Colliers et laisses','Halsbänder & Leinen','Collares y correas','Collari e guinzagli','Coleiras','Halsbanden','Obroże i smycze','首輪・リード','collar leash laisse tasma'),
 ('beds','Beds','Yatak','Couchages','Betten','Camas','Cucce','Caminhas','Manden','Legowiska','ベッド','bed lit yatak'),
 ('ptoys','Pet toys','Oyuncak','Jouets','Spielzeug','Juguetes','Giochi','Brinquedos','Speelgoed','Zabawki','おもちゃ','toy jouet oyuncak'),
 ('ptreats','Treats & bowls','Mama ve kap','Friandises et gamelles','Leckerlis & Näpfe','Premios y comederos','Snack e ciotole','Petiscos e potes','Snoepjes & bakken','Przysmaki i miski','おやつ・食器','treat friandise ödül bowl gamelle'),
],
'electronics':[
 ('phone','Phone cases','Telefon kılıfı','Coques','Handyhüllen','Fundas de móvil','Cover','Capinhas','Telefoonhoesjes','Etui na telefon','スマホケース','phone case coque kılıf'),
 ('audio','Audio','Ses','Audio','Audio','Audio','Audio','Áudio','Audio','Audio','オーディオ','audio speaker headphone'),
 ('gadgets','Gadgets','Aletler','Gadgets','Gadgets','Gadgets','Gadget','Gadgets','Gadgets','Gadżety','ガジェット','gadget charger stand'),
],
'vintage':[
 ('vjewelry','Vintage jewelry','Vintage takı','Bijoux vintage','Vintage-Schmuck','Joyas vintage','Gioielli vintage','Joias vintage','Vintage sieraden','Biżuteria vintage','ヴィンテージジュエリー','jewel bijou takı ring necklace'),
 ('vclothing','Vintage clothing','Vintage giyim','Vêtements vintage','Vintage-Kleidung','Ropa vintage','Abbigliamento vintage','Roupas vintage','Vintage kleding','Odzież vintage','古着','dress robe jacket coat'),
 ('vhome','Vintage home','Vintage ev','Maison vintage','Vintage-Wohnen','Hogar vintage','Casa vintage','Casa vintage','Vintage wonen','Dom vintage','ヴィンテージ雑貨','vase lamp decor plate'),
 ('collect','Collectibles','Koleksiyon','Objets de collection','Sammlerstücke','Coleccionables','Collezionismo','Colecionáveis','Verzamelobjecten','Kolekcje','コレクション','collect stamp coin timbre pièce'),
],
'templates':[
 ('planners','Planners','Planlayıcı','Agendas','Planer','Planificadores','Planner','Planners','Planners','Planery','プランナー','planner agenda planlayıcı'),
 ('social','Social media','Sosyal medya','Réseaux sociaux','Social Media','Redes sociales','Social media','Redes sociais','Sociale media','Media społecznościowe','SNS','instagram social canva'),
 ('cv','Résumés','Özgeçmiş','CV','Lebensläufe','Currículums','CV','Currículos','Cv\'s','CV','履歴書','resume cv'),
 ('printables','Printables','Yazdırılabilir','Imprimables','Druckvorlagen','Imprimibles','Stampabili','Imprimíveis','Printables','Do druku','印刷用','printable imprimable'),
],
'ebooks':[('fiction','Fiction','Roman','Fiction','Belletristik','Ficción','Narrativa','Ficção','Fictie','Beletrystyka','小説','novel roman fiction'),('guides','Guides','Rehber','Guides','Ratgeber','Guías','Guide','Guias','Gidsen','Poradniki','ガイド','guide rehber how')],
'music':[('tracks','Tracks','Parça','Morceaux','Tracks','Pistas','Brani','Faixas','Nummers','Utwory','トラック','track song'),('samples','Samples & loops','Ses örnekleri','Samples','Samples','Samples','Campioni','Samples','Samples','Sample','サンプル','sample loop beat')],
'fonts':[('script','Script fonts','El yazısı fontlar','Polices manuscrites','Schreibschriften','Fuentes caligráficas','Font corsivi','Fontes cursivas','Scriptletters','Kroje pisane','筆記体','script handwritten'),('display','Display fonts','Başlık fontları','Polices décoratives','Display-Schriften','Fuentes display','Font display','Fontes display','Displayletters','Kroje ozdobne','ディスプレイ','display serif sans')],
'art':[('digiprints','Printable art','Yazdırılabilir sanat','Art imprimable','Kunst zum Drucken','Arte imprimible','Arte stampabile','Arte para imprimir','Printbare kunst','Sztuka do druku','アートプリント','printable wall art poster'),('clipart','Clip art','Küçük resim','Cliparts','Clipart','Clipart','Clipart','Clipart','Clipart','Clipart','クリップアート','clipart png svg'),('brushes','Brushes & textures','Fırça ve doku','Pinceaux et textures','Pinsel & Texturen','Pinceles y texturas','Pennelli e texture','Pincéis e texturas','Penselen','Pędzle i tekstury','ブラシ','brush procreate texture')],
'courses':[('crafts','Craft courses','El sanatı kursları','Cours créatifs','Handwerkskurse','Cursos creativos','Corsi creativi','Cursos de artesanato','Creatieve cursussen','Kursy rękodzieła','クラフト講座','course cours kurs tutorial'),('business','Business','İş','Business','Business','Negocios','Business','Negócios','Zakelijk','Biznes','ビジネス','business marketing')],
}
# extra subcategories added Dec 21 (after looking at the big marketplaces' category pages)
X={
'home':[
 ('furniture','Furniture','Mobilya','Mobilier','Möbel','Muebles','Mobili','Móveis','Meubels','Meble','家具','furniture meuble mobilya chair chaise sandalye shelf étagère raf stool tabouret'),
 ('bedding','Bedding','Yatak takımı','Linge de lit','Bettwäsche','Ropa de cama','Biancheria da letto','Roupa de cama','Beddengoed','Pościel','寝具','bedding duvet couette nevresim sheet drap'),
 ('bathroom','Bathroom','Banyo','Salle de bains','Badezimmer','Baño','Bagno','Banheiro','Badkamer','Łazienka','バスルーム','bathroom towel serviette havlu'),
 ('office','Office','Çalışma köşesi','Bureau','Büro','Oficina','Ufficio','Escritório','Kantoor','Biuro','オフィス','desk office organizer'),
 ('outdoor','Outdoor & garden','Bahçe','Extérieur et jardin','Garten','Jardín','Giardino','Jardim','Tuin','Ogród','ガーデン','garden jardin bahçe outdoor planter birdhouse'),
 ('curtains','Curtains','Perde','Rideaux','Vorhänge','Cortinas','Tende','Cortinas','Gordijnen','Zasłony','カーテン','curtain rideau perde'),
 ('spiritual','Spiritual','Manevi','Spiritualité','Spiritualität','Espiritualidad','Spiritualità','Espiritualidade','Spiritualiteit','Duchowość','スピリチュアル','spiritual altar tarot incense encens tütsü sage'),
],
'clothing':[
 ('dresses','Dresses','Elbise','Robes','Kleider','Vestidos','Abiti','Vestidos','Jurken','Sukienki','ワンピース','dress robe elbise kleid vestido abito jurk sukienka'),
 ('skirts','Skirts & pants','Etek ve pantolon','Jupes et pantalons','Röcke & Hosen','Faldas y pantalones','Gonne e pantaloni','Saias e calças','Rokken & broeken','Spódnice i spodnie','スカート・パンツ','skirt jupe etek pants pantalon pantolon trousers jeans'),
 ('sleep','Sleepwear','Pijama','Pyjamas','Nachtwäsche','Pijamas','Pigiami','Pijamas','Nachtkleding','Piżamy','パジャマ','pajama pyjama pijama kimono sleep'),
 ('swim','Swimwear','Mayo','Maillots de bain','Bademode','Bañadores','Costumi da bagno','Moda praia','Badkleding','Stroje kąpielowe','水着','swim bikini mayo maillot'),
 ('costumes','Costumes','Kostüm','Déguisements','Kostüme','Disfraces','Costumi','Fantasias','Kostuums','Kostiumy','コスチューム','costume déguisement kostüm cosplay'),
],
'accessories':[
 ('belts','Belts','Kemer','Ceintures','Gürtel','Cinturones','Cinture','Cintos','Riemen','Paski','ベルト','belt ceinture kemer'),
 ('gloves','Gloves & mittens','Eldiven','Gants et mitaines','Handschuhe','Guantes','Guanti','Luvas','Handschoenen','Rękawiczki','手袋','glove gant eldiven mitten mitaine'),
 ('patches','Patches & badges','Arma ve rozet','Écussons et badges','Aufnäher','Parches','Toppe','Patches','Patches','Naszywki','ワッペン','patch écusson badge rozet'),
],
'handmade_art':[
 ('fiber','Fiber art','Tekstil sanatı','Art textile','Textilkunst','Arte textil','Arte tessile','Arte têxtil','Textielkunst','Sztuka tkaniny','ファイバーアート','embroidery broderie nakış weaving tissage tapestry'),
 ('mixed','Mixed media','Karma teknik','Techniques mixtes','Mischtechnik','Técnica mixta','Tecnica mista','Técnica mista','Gemengde technieken','Techniki mieszane','ミクストメディア','collage mixed'),
],
'craft':[
 ('kits','Kits','Kitler','Kits','Bastelsets','Kits','Kit','Kits','Pakketten','Zestawy','キット','kit diy'),
 ('sewing','Sewing & needlework','Dikiş ve iğne işi','Couture et broderie','Nähen & Sticken','Costura y bordado','Cucito e ricamo','Costura e bordado','Naaien & borduren','Szycie i haft','裁縫・刺繍','sewing couture dikiş embroidery thread needle aiguille'),
],
'paper':[
 ('stickers','Stickers','Çıkartma','Autocollants','Aufkleber','Pegatinas','Adesivi','Adesivos','Stickers','Naklejki','ステッカー','sticker autocollant çıkartma'),
],
'bath':[
 ('haircare','Hair care','Saç bakımı','Soins capillaires','Haarpflege','Cuidado del cabello','Cura dei capelli','Cuidados capilares','Haarverzorging','Pielęgnacja włosów','ヘアケア','shampoo shampoing şampuan hair conditioner'),
],
'kids':[
 ('kparty','Kids\' parties','Çocuk partisi','Fêtes d\'enfants','Kindergeburtstag','Fiestas infantiles','Feste per bambini','Festas infantis','Kinderfeestjes','Przyjęcia dla dzieci','キッズパーティー','birthday anniversaire doğum'),
],
'wedding':[
 ('wjewelry','Wedding jewelry','Düğün takıları','Bijoux de mariage','Hochzeitsschmuck','Joyas de boda','Gioielli da sposa','Joias de casamento','Bruidssieraden','Biżuteria ślubna','ウェディングジュエリー','ring alliance yüzük'),
 ('wgifts','Wedding gifts','Düğün hediyeleri','Cadeaux de mariage','Hochzeitsgeschenke','Regalos de boda','Regali di nozze','Presentes de casamento','Huwelijkscadeaus','Prezenty ślubne','結婚祝い','gift cadeau hediye'),
],
}
XE={'furniture':'🪑','bedding':'🛏️','bathroom':'🛁','office':'🖇️','outdoor':'🌿','curtains':'🪟','spiritual':'🔮','dresses':'👗','skirts':'👖','sleep':'😴','swim':'👙','costumes':'🎭','belts':'🪢','gloves':'🧤','patches':'🏷️','fiber':'🧵','mixed':'✂️','kits':'📦','sewing':'🪡','stickers':'⭐','haircare':'💆','kparty':'🎈','wjewelry':'💍','wgifts':'🎁','women':'👚'}

for c,v in X.items(): D[c]=D[c]+v

X2={
'jewelry':[
 ('watches','Watches','Saat','Montres','Uhren','Relojes','Orologi','Relógios','Horloges','Zegarki','腕時計','watch montre saat uhr reloj orologio relógio horloge zegarek'),
 ('jboxes','Jewelry boxes','Takı kutusu','Rangements pour bijoux','Schmuckkästchen','Joyeros','Portagioie','Porta-joias','Sieradendozen','Szkatułki','ジュエリーボックス','jewelry box boîte à bijoux takı kutusu organizer'),
 ('cufflinks','Cufflinks & tie clips','Kol düğmesi ve kravat iğnesi','Boutons de manchette','Manschettenknöpfe','Gemelos','Gemelli','Abotoaduras','Manchetknopen','Spinki do mankietów','カフスボタン','cufflink manchette kol düğmesi tie clip'),
],
'bags':[
 ('travel','Travel & luggage','Seyahat çantası','Bagages et voyage','Reisetaschen','Bolsos de viaje','Borse da viaggio','Malas e viagem','Reistassen','Torby podróżne','旅行バッグ','travel voyage seyahat luggage duffel weekender'),
 ('beltbags','Belt bags','Bel çantası','Sacs bananes','Gürteltaschen','Riñoneras','Marsupi','Pochetes','Heuptassen','Nerki','ウエストバッグ','belt bag banane bel çantası fanny'),
 ('makeupbags','Makeup bags','Makyaj çantası','Trousses de toilette','Kosmetiktaschen','Neceseres','Pochette trucchi','Nécessaires','Toilettassen','Kosmetyczki','化粧ポーチ','makeup trousse makyaj toiletry cosmetic'),
],
'bath':[
 ('makeup','Makeup','Makyaj','Maquillage','Make-up','Maquillaje','Trucco','Maquiagem','Make-up','Makijaż','メイク','makeup maquillage makyaj lipstick rouge ruj'),
 ('oils','Essential oils','Uçucu yağlar','Huiles essentielles','Ätherische Öle','Aceites esenciales','Oli essenziali','Óleos essenciais','Etherische oliën','Olejki eteryczne','エッセンシャルオイル','essential oil huile essentielle uçucu yağ'),
 ('spa','Spa & relaxation','Spa ve rahatlama','Spa et relaxation','Spa & Entspannung','Spa y relajación','Spa e relax','Spa e relaxamento','Spa & ontspanning','Spa i relaks','スパ・リラックス','spa relax massage'),
],
'pets':[
 ('pclothes','Pet clothing','Hayvan kıyafeti','Vêtements pour animaux','Tierkleidung','Ropa para mascotas','Abbigliamento per animali','Roupas para pets','Dierenkleding','Ubranka dla zwierząt','ペット服','pet sweater bandana manteau chien'),
 ('carriers','Carriers & houses','Taşıma çantası ve kulübe','Transport et logis','Transport & Häuschen','Transportines y casitas','Trasportini e cucce','Transporte e casinhas','Draagtassen & huisjes','Transportery i domki','キャリー・ハウス','carrier house niche kulübe'),
 ('pmemorial','Pet memorials','Anı ürünleri','Souvenirs d\'animaux','Tiergedenken','Recuerdos de mascotas','Ricordi per animali','Lembranças de pets','Gedenkstukken','Pamiątki po zwierzętach','メモリアル','memorial urn urne portrait'),
],
'handmade_art':[
 ('glassart','Glass art','Cam sanatı','Art du verre','Glaskunst','Arte en vidrio','Arte del vetro','Arte em vidro','Glaskunst','Sztuka szkła','ガラスアート','glass verre cam stained vitrail'),
 ('collectibles','Collectibles','Koleksiyon','Collections','Sammlerstücke','Coleccionables','Collezionismo','Colecionáveis','Verzamelobjecten','Kolekcje','コレクション','collectible koleksiyon'),
 ('miniatures','Dolls & miniatures','Bebek ve minyatür','Poupées et miniatures','Puppen & Miniaturen','Muñecas y miniaturas','Bambole e miniature','Bonecas e miniaturas','Poppen & miniaturen','Lalki i miniatury','人形・ミニチュア','miniature dollhouse figurine'),
],
'electronics':[
 ('cases','Cases & covers','Kılıflar','Étuis et housses','Hüllen','Fundas','Custodie','Capas','Hoesjes','Etui','ケース','case étui kılıf laptop sleeve'),
 ('stickers_e','Stickers & skins','Çıkartma ve kaplama','Autocollants et skins','Sticker & Skins','Pegatinas y skins','Adesivi e skin','Adesivos e skins','Stickers & skins','Naklejki i skórki','ステッカー・スキン','skin sticker decal'),
 ('car','Car accessories','Araba aksesuarları','Accessoires auto','Autozubehör','Accesorios de coche','Accessori auto','Acessórios para carro','Auto-accessoires','Akcesoria samochodowe','カー用品','car voiture araba'),
],
'accessories':[
 ('aprons','Aprons','Önlük','Tabliers','Schürzen','Delantales','Grembiuli','Aventais','Schorten','Fartuchy','エプロン','apron tablier önlük'),
 ('umbrellas','Umbrellas','Şemsiye','Parapluies','Regenschirme','Paraguas','Ombrelli','Guarda-chuvas','Paraplu\'s','Parasole','傘','umbrella parapluie şemsiye'),
 ('masks','Masks','Maske','Masques','Masken','Máscaras','Maschere','Máscaras','Maskers','Maski','マスク','mask masque maske'),
],
'wedding':[
 ('wattire','Wedding attire','Düğün kıyafeti','Tenues de mariage','Hochzeitskleidung','Ropa de boda','Abiti da cerimonia','Trajes de casamento','Trouwkleding','Stroje ślubne','ウェディングウェア','veil voile duvak gown'),
],
'toys':[
 ('outdoor_t','Outdoor play','Dış mekân oyunları','Jeux de plein air','Draußen spielen','Juegos al aire libre','Giochi all\'aperto','Brincadeiras ao ar livre','Buitenspeelgoed','Zabawy na zewnątrz','外遊び','kite cerf-volant uçurtma outdoor'),
],
'home':[
 ('food','Food & drinks','Yiyecek ve içecek','Nourriture et boissons','Essen & Trinken','Comida y bebida','Cibo e bevande','Comidas e bebidas','Eten & drinken','Jedzenie i napoje','食品・飲み物','tea thé çay coffee café kahve jam confiture reçel honey miel bal'),
],
}
XE2={'watches':'⌚','jboxes':'🗃️','cufflinks':'👔','travel':'🧳','beltbags':'👝','makeupbags':'💄','makeup':'💄','oils':'🌿','spa':'🧖','pclothes':'🐾','carriers':'🏠','pmemorial':'🕊️','glassart':'🔷','collectibles':'🪙','miniatures':'🏠','cases':'💼','stickers_e':'🏷️','car':'🚗','aprons':'🧑‍🍳','umbrellas':'☂️','masks':'🎭','wattire':'👰','outdoor_t':'🪁','food':'🍯'}
for c,v in X2.items(): D[c]=D[c]+v
out={}
for cat,subs in D.items():
  out[cat]=[{'k':s[0],'n':dict(zip(L,s[1:11])),'w':s[11].split()} for s in subs]
open(os.path.join(os.path.dirname(__file__),'..','public','subcats.json'),'w').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
print(len(out), sum(len(v) for v in out.values()))
E={'rings':'💍','necklaces':'📿','earrings':'✨','bracelets':'🔗','anklets':'🦶','brooches':'📌','body':'💎','sets':'🎁','women':'👗','men':'👔','kidswear':'🧒','knit':'🧶','outer':'🧥','tshirts':'👕','womens':'👠','mens':'👞','kidshoes':'👟','slippers':'🩴','handbags':'👜','totes':'🛍️','backpacks':'🎒','wallets':'👛','pouches':'👝','wall':'🖼️','kitchen':'🍽️','lighting':'💡','pillows':'🛋️','storage':'🧺','plants':'🪴','mugs':'☕','plates':'🥣','vases':'🏺','figures':'🗿','scented':'🕯️','decor':'🕯️','holders':'🪔','melts':'🫧','quilts':'🛏️','table':'🧵','rugs':'🟫','macrame':'🪢','hair':'🎀','hats':'👒','scarves':'🧣','keychains':'🔑','sunglasses':'🕶️','paintings':'🎨','prints':'🖼️','photo':'📷','sculpture':'🗿','drawings':'✏️','soap':'🧼','skincare':'🧴','bathbombs':'🛁','fragrance':'🌸','booksb':'📚','zines':'📰','vinyl':'💿','films':'🎬','beads':'🔮','yarn':'🧶','fabric':'🧵','patterns':'📐','tools':'🛠️','cards':'💌','stationery':'📓','party':'🎉','wrap':'🎁','bridal':'👰','invites':'✉️','wdecor':'💐','favors':'🍬','baby':'🍼','kidsroom':'🧸','kclothes':'👚','learning':'🔤','plush':'🧸','wooden':'🪵','games':'🧩','dolls':'🪆','collars':'🐕','beds':'🛏️','ptoys':'🎾','ptreats':'🦴','phone':'📱','audio':'🎧','gadgets':'🔌','vjewelry':'💍','vclothing':'👗','vhome':'🏺','collect':'🪙','planners':'🗓️','social':'📱','cv':'📄','printables':'🖨️','fiction':'📖','guides':'🧭','tracks':'🎵','samples':'🎛️','script':'✒️','display':'🔠','digiprints':'🖼️','clipart':'🖍️','brushes':'🖌️','crafts':'✂️','business':'📈'}
E.update(XE); E.update(XE2)
for v in out.values():
  for x in v: x['e']=E.get(x['k'],'✨')
open(os.path.join(os.path.dirname(__file__),'..','public','subcats.json'),'w').write(json.dumps(out,ensure_ascii=False,separators=(',',':')))
