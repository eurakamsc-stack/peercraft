//! End-to-end marketplace flow between a seller (Alice) and a buyer (Bob).
use holochain::prelude::*;
use holochain::sweettest::*;
use holochain_keystore::AgentPubKeyExt;
use marketplace::sales::*;
use marketplace::order::PlaceOrderInput;
use marketplace::web::*;
use marketplace::web_checkout::*;
use marketplace::message::*;
use marketplace::note::*;
use marketplace::report::WebReport;
use marketplace::product::UpdateProductInput;
use marketplace_integrity::*;
use std::path::Path;

const SELLER_WALLET: &str = "0x1111111111111111111111111111111111111111";
const BUYER_WALLET: &str = "0x2222222222222222222222222222222222222222";

fn tx(n: u8) -> String {
    format!("0x{}", format!("{:02x}", n).repeat(32))
}

async fn setup() -> (SweetConductorBatch, Vec<SweetCell>) {
    // No admin websocket: it would also bind IPv6 loopback, which some CI containers lack.
    let mut config = SweetConductorConfig::standard();
    config.admin_interfaces = None;
    let mut conductors = SweetConductorBatch::from_config_rendezvous(2, config).await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    // The released settings name the real website node; these tests run without one (the node
    // rule has its own test in setup_with_settings).
    let settings = marketplace_integrity::props::NetworkProps::default();
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap().with_properties(SerializedBytes::try_from(settings).unwrap()).await;
    let apps = conductors.setup_app("peercraft", &[dna_file]).await.unwrap();
    let cells = apps.cells_flattened();
    conductors.exchange_peer_info().await;
    (conductors, cells)
}

fn store() -> Store {
    Store {
        name: "QuietDesk".into(),
        description: "Calm planners".into(),
        wallet_address: SELLER_WALLET.into(),
        logo: String::new(),
        currency: String::new(),
        card_link: String::new(),
        paypal_me: String::new(),
        banner: String::new(),
        tagline: String::new(),
        location: String::new(),
        announcement: String::new(),
        policies: String::new(),
        sections: vec![],
        pickup: String::new(),
        discounts: vec![],
        sale_percent: 0,
        sale_until: 0,
        vacation: false,
        vacation_note: String::new(),
        custom_orders: false,
        min_order: String::new(),
        bundles: vec![],
        offers: vec![],
        sale_from: 0,
        sale_countries: vec![],
        sets: vec![],
        free_ship_over: String::new(),
        free_ship_countries: vec![],
        ship_upgrades: vec![],
        gift_wrap_price: String::new(),
        more: String::new(),
    }
}

/// A code that takes a percent off, without any limits.
fn percent_code(code: &str, percent: u8) -> Discount {
    Discount {
        code: code.into(),
        percent,
        amount: String::new(),
        free_shipping: false,
        starts: 0,
        ends: 0,
        min_total: String::new(),
        max_uses: 0,
    }
}

fn product(store_hash: ActionHash) -> Product {
    Product {
        store_hash,
        title: "Weekly planner".into(),
        description: "A minimal planner".into(),
        price_hot: "1200".into(),
        category: "templates".into(),
        cover_image: String::new(),
        kind: String::new(),
        shipping_hot: String::new(),
        stock: None,
        ships_to: vec![],
        processing_days: 0,
        price_fiat: String::new(),
        shipping_fiat: String::new(),
        images: vec![],
        options: vec![],
        section: String::new(),
        featured: false,
        tags: vec![],
        personalization: String::new(),
        personalization_required: false,
        option_prices: vec![],
        option_stock: vec![],
        shipping_extra_fiat: String::new(),
        ship_rates: vec![],
        extra_personalization: vec![],
        price_on: vec![],
        stock_on: vec![],
        personalization_price: String::new(),
        more: String::new(),
        more_photos: vec![],
        videos: vec![],
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn buy_deliver_and_review() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    // Alice opens a shop and lists a product with a private file.
    let store_rec: Record = alice_c.call(&alice, "create_store", store()).await;
    let store_hash = store_rec.action_address().clone();
    let product_rec: Record = alice_c
        .call(&alice, "create_product", product(store_hash.clone()))
        .await;
    let product_hash = product_rec.action_address().clone();
    // ~2 MB, well above keystore message limits.
    let file_bytes: Vec<u8> = (0..2_000_000u32).map(|i| (i % 251) as u8).collect();
    let info: FileInfo = alice_c
        .call(
            &alice,
            "set_product_file",
            SetProductFileInput {
                product_hash: product_hash.clone(),
                file_name: "planner.pdf".into(),
                mime: "application/pdf".into(),
                data: file_bytes.clone(),
            },
        )
        .await;
    assert_eq!(info.size, file_bytes.len() as u32);

    await_consistency(&cells).await.unwrap();

    // Bob sees the product but not the private file.
    let products: Vec<Link> = bob_c.call(&bob, "get_all_products", ()).await;
    assert_eq!(products.len(), 1);
    let bob_view: Option<FileInfo> = bob_c
        .call(&bob, "get_my_product_file_info", product_hash.clone())
        .await;
    assert!(bob_view.is_none());

    // Bob cannot add products to Alice's store.
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "create_product", product(store_hash.clone()))
        .await;
    assert!(res.is_err(), "buyer must not list in seller's store");

    // A wrong price is rejected.
    let mut bad = Order {
        product_hash: product_hash.clone(),
        seller: alice_key.clone(),
        price_hot: "1".into(),
        buyer_wallet: BUYER_WALLET.into(),
        tx_hash: tx(1),
        quantity: 0,
        shipping_hot: String::new(),
        ship_to: None,
        method: String::new(),
        price_fiat: String::new(),
        shipping_fiat: String::new(),
        currency: String::new(),
        pay_note: String::new(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: String::new(),
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_order", bad.clone()).await;
    assert!(res.is_err(), "order price must match");

    // Bob orders at the right price.
    bad.price_hot = "1200".into();
    let order_rec: Record = bob_c.call(&bob, "create_order", bad).await;
    let order_hash = order_rec.action_address().clone();

    let nothing_yet: Option<OpenedFile> = bob_c
        .call(&bob, "open_delivery", order_hash.clone())
        .await;
    assert!(nothing_yet.is_none());

    // Bob cannot deliver his own order.
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "deliver_order", order_hash.clone())
        .await;
    assert!(res.is_err());

    await_consistency(&cells).await.unwrap();

    // Alice sees the sale and delivers it.
    let sales: Vec<Link> = alice_c.call(&alice, "get_my_sales", ()).await;
    assert_eq!(sales.len(), 1);
    let d1: Record = alice_c
        .call(&alice, "deliver_order", order_hash.clone())
        .await;
    await_consistency(&cells).await.unwrap();
    let d2: Record = alice_c
        .call(&alice, "deliver_order", order_hash.clone())
        .await;
    assert_eq!(d1.action_address(), d2.action_address(), "delivery is idempotent");

    // Only Bob can open it, and he gets the exact file.
    let opened: Option<OpenedFile> = bob_c
        .call(&bob, "open_delivery", order_hash.clone())
        .await;
    let opened = opened.expect("delivered");
    assert_eq!(opened.data, file_bytes);
    assert_eq!(opened.file_name, "planner.pdf");
    let res: Result<Option<OpenedFile>, _> = alice_c
        .call_fallible(&alice, "open_delivery", order_hash.clone())
        .await;
    assert!(res.is_err(), "seller cannot open the buyer's delivery");

    // Bob reviews; Alice may not review her own sale.
    let review = Review {
        product_hash: product_hash.clone(),
        order_hash: order_hash.clone(),
        rating: 5,
        comment: "Lovely".into(),
        photos: vec![],
    };
    let res: Result<Record, _> = alice_c
        .call_fallible(&alice, "create_review", review.clone())
        .await;
    assert!(res.is_err(), "only the buyer can review");
    let _: Record = bob_c.call(&bob, "create_review", review).await;
    await_consistency(&cells).await.unwrap();
    let reviews: Vec<Link> = alice_c
        .call(&alice, "get_reviews_for_product", product_hash.clone())
        .await;
    assert_eq!(reviews.len(), 1);

    // The public web shop window shows the product, its store and rating,
    // using plain-text ids, and never the private file.
    let listed: Vec<WebProduct> = bob_c.call(&bob, "web_list_products", ()).await;
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].id, product_hash.to_string());
    assert_eq!(listed[0].store.name, "QuietDesk");
    assert_eq!(listed[0].rating_count, 1);
    assert_eq!(listed[0].rating_avg, 5.0);
    let page: Option<WebProductPage> = bob_c
        .call(&bob, "web_get_product", product_hash.to_string())
        .await;
    let page = page.expect("listed product page");
    assert_eq!(page.reviews.len(), 1);
    assert_eq!(page.reviews[0].comment, "Lovely");
    let missing: Result<Option<WebProductPage>, _> = bob_c
        .call_fallible(&bob, "web_get_product", "not-a-hash".to_string())
        .await;
    assert!(missing.is_err());

    // What the next big version needs from this one's history copy (ui/src/lib/history.ts): the
    // seller's app reads the buyer's order and review and its own carry-key note with get_order,
    // signatures included, and each one still checks out after a trip through MessagePack.
    let bob_key = cells[1].agent_pubkey().clone();
    let carry: ActionHash = alice_c
        .call(&alice, "add_note", Note { about: None, kind: "carry-key".into(), body: r#"{"key":"x"}"#.into() })
        .await;
    await_consistency(&cells).await.unwrap();
    let review_hash = reviews[0].target.clone().into_action_hash().unwrap();
    for (hash, author) in [(order_hash.clone(), &bob_key), (review_hash, &bob_key), (carry, &alice_key)] {
        let rec: Option<Record> = alice_c.call(&alice, "get_order", hash.clone()).await;
        let rec = rec.expect("readable by its hash");
        let bytes = holochain_serialized_bytes::encode(&rec).unwrap();
        let back: Record = holochain_serialized_bytes::decode(&bytes).unwrap();
        assert_eq!(back, rec);
        assert_eq!(back.action().author(), author);
        assert!(author.verify_signature(back.signature(), back.action().clone()).await.unwrap());
        // Someone else's key, or a changed action, does not pass.
        let other = if author == &bob_key { &alice_key } else { &bob_key };
        assert!(!other.verify_signature(back.signature(), back.action().clone()).await.unwrap());
        if let Ok(dir) = std::env::var("PC_HISTORY_DUMP") {
            std::fs::write(format!("{dir}/{hash}.msgpack"), &bytes).unwrap();
        }
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn store_rules() {
    let (conductors, _cells) = setup().await;
    let alice_c = conductors.get(0).unwrap();
    let alice = _cells[0].zome("marketplace");

    let mut s = store();
    s.wallet_address = "not-a-wallet".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", s).await;
    assert!(res.is_err(), "wallet must be an Ethereum address");

    let rec: Record = alice_c.call(&alice, "create_store", store()).await;
    // A product without a file is not listed in the shared catalogue yet.
    let _: Record = alice_c
        .call(&alice, "create_product", product(rec.action_address().clone()))
        .await;
    // The list asks the other user's app too: wait until both have found each other, or the answer can time out.
    await_consistency(&_cells).await.unwrap();
    let listed: Vec<Link> = alice_c.call(&alice, "get_all_products", ()).await;
    assert!(listed.is_empty());
    let web: Vec<WebProduct> = alice_c.call(&alice, "web_list_products", ()).await;
    assert!(web.is_empty(), "web shop window hides products without a file");

    let mut p = product(rec.action_address().clone());
    p.price_hot = "free".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", p).await;
    assert!(res.is_err(), "price must be a number");

    let mut p = product(rec.action_address().clone());
    p.category = "Cars!".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", p).await;
    assert!(res.is_err(), "a category is a short plain name");
}

#[tokio::test(flavor = "multi_thread")]
async fn buy_after_price_change() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");

    let store_rec: Record = alice_c.call(&alice, "create_store", store()).await;
    let original: Record = alice_c
        .call(&alice, "create_product", product(store_rec.action_address().clone()))
        .await;
    let original_hash = original.action_address().clone();
    let _: FileInfo = alice_c
        .call(
            &alice,
            "set_product_file",
            SetProductFileInput {
                product_hash: original_hash.clone(),
                file_name: "a.txt".into(),
                mime: "text/plain".into(),
                data: b"hello".to_vec(),
            },
        )
        .await;
    let mut cheaper = product(store_rec.action_address().clone());
    cheaper.price_hot = "800".into();
    #[derive(serde::Serialize, Debug)]
    struct Upd {
        original_product_hash: ActionHash,
        previous_product_hash: ActionHash,
        updated_product: Product,
    }
    let rev: Record = alice_c
        .call(
            &alice,
            "update_product",
            Upd {
                original_product_hash: original_hash.clone(),
                previous_product_hash: original_hash.clone(),
                updated_product: cheaper,
            },
        )
        .await;
    await_consistency(&cells).await.unwrap();

    let order: Record = bob_c
        .call(
            &bob,
            "create_order",
            Order {
                product_hash: rev.action_address().clone(),
                seller: cells[0].agent_pubkey().clone(),
                price_hot: "800".into(),
                buyer_wallet: BUYER_WALLET.into(),
                tx_hash: tx(7),
                quantity: 0,
                shipping_hot: String::new(),
                ship_to: None,
                method: String::new(),
                price_fiat: String::new(),
                shipping_fiat: String::new(),
                currency: String::new(),
                pay_note: String::new(),
                contact: None,
                web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: String::new(),
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
            },
        )
        .await;
    let found: ActionHash = bob_c
        .call(&bob, "get_original_product_hash", rev.action_address().clone())
        .await;
    assert_eq!(found, original_hash);
    await_consistency(&cells).await.unwrap();
    let _: Record = alice_c
        .call(&alice, "deliver_order", order.action_address().clone())
        .await;
    await_consistency(&cells).await.unwrap();
    let opened: Option<OpenedFile> = bob_c
        .call(&bob, "open_delivery", order.action_address().clone())
        .await;
    assert_eq!(opened.unwrap().data, b"hello".to_vec());
    let _: Record = bob_c
        .call(
            &bob,
            "create_review",
            Review {
                product_hash: original_hash,
                order_hash: order.action_address().clone(),
                rating: 4,
                comment: String::new(),
                photos: vec![],
            },
        )
        .await;
}

#[tokio::test(flavor = "multi_thread")]
async fn physical_order_ship_and_track() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    let store_rec: Record = alice_c.call(&alice, "create_store", store()).await;
    let mut ring = product(store_rec.action_address().clone());
    ring.title = "Silver ring".into();
    ring.category = "jewelry".into();
    ring.price_hot = "500".into();
    ring.kind = "physical".into();
    ring.shipping_hot = "50".into();
    ring.stock = Some(3);
    ring.ships_to = vec!["TR".into(), "DE".into()];
    ring.processing_days = 2;

    // Bad shipping data is rejected.
    let mut bad = ring.clone();
    bad.ships_to = vec!["turkey".into()];
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", bad).await;
    assert!(res.is_err(), "country codes must be two letters");

    // A physical product is listed right away, without a file.
    let product_rec: Record = alice_c.call(&alice, "create_product", ring.clone()).await;
    let product_hash = product_rec.action_address().clone();
    await_consistency(&cells).await.unwrap();
    let listed: Vec<WebProduct> = bob_c.call(&bob, "web_list_products", ()).await;
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].kind, "physical");
    assert_eq!(listed[0].shipping_hot, "50");
    assert!(listed[0].in_stock);

    let order = |qty: u32, shipping: &str, n: u8| Order {
        product_hash: product_hash.clone(),
        seller: alice_key.clone(),
        price_hot: "500".into(),
        buyer_wallet: BUYER_WALLET.into(),
        tx_hash: tx(n),
        quantity: qty,
        shipping_hot: shipping.into(),
        ship_to: None,
        method: String::new(),
        price_fiat: String::new(),
        shipping_fiat: String::new(),
        currency: String::new(),
        pay_note: String::new(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: String::new(),
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };

    // No address, wrong shipping or too many items: rejected.
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_order", order(1, "50", 1)).await;
    assert!(res.is_err(), "physical order needs an address");
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "place_order", PlaceOrderInput { order: order(1, "0", 2), address: Some("x".into()), details: None })
        .await;
    assert!(res.is_err(), "shipping must match");
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "place_order", PlaceOrderInput { order: order(4, "50", 3), address: Some("x".into()), details: None })
        .await;
    assert!(res.is_err(), "cannot order more than the stock");

    // Bob orders two rings with his address.
    let address = "Bob Builder\nAtaturk Cd. 1\n34000 Istanbul\nTR";
    let order_rec: Record = bob_c
        .call(&bob, "place_order", PlaceOrderInput { order: order(2, "50", 4), address: Some(address.into()), details: None })
        .await;
    let order_hash = order_rec.action_address().clone();
    await_consistency(&cells).await.unwrap();

    // Only buyer and seller can read the address; it is not in the public entry.
    let seen: Option<String> = alice_c.call(&alice, "read_ship_to", order_hash.clone()).await;
    assert_eq!(seen.as_deref(), Some(address));
    let mine: Option<String> = bob_c.call(&bob, "read_ship_to", order_hash.clone()).await;
    assert_eq!(mine.as_deref(), Some(address));
    let stored: Order = order_rec.entry().to_app_option().unwrap().unwrap();
    let raw = format!("{:?}", stored);
    assert!(!raw.contains("Istanbul"), "address must be encrypted");

    // A physical order cannot be "delivered" as a file; it is shipped.
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "deliver_order", order_hash.clone()).await;
    assert!(res.is_err());
    let shipment = Shipment { carrier: "PTT Kargo".into(), tracking: "TR123\"456".into(), note: "Thanks!".into() };
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "ship_order", ShipOrderInput { order_hash: order_hash.clone(), shipment: shipment.clone() })
        .await;
    assert!(res.is_err(), "buyer cannot ship");
    let _: Record = alice_c
        .call(&alice, "ship_order", ShipOrderInput { order_hash: order_hash.clone(), shipment })
        .await;
    await_consistency(&cells).await.unwrap();

    // Bob sees the tracking info.
    let opened: Option<OpenedFile> = bob_c.call(&bob, "open_delivery", order_hash.clone()).await;
    let opened = opened.expect("shipment notice");
    assert_eq!(opened.mime, SHIPMENT_MIME);
    let text = String::from_utf8(opened.data).unwrap();
    assert!(text.contains("PTT Kargo") && text.contains("TR123\\\"456"), "{text}");

    // Stock went from 3 to 1.
    let latest: Option<Record> = bob_c.call(&bob, "get_latest_product", product_hash.clone()).await;
    let p: Product = latest.unwrap().entry().to_app_option().unwrap().unwrap();
    assert_eq!(p.stock, Some(1));
}


#[tokio::test(flavor = "multi_thread")]
async fn card_order_for_handmade_item() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    // A shop can be saved before it has a way to get paid; card needs a currency.
    let mut s = store();
    s.wallet_address = String::new();
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_store", Store { currency: String::new(), ..s.clone() }).await;
    assert!(res.is_ok(), "shop without payment ways can be saved: {res:?}");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_store", Store { currency: "XX".into(), ..s.clone() }).await;
    assert!(res.is_err(), "a currency, when set, must be valid");
    s.card_link = "https://buy.stripe.com/test_123".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", s.clone()).await;
    assert!(res.is_err(), "card needs a currency");
    s.currency = "CAD".into();
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;

    // Card-only product: no HOT price.
    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "jewelry".into();
    p.price_hot = String::new();
    p.price_fiat = "25.50".into();
    p.shipping_fiat = "5".into();
    p.stock = Some(2);
    let res: Result<Record, _> = alice_c
        .call_fallible(&alice, "create_product", Product { price_fiat: String::new(), ..p.clone() })
        .await;
    assert!(res.is_err(), "a product needs some price");
    let prod: Record = alice_c.call(&alice, "create_product", p).await;
    await_consistency(&cells).await.unwrap();

    let order = |method: &str, currency: &str| Order {
        product_hash: prod.action_address().clone(),
        seller: alice_key.clone(),
        price_hot: String::new(),
        buyer_wallet: String::new(),
        tx_hash: String::new(),
        quantity: 1,
        shipping_hot: String::new(),
        ship_to: None,
        method: method.into(),
        price_fiat: "25.50".into(),
        shipping_fiat: "5".into(),
        currency: currency.into(),
        pay_note: "Paid as Bob B.".into(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: if method == "cash" { String::new() } else { "CA".into() },
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };
    let place = |o: Order| PlaceOrderInput { order: o, address: Some("Bob, 1 Main St, Toronto".into()), details: None };

    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(order("paypal", "CAD"))).await;
    assert!(res.is_err(), "shop does not take PayPal");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(order("card", "USD"))).await;
    assert!(res.is_err(), "currency must match");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(order("hot", "CAD"))).await;
    assert!(res.is_err(), "HOT order needs HOT details");

    let rec: Record = bob_c.call(&bob, "place_order", place(order("card", "CAD"))).await;
    await_consistency(&cells).await.unwrap();

    let listed: Vec<WebProduct> = bob_c.call(&bob, "web_list_products", ()).await;
    assert_eq!(listed[0].price_fiat, "25.50");
    assert_eq!(listed[0].shipping_fiat, "5");
    assert_eq!(listed[0].store.currency, "CAD");
    assert_eq!(listed[0].store.methods, vec!["card".to_string()]);

    // Seller confirms the card payment outside PeerCraft and ships.
    let _: Record = alice_c
        .call(
            &alice,
            "ship_order",
            ShipOrderInput {
                order_hash: rec.action_address().clone(),
                shipment: Shipment { carrier: "Canada Post".into(), tracking: "CP1".into(), note: String::new() },
            },
        )
        .await;
}

#[tokio::test(flavor = "multi_thread")]
async fn web_order_in_browser() {
    let (conductors, cells) = setup().await;
    let (alice_c, node_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    // Bob plays the always-on node that places orders for web buyers.
    let node = cells[1].zome("marketplace");

    let mut s = store();
    s.wallet_address = String::new();
    s.card_link = "https://buy.stripe.com/test_123".into();
    s.paypal_me = "QuietDesk".into();
    s.currency = "EUR".into();
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;
    let sh = store_rec.action_address().clone();

    let mut ring = product(sh.clone());
    ring.title = "Silver ring".into();
    ring.kind = "physical".into();
    ring.category = "jewelry".into();
    ring.price_hot = String::new();
    ring.price_fiat = "40".into();
    ring.shipping_fiat = "6.50".into();
    let ring_rec: Record = alice_c.call(&alice, "create_product", ring).await;

    let mut planner = product(sh);
    planner.price_hot = String::new();
    planner.price_fiat = "9".into();
    let planner_rec: Record = alice_c.call(&alice, "create_product", planner).await;
    let _: FileInfo = alice_c
        .call(
            &alice,
            "set_product_file",
            SetProductFileInput {
                product_hash: planner_rec.action_address().clone(),
                file_name: "planner.pdf".into(),
                mime: "application/pdf".into(),
                data: b"%PDF planner".to_vec(),
            },
        )
        .await;
    await_consistency(&cells).await.unwrap();

    let code_a = "a".repeat(40);
    let code_b = "b".repeat(40);
    let input = |id: &ActionHash, method: &str, code: &str, address: &str| WebOrderInput {
        product_id: id.to_string(),
        method: method.into(),
        quantity: 2,
        pay_note: "Paid as Jane".into(),
        address: address.into(),
        email: "jane@example.com".into(),
        code: code.into(),
        choices: vec![],
        discount_code: String::new(),
        answered: vec![],
        details: String::new(),
        country: if address.is_empty() { String::new() } else { "FR".into() },
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        basket_products: vec![],
        discount_amount: String::new(),
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        more: String::new(),
    };
    let ring_id = ring_rec.action_address();
    let planner_id = planner_rec.action_address();

    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(ring_id, "hot", &code_a, "Jane, Paris")).await;
    assert!(res.is_err(), "HOT is app-only");
    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(ring_id, "card", "short", "Jane, Paris")).await;
    assert!(res.is_err(), "code too short");
    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(ring_id, "card", &code_a, "")).await;
    assert!(res.is_err(), "physical needs an address");
    let res: Result<WebOrderPlaced, _> = node_c
        .call_fallible(&node, "web_place_order", WebOrderInput { email: "nope".into(), ..input(ring_id, "card", &code_a, "Jane, Paris") })
        .await;
    assert!(res.is_err(), "needs an e-mail");

    let ring_order: WebOrderPlaced = node_c.call(&node, "web_place_order", input(ring_id, "card", &code_a, "Jane Doe, 1 Rue X, Paris")).await;
    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(ring_id, "card", &code_a, "Jane, Paris")).await;
    assert!(res.is_err(), "a code is used once");
    let planner_order: WebOrderPlaced = node_c.call(&node, "web_place_order", input(planner_id, "paypal", &code_b, "")).await;
    await_consistency(&cells).await.unwrap();

    // Status before the seller acts.
    let st: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", code_a.clone()).await;
    let st = st.expect("order found");
    assert_eq!((st.status.as_str(), st.title.as_str(), st.quantity), ("placed", "Silver ring", 2));
    assert_eq!((st.price_fiat.as_str(), st.shipping_fiat.as_str(), st.currency.as_str()), ("40", "6.50", "EUR"));
    let none: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", "c".repeat(40)).await;
    assert!(none.is_none(), "unknown code finds nothing");

    // The seller sees the address and e-mail, then ships.
    let ring_hash = ActionHash::try_from(ring_order.order_id.clone()).unwrap();
    let addr: Option<String> = alice_c.call(&alice, "read_ship_to", ring_hash.clone()).await;
    assert_eq!(addr.as_deref(), Some("Jane Doe, 1 Rue X, Paris"));
    let mail: Option<String> = alice_c.call(&alice, "read_contact", ring_hash.clone()).await;
    assert_eq!(mail.as_deref(), Some("jane@example.com"));
    let _: Record = alice_c
        .call(
            &alice,
            "ship_order",
            ShipOrderInput {
                order_hash: ring_hash,
                shipment: Shipment { carrier: "La Poste".into(), tracking: "LP42".into(), note: String::new() },
            },
        )
        .await;

    // The seller delivers the digital file.
    let planner_hash = ActionHash::try_from(planner_order.order_id.clone()).unwrap();
    let _: Record = alice_c.call(&alice, "deliver_order", planner_hash).await;
    await_consistency(&cells).await.unwrap();

    let st: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", code_a.clone()).await;
    let st = st.unwrap();
    assert_eq!(st.status, "shipped");
    assert!(st.shipment.contains("LP42"), "{}", st.shipment);

    let st: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", code_b.clone()).await;
    assert_eq!(st.unwrap().status, "delivered");
    let file: Option<WebFile> = node_c.call(&node, "web_download", code_b).await;
    let file = file.expect("file ready");
    assert_eq!(file.file_name, "planner.pdf");
    assert_eq!(file.data_base64, "JVBERiBwbGFubmVy");

    // The web buyer reports a problem; the seller sees it.
    let bad: Result<(), _> = node_c
        .call_fallible(&node, "web_report", WebReportInput { code: code_a.clone(), reason: "nonsense".into(), message: "x".into() })
        .await;
    assert!(bad.is_err(), "unknown reason");
    let _: () = node_c
        .call(&node, "web_report", WebReportInput { code: code_a.clone(), reason: "not_received".into(), message: "Still waiting after 3 weeks".into() })
        .await;
    await_consistency(&cells).await.unwrap();
    let reports: Vec<Record> = alice_c.call(&alice, "get_reports_about_me", ()).await;
    assert_eq!(reports.len(), 1);
    let st: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", code_a.clone()).await;
    assert!(st.unwrap().reported);
    let all: Vec<Record> = node_c.call(&node, "list_all_reports", ()).await;
    assert_eq!(all.len(), 1);
    // The owner panel's list: the report with its listing and shop, and nothing about the buyer.
    let panel: Vec<WebReport> = node_c.call(&node, "web_reports", ()).await;
    assert_eq!(panel.len(), 1);
    assert_eq!((panel[0].reason.as_str(), panel[0].message.as_str()), ("not_received", "Still waiting after 3 weeks"));
    assert!(panel[0].web && panel[0].sent);
    assert_eq!(panel[0].product_id, ring_id.to_string());
    assert_eq!(panel[0].store_id, store_rec.action_address().to_string());
    assert!(!format!("{:?}", panel[0]).contains("Paris"), "no address in the owner's list");

    // The node hides the shop from its web shop window.
    let listed: Vec<WebProduct> = node_c.call(&node, "web_list_products", ()).await;
    assert!(!listed.is_empty());
    let _: () = node_c.call(&node, "hide_store", store_rec.action_address().clone()).await;
    let listed: Vec<WebProduct> = node_c.call(&node, "web_list_products", ()).await;
    assert!(listed.is_empty(), "hidden shop is not listed");
    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(ring_id, "card", &"d".repeat(40), "Jane, Paris")).await;
    assert!(res.is_err(), "hidden shop takes no web orders");
    let _: () = node_c.call(&node, "unhide_store", store_rec.action_address().clone()).await;
    let listed: Vec<WebProduct> = node_c.call(&node, "web_list_products", ()).await;
    assert!(!listed.is_empty(), "shown again");

    // A busy day: 100 buyers order from the same shop at the same moment. The node used to
    // refuse every order after the 30th in ten minutes; now every one of them goes through.
    let codes: Vec<String> = (0..100).map(|i| format!("crowd{:035}", i)).collect();
    let crowd = codes.iter().map(|code| {
        node_c.call_fallible::<_, WebOrderPlaced>(&node, "web_place_order", input(planner_id, "paypal", code, ""))
    });
    let placed = futures::future::join_all(crowd).await;
    let refused: Vec<String> = placed.iter().filter_map(|r| r.as_ref().err().map(|e| format!("{e:?}"))).collect();
    assert!(refused.is_empty(), "{} of 100 orders refused, first: {:?}", refused.len(), refused.first());
    let st: Option<WebOrderStatus> = node_c.call(&node, "web_order_status", codes[99].clone()).await;
    assert!(st.is_some(), "the 100th buyer finds the order");
    let res: Result<WebOrderPlaced, _> = node_c.call_fallible(&node, "web_place_order", input(planner_id, "paypal", &codes[0], "")).await;
    assert!(res.is_err(), "a code is still used once after 100 orders");
}

#[tokio::test(flavor = "multi_thread")]
async fn options_photos_shop_page_and_messages() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();
    let bob_key = cells[1].agent_pubkey().clone();

    // Shop page details: cover photo, tagline, location, policies.
    let mut s = store();
    s.card_link = "https://buy.stripe.com/test_123".into();
    s.currency = "CAD".into();
    s.banner = "data:image/jpeg;base64,AAAA".into();
    s.tagline = "Beaded jewellery made by hand".into();
    s.location = "Montreal, Canada".into();
    s.policies = "Returns within 14 days.".into();
    s.sections = vec!["Custom necklaces".into(), "Kids".into()];
    let bad = Store { tagline: "x".repeat(121), ..s.clone() };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", bad).await;
    assert!(res.is_err(), "tagline too long");
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;

    // A product with two options and two extra photos.
    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "jewelry".into();
    p.price_fiat = "30".into();
    p.shipping_fiat = "0".into();
    p.images = vec!["data:image/jpeg;base64,BBBB".into(), "data:image/jpeg;base64,CCCC".into()];
    p.cover_image = "data:image/jpeg;base64,ZZZZ".into();
    p.featured = true;
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { section: "Rings".into(), ..p.clone() }).await;
    assert!(res.is_err(), "section must be one of the shop's");
    p.section = "Kids".into();
    p.options = vec![
        ProductOption { name: "Size".into(), values: vec!["S".into(), "M".into()] },
        ProductOption { name: "Colour".into(), values: vec!["Gold".into(), "Silver".into()] },
    ];
    let extra = |name: &str| ProductOption { name: name.into(), values: vec!["A".into()] };
    let four = vec![p.options[0].clone(), p.options[1].clone(), extra("Fabric"), extra("Extra")];
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { options: four, ..p.clone() }).await;
    assert!(res.is_err(), "at most three options");
    let dup = vec![ProductOption { name: "Size".into(), values: vec!["S".into(), "S".into()] }];
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { options: dup, ..p.clone() }).await;
    assert!(res.is_err(), "choices must differ");
    let res: Result<Record, _> = alice_c
        .call_fallible(&alice, "create_product", Product { images: vec!["not an image".into()], ..p.clone() })
        .await;
    assert!(res.is_err(), "extra photos must be images");
    let prod: Record = alice_c.call(&alice, "create_product", p).await;
    await_consistency(&cells).await.unwrap();

    let listed: Vec<WebProduct> = bob_c.call(&bob, "web_list_products", ()).await;
    assert_eq!(listed[0].photos, 3);
    assert_eq!(listed[0].options.len(), 2);
    assert!(listed[0].store.has_banner);
    assert_eq!(listed[0].store.location, "Montreal, Canada");
    assert_eq!(listed[0].section, "Kids");
    assert!(listed[0].featured);
    let photo: String = bob_c
        .call(&bob, "web_product_photo", WebPhotoInput { id: prod.action_address().to_string(), n: 2 })
        .await;
    assert_eq!(photo, "data:image/jpeg;base64,CCCC");
    let banner: String = bob_c.call(&bob, "web_store_banner", store_rec.action_address().to_string()).await;
    assert_eq!(banner, "data:image/jpeg;base64,AAAA");

    // Orders must pick one offered choice per option.
    let order = |choices: Vec<&str>| PlaceOrderInput {
        order: Order {
            product_hash: prod.action_address().clone(),
            seller: alice_key.clone(),
            price_hot: String::new(),
            buyer_wallet: String::new(),
            tx_hash: String::new(),
            quantity: 1,
            shipping_hot: String::new(),
            ship_to: None,
            method: "card".into(),
            price_fiat: "30".into(),
            shipping_fiat: "0".into(),
            currency: "CAD".into(),
            pay_note: "Bob".into(),
            contact: None,
            web_ref: String::new(),
            choices: choices.into_iter().map(String::from).collect(),
            store_rev: None,
            discount_code: String::new(),
            discount_percent: 0,
            sale_percent: 0,
            answered: vec![],
            details: None,
            ship_country: String::new(),
            basket: String::new(),
            basket_items: 0,
            basket_total: String::new(),
            bundle_percent: 0,
            discount_amount: String::new(),
            basket_products: vec![],
            ship_upgrade: String::new(),
            ship_upgrade_fiat: String::new(),
            gift_wrap: false,
            gift_wrap_fiat: String::new(),
            more: String::new(),
        },
        address: Some("Bob, 1 Main St".into()),
        details: None,
    };
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order(vec!["M"])).await;
    assert!(res.is_err(), "every option needs a choice");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order(vec!["XL", "Gold"])).await;
    assert!(res.is_err(), "choice must be offered");
    let rec: Record = bob_c.call(&bob, "place_order", order(vec!["M", "Silver"])).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!(o.choices, vec!["M".to_string(), "Silver".to_string()]);

    // Bob asks a question; Alice answers. Only they can read it.
    let res: Result<ActionHash, _> = bob_c
        .call_fallible(&bob, "send_message", SendMessageInput { to: bob_key.clone(), about: None, text: "hi".into() })
        .await;
    assert!(res.is_err(), "no messages to yourself");
    let _: ActionHash = bob_c
        .call(&bob, "send_message", SendMessageInput { to: alice_key.clone(), about: Some(rec.action_address().clone()), text: "When will it ship?".into() })
        .await;
    await_consistency(&cells).await.unwrap();
    let inbox: Vec<PlainMessage> = alice_c.call(&alice, "get_my_messages", ()).await;
    assert_eq!(inbox.len(), 1);
    assert_eq!(inbox[0].text, "When will it ship?");
    assert_eq!(inbox[0].from, bob_key);
    let _: ActionHash = alice_c
        .call(&alice, "send_message", SendMessageInput { to: bob_key.clone(), about: Some(rec.action_address().clone()), text: "Tomorrow!".into() })
        .await;
    await_consistency(&cells).await.unwrap();
    let thread: Vec<PlainMessage> = bob_c.call(&bob, "get_my_messages", ()).await;
    assert_eq!(thread.iter().map(|m| m.text.as_str()).collect::<Vec<_>>(), vec!["When will it ship?", "Tomorrow!"]);
}

#[tokio::test(flavor = "multi_thread")]
async fn discounts_pickup_and_photo_reviews() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    // A shop that starts with card payments only.
    let mut s = store();
    s.wallet_address = String::new();
    s.card_link = "https://buy.stripe.com/test_123".into();
    s.currency = "EUR".into();
    let bad = Store { discounts: vec![percent_code("half", 50)], ..s.clone() };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", bad).await;
    assert!(res.is_err(), "codes are capital letters");
    let bad = Store { discounts: vec![percent_code("ALL", 100)], ..s.clone() };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", bad).await;
    assert!(res.is_err(), "at most 90 percent");
    let store_rec: Record = alice_c.call(&alice, "create_store", s.clone()).await;

    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "ceramics".into();
    p.price_hot = String::new();
    p.price_fiat = "40".into();
    p.shipping_fiat = "8".into();
    let prod: Record = alice_c.call(&alice, "create_product", p).await;

    // Later the seller adds pickup and a discount code.
    let s2 = Store {
        pickup: "Kadıköy, Istanbul".into(),
        discounts: vec![percent_code("WELCOME10", 10)],
        ..s
    };
    let _: Record = alice_c
        .call(&alice, "update_store", marketplace::store::UpdateStoreInput {
            original_store_hash: store_rec.action_address().clone(),
            previous_store_hash: store_rec.action_address().clone(),
            updated_store: s2,
        })
        .await;
    await_consistency(&cells).await.unwrap();

    let order = |method: &str, code: &str, pct: u8, shipping: &str| Order {
        product_hash: prod.action_address().clone(),
        seller: alice_key.clone(),
        price_hot: String::new(),
        buyer_wallet: String::new(),
        tx_hash: String::new(),
        quantity: 1,
        shipping_hot: String::new(),
        ship_to: None,
        method: method.into(),
        price_fiat: "40".into(),
        shipping_fiat: shipping.into(),
        currency: "EUR".into(),
        pay_note: String::new(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: code.into(),
        discount_percent: pct,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: if method == "cash" { String::new() } else { "FR".into() },
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };
    let ship = |o: Order| PlaceOrderInput { order: o, address: Some("Bob, Paris".into()), details: None };
    let pick = |o: Order| PlaceOrderInput { order: o, address: None, details: None };

    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", ship(order("card", "NOPE", 10, "8"))).await;
    assert!(res.is_err(), "unknown code");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", pick(order("cash", "", 0, "8"))).await;
    assert!(res.is_err(), "pickup has no shipping");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", ship(order("cash", "", 0, ""))).await;
    assert!(res.is_err(), "pickup has no address");

    // The updated shop is used: pickup and the code are accepted.
    // Whatever percent the screen sends, the order carries the one of the code.
    let rec: Record = bob_c.call(&bob, "place_order", ship(order("card", "WELCOME10", 50, "8"))).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!(o.discount_percent, 10);
    assert!(o.store_rev.is_some());
    let pickup_rec: Record = bob_c.call(&bob, "place_order", pick(order("cash", "", 0, ""))).await;
    await_consistency(&cells).await.unwrap();

    let pct: u8 = bob_c
        .call(&bob, "web_discount", WebDiscountInput { product_id: prod.action_address().to_string(), code: "welcome10".into() })
        .await;
    assert_eq!(pct, 10);
    let listed: Vec<WebProduct> = bob_c.call(&bob, "web_list_products", ()).await;
    assert_eq!(listed[0].store.pickup, "Kadıköy, Istanbul");
    assert!(listed[0].store.methods.contains(&"cash".to_string()));
    assert!(listed[0].store.has_discounts);

    // A review with photos (at most 3).
    let review = |n: usize| Review {
        product_hash: prod.action_address().clone(),
        order_hash: pickup_rec.action_address().clone(),
        rating: 5,
        comment: "Beautiful bowl".into(),
        photos: vec!["data:image/jpeg;base64,AAAA".into(); n],
    };
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_review", review(4)).await;
    assert!(res.is_err(), "too many photos");
    let r: Record = bob_c.call(&bob, "create_review", review(2)).await;
    let back: Review = r.entry().to_app_option().unwrap().unwrap();
    assert_eq!(back.photos.len(), 2);
}

#[tokio::test(flavor = "multi_thread")]
async fn sale_vacation_personalization_choice_prices_and_replies() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    let mut s = store();
    s.wallet_address = String::new();
    s.card_link = "https://buy.stripe.com/test_123".into();
    s.currency = "EUR".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", Store { sale_percent: 95, ..s.clone() }).await;
    assert!(res.is_err(), "sale at most 90 percent");
    s.sale_percent = 20;
    let store_rec: Record = alice_c.call(&alice, "create_store", s.clone()).await;

    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "jewelry".into();
    p.price_hot = String::new();
    p.price_fiat = "40".into();
    p.shipping_fiat = "0".into();
    p.options = vec![ProductOption { name: "Size".into(), values: vec!["S".into(), "L".into()] }];
    p.option_prices = vec!["40".into(), "60".into()];
    p.option_stock = vec![1, 5];
    p.personalization = "Name to engrave".into();
    p.personalization_required = true;
    p.tags = vec!["boho".into(), "ring".into()];
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { tags: vec!["Boho".into()], ..p.clone() }).await;
    assert!(res.is_err(), "tags are lowercase");
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { option_prices: vec!["40".into()], ..p.clone() }).await;
    assert!(res.is_err(), "one price per choice");
    let prod: Record = alice_c.call(&alice, "create_product", p).await;
    await_consistency(&cells).await.unwrap();

    let order = |choice: &str, price: &str, qty: u32, text: &str| PlaceOrderInput {
        order: Order {
            product_hash: prod.action_address().clone(),
            seller: alice_key.clone(),
            price_hot: String::new(),
            buyer_wallet: String::new(),
            tx_hash: String::new(),
            quantity: qty,
            shipping_hot: String::new(),
            ship_to: None,
            method: "card".into(),
            price_fiat: price.into(),
            shipping_fiat: "0".into(),
            currency: "EUR".into(),
            pay_note: "Bob".into(),
            contact: None,
            web_ref: String::new(),
            choices: vec![choice.into()],
            store_rev: None,
            discount_code: String::new(),
            discount_percent: 0,
            sale_percent: 0,
            answered: vec![!text.is_empty()],
            details: None,
            ship_country: String::new(),
            basket: String::new(),
            basket_items: 0,
            basket_total: String::new(),
            bundle_percent: 0,
            discount_amount: String::new(),
            basket_products: vec![],
            ship_upgrade: String::new(),
            ship_upgrade_fiat: String::new(),
            gift_wrap: false,
            gift_wrap_fiat: String::new(),
            more: String::new(),
        },
        address: Some("Bob, Paris".into()),
        details: Some(text.to_string()),
    };
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order("L", "40", 1, "Bob")).await;
    assert!(res.is_err(), "L costs 60");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order("L", "60", 1, "")).await;
    assert!(res.is_err(), "personalization is required");
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order("S", "40", 2, "Bob")).await;
    assert!(res.is_err(), "only one S left");
    let rec: Record = bob_c.call(&bob, "place_order", order("L", "60", 1, "Bob")).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!(o.sale_percent, 20, "the shop sale is filled in");
    assert_eq!(o.answered, vec![true]);
    await_consistency(&cells).await.unwrap();
    // What Bob wrote is sealed: Alice opens it.
    let text: Option<String> = alice_c.call(&alice, "read_details", rec.action_address().clone()).await;
    assert_eq!(text.as_deref(), Some("Bob"));

    // Reviews get one public reply from the seller.
    let review = Review {
        product_hash: prod.action_address().clone(),
        order_hash: rec.action_address().clone(),
        rating: 5,
        comment: "Lovely".into(),
        photos: vec![],
    };
    let r: Record = bob_c.call(&bob, "create_review", review).await;
    await_consistency(&cells).await.unwrap();
    let res: Result<(), _> = bob_c
        .call_fallible(&bob, "reply_to_review", marketplace::review::ReplyInput { review_hash: r.action_address().clone(), text: "me too".into() })
        .await;
    assert!(res.is_err(), "only the seller replies");
    let _: () = alice_c
        .call(&alice, "reply_to_review", marketplace::review::ReplyInput { review_hash: r.action_address().clone(), text: "Thank you!".into() })
        .await;
    await_consistency(&cells).await.unwrap();
    let reply: Option<String> = bob_c.call(&bob, "get_review_reply", r.action_address().clone()).await;
    assert_eq!(reply.as_deref(), Some("Thank you!"));

    // Vacation: no new orders.
    let _: Record = alice_c
        .call(&alice, "update_store", marketplace::store::UpdateStoreInput {
            original_store_hash: store_rec.action_address().clone(),
            previous_store_hash: store_rec.action_address().clone(),
            updated_store: Store { vacation: true, vacation_note: "Back in May".into(), ..s },
        })
        .await;
    await_consistency(&cells).await.unwrap();
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", order("L", "60", 1, "Bob")).await;
    assert!(res.is_err(), "shop is on vacation");
}

#[tokio::test(flavor = "multi_thread")]
async fn country_shipping_offers_bundles_and_minimum() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    let mut s = store();
    s.wallet_address = String::new();
    s.currency = "CAD".into();
    s.card_link = "https://buy.stripe.com/test_1".into();
    s.discounts = vec![percent_code("WELCOME10", 10)];
    s.offers = vec![Offer { kind: "thanks".into(), code: "WELCOME10".into(), percent: 15 }];
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", s.clone()).await;
    assert!(res.is_err(), "offer codes must differ from discount codes");
    s.offers = vec![Offer { kind: "thanks".into(), code: "THANKS15".into(), percent: 15 }];
    s.bundles = vec![Bundle { min_items: 3, min_amount: String::new(), percent: 20 }];
    s.min_order = "30".into();
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;

    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "jewelry".into();
    p.price_hot = String::new();
    p.price_fiat = "20".into();
    p.shipping_fiat = "5".into();
    p.shipping_extra_fiat = "1.50".into();
    p.ship_rates = vec![ShipRate { country: "US".into(), price: "12".into(), extra: "3".into() }];
    p.personalization = "Name".into();
    p.extra_personalization = vec![PersonalizationField { prompt: "Date".into(), required: true, price: String::new() }];
    let res: Result<Record, _> = alice_c
        .call_fallible(&alice, "create_product", Product { ship_rates: vec![ShipRate { country: "us".into(), price: "1".into(), extra: String::new() }], ..p.clone() })
        .await;
    assert!(res.is_err(), "country codes are two capital letters");
    let prod: Record = alice_c.call(&alice, "create_product", p).await;
    let pid = prod.action_address().clone();

    let order = |qty: u32, country: &str, shipping: &str, date: &str, bundle: u8, items: u32, total: &str| Order {
        product_hash: pid.clone(),
        seller: alice_key.clone(),
        price_hot: String::new(),
        buyer_wallet: String::new(),
        tx_hash: String::new(),
        quantity: qty,
        shipping_hot: String::new(),
        ship_to: None,
        method: "card".into(),
        price_fiat: "20".into(),
        shipping_fiat: shipping.into(),
        currency: "CAD".into(),
        pay_note: "Bob".into(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![true, !date.is_empty()],
        details: None,
        ship_country: country.into(),
        basket: "b1".into(),
        basket_items: items,
        basket_total: total.into(),
        bundle_percent: bundle,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };
    let place = |o: Order| PlaceOrderInput { order: o, address: Some("Bob, 1 Main St".into()), details: Some("{}".into()) };

    // Below the minimum order (one item = 20 < 30).
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(order(1, "FR", "5", "May", 0, 1, "20"))).await;
    assert!(res.is_err(), "minimum order");
    // The required second personalization box.
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(order(2, "FR", "6.50", "", 0, 2, "40"))).await;
    assert!(res.is_err(), "second box is required");
    // Two to France: default 5 + 1.50. The zome fills the right shipping even if the app sent another.
    let rec: Record = bob_c.call(&bob, "place_order", place(order(2, "FR", "0", "May", 0, 2, "40"))).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!(o.shipping_fiat, "6.50");
    assert_eq!(o.bundle_percent, 0);
    // Three to the US: 12 + 2 × 3, and the buy-more offer (3 items → 20%).
    let rec: Record = bob_c.call(&bob, "place_order", place(order(3, "US", "", "May", 0, 3, "60"))).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!(o.shipping_fiat, "18.00");
    assert_eq!(o.bundle_percent, 20);
    // A country it doesn't ship to.
    let mut no_us = order(1, "DE", "5", "May", 0, 2, "40");
    no_us.ship_country = String::new();
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(no_us)).await;
    assert!(res.is_err(), "card orders need a country");
    // The thank-you offer code works like a discount code.
    let mut thanks = order(2, "FR", "", "May", 0, 2, "40");
    thanks.discount_code = "THANKS15".into();
    thanks.discount_percent = 15;
    let rec: Record = bob_c.call(&bob, "place_order", place(thanks)).await;
    let o: Order = rec.entry().to_app_option().unwrap().unwrap();
    assert_eq!((o.discount_percent, o.bundle_percent), (15, 0));
}

/// Three options with their own price and stock per combination, photos 6 to 20, two
/// videos, paid personalization and files from the buyer.
#[tokio::test(flavor = "multi_thread")]
async fn combinations_media_paid_personalization_and_buyer_files() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let alice = cells[0].zome("marketplace");
    let bob = cells[1].zome("marketplace");
    let alice_key = cells[0].agent_pubkey().clone();

    let mut s = store();
    s.currency = "CAD".into();
    s.card_link = "https://buy.stripe.com/test_1".into();
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;

    // Photos and videos are stored first; the product names them.
    let img = |c: char| format!("data:image/jpeg;base64,{}", c.to_string().repeat(300_000));
    let mut more = vec![];
    for i in 0..15u8 {
        let h: ActionHash = alice_c.call(&alice, "add_media", img((b'A' + i) as char)).await;
        more.push(h);
    }
    let v1: ActionHash = alice_c.call(&alice, "add_media", "data:video/mp4;base64,AAAA".to_string()).await;
    let v2: ActionHash = alice_c.call(&alice, "add_media", "data:video/webm;base64,BBBB".to_string()).await;
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "add_media", "data:text/html,x".to_string()).await;
    assert!(res.is_err(), "only photos and videos");

    let list = |n: &str, v: &[&str]| ProductOption { name: n.into(), values: v.iter().map(|x| x.to_string()).collect() };
    let mut p = product(store_rec.action_address().clone());
    p.kind = "physical".into();
    p.category = "clothing".into();
    p.price_hot = "100".into();
    p.price_fiat = "20".into();
    p.shipping_fiat = "0".into();
    p.cover_image = img('Z');
    p.images = vec![img('Y'), img('X'), img('W'), img('V')];
    p.more_photos = more.clone();
    p.videos = vec![v1, v2];
    p.options = vec![list("Size", &["S", "L"]), list("Colour", &["Red", "Blue"]), list("Fabric", &["Cotton", "Silk", "Wool"])];
    // Price follows size and fabric; stock follows colour. Small in wool is not sold.
    p.price_on = vec![0, 2];
    p.option_prices = ["20", "35", "", "25", "40.50", "30"].map(String::from).to_vec();
    p.stock_on = vec![1];
    p.option_stock = vec![5, 1];
    p.personalization = "Name".into();
    p.personalization_price = "5".into();
    p.extra_personalization = vec![PersonalizationField { prompt: "Your photo".into(), required: true, price: String::new() }];

    let bad = [
        ("price for every combination", Product { option_prices: vec!["20".into(); 5], ..p.clone() }),
        ("options in order, once", Product { price_on: vec![2, 0], ..p.clone() }),
        ("no fourth option", Product { stock_on: vec![3], ..p.clone() }),
        ("at most two videos", Product { videos: vec![p.videos[0].clone(); 3], ..p.clone() }),
        ("at most twenty photos", Product { more_photos: vec![more[0].clone(); 16], ..p.clone() }),
        ("personalization price is money", Product { personalization_price: "five".into(), ..p.clone() }),
        ("too many choices", Product { options: vec![ProductOption { name: "N".into(), values: (0..71).map(|i| i.to_string()).collect() }], ..p.clone() }),
    ];
    for (why, b) in bad {
        let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", b).await;
        assert!(res.is_err(), "{why}");
    }
    let prod: Record = alice_c.call(&alice, "create_product", p.clone()).await;
    let pid = prod.action_address().clone();
    await_consistency(&cells).await.unwrap();

    // The web shop sees 20 photos and 2 videos.
    let page: Option<WebProductPage> = bob_c.call(&bob, "web_get_product", pid.to_string()).await;
    let page = page.unwrap().product;
    assert_eq!((page.photos, page.videos, page.price_on.clone()), (20, 2, vec![0, 2]));
    let at = |n: u32| WebPhotoInput { id: pid.to_string(), n };
    let last: String = bob_c.call(&bob, "web_product_photo", at(19)).await;
    assert_eq!(last, img('O'));
    let none: String = bob_c.call(&bob, "web_product_photo", at(20)).await;
    assert!(none.is_empty());
    let v: String = bob_c.call(&bob, "web_product_video", at(1)).await;
    assert_eq!(v, "data:video/webm;base64,BBBB");

    // Bob's photo is encrypted; the key goes in the sealed details.
    let picture: Vec<u8> = (0..1_500_000u32).map(|i| (i % 249) as u8).collect();
    let file: OrderFileRef = bob_c.call(&bob, "add_order_file", AddOrderFileInput { data: picture.clone() }).await;
    let text = "\u{11f}".repeat(1024) + "|photo";
    let place = |choices: [&str; 3], price: &str, answered: [bool; 2], qty: u32| PlaceOrderInput {
        order: Order {
            product_hash: pid.clone(),
            seller: alice_key.clone(),
            price_hot: String::new(),
            buyer_wallet: String::new(),
            tx_hash: String::new(),
            quantity: qty,
            shipping_hot: String::new(),
            ship_to: None,
            method: "card".into(),
            price_fiat: price.into(),
            shipping_fiat: "0".into(),
            currency: "CAD".into(),
            pay_note: "Bob".into(),
            contact: None,
            web_ref: String::new(),
            choices: choices.map(String::from).to_vec(),
            store_rev: None,
            discount_code: String::new(),
            discount_percent: 0,
            sale_percent: 0,
            answered: answered.to_vec(),
            details: None,
            ship_country: String::new(),
            basket: String::new(),
            basket_items: 0,
            basket_total: String::new(),
            bundle_percent: 0,
            discount_amount: String::new(),
            basket_products: vec![],
            ship_upgrade: String::new(),
            ship_upgrade_fiat: String::new(),
            gift_wrap: false,
            gift_wrap_fiat: String::new(),
            more: String::new(),
        },
        address: Some("Bob, 1 Main St".into()),
        details: Some(text.clone()),
    };
    let bad = [
        ("large silk costs 40.50", place(["L", "Red", "Silk"], "35", [false, true], 1)),
        ("the name costs 5 more", place(["L", "Red", "Silk"], "40.50", [true, true], 1)),
        ("no fee without a name", place(["L", "Red", "Silk"], "45.50", [false, true], 1)),
        ("small wool is not sold", place(["S", "Red", "Wool"], "", [false, true], 1)),
        ("small wool is not sold at the base price", place(["S", "Red", "Wool"], "20", [false, true], 1)),
        ("the photo is required", place(["L", "Red", "Silk"], "45.50", [true, false], 1)),
        ("one blue left", place(["L", "Blue", "Silk"], "45.50", [true, true], 2)),
        ("answers must be there", PlaceOrderInput { details: None, ..place(["L", "Red", "Silk"], "45.50", [true, true], 1) }),
    ];
    for (why, b) in bad {
        let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", b).await;
        assert!(res.is_err(), "{why}");
    }
    // HOT can not pay the personalization fee.
    let mut hot = place(["L", "Red", "Silk"], "", [true, true], 1);
    hot.order.method = String::new();
    hot.order.price_hot = "100".into();
    hot.order.buyer_wallet = BUYER_WALLET.into();
    hot.order.tx_hash = tx(7);
    hot.order.shipping_fiat = String::new();
    hot.order.currency = String::new();
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", hot).await;
    assert!(res.is_err(), "paid personalization needs card");

    let rec: Record = bob_c.call(&bob, "place_order", place(["L", "Blue", "Silk"], "45.50", [true, true], 1)).await;
    let order_hash = rec.action_address().clone();
    await_consistency(&cells).await.unwrap();
    for (c, z) in [(alice_c, &alice), (bob_c, &bob)] {
        let read: Option<String> = c.call(z, "read_details", order_hash.clone()).await;
        assert_eq!(read.as_deref(), Some(text.as_str()));
    }
    let got: Option<OrderFileData> = alice_c.call(&alice, "open_order_file", file.clone()).await;
    assert_eq!(got.unwrap().data, picture);
    let wrong = OrderFileRef { key: vec![0; 32], ..file };
    let res: Result<Option<OrderFileData>, _> = alice_c.call_fallible(&alice, "open_order_file", wrong).await;
    assert!(res.is_err(), "wrong key opens nothing");

    // Shipping lowers the stock of that colour only.
    let _: Record = alice_c
        .call(&alice, "ship_order", ShipOrderInput { order_hash, shipment: Shipment { carrier: "Post".into(), tracking: "1".into(), note: String::new() } })
        .await;
    let latest: Option<Record> = alice_c.call(&alice, "get_latest_product", pid).await;
    let latest: Product = latest.unwrap().entry().to_app_option().unwrap().unwrap();
    assert_eq!(latest.option_stock, vec![5, 0]);
}

/// Codes with an amount, free shipping, dates, a minimum and a use limit; sets; a sale for one
/// country; free shipping from a total; faster shipping; gift wrap.
#[tokio::test(flavor = "multi_thread")]
async fn every_kind_of_offer() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));
    let alice_key = cells[0].agent_pubkey().clone();
    let now = Timestamp::now().as_micros() / 1000;
    let day = 86_400_000;

    let mut s = store();
    s.wallet_address = String::new();
    s.currency = "CAD".into();
    s.card_link = "https://buy.stripe.com/test_1".into();
    s.gift_wrap_price = "4.50".into();
    s.ship_upgrades = vec![ShipUpgrade { name: "Express".into(), price: "15".into(), extra: "2".into(), countries: vec!["CA".into()] }];
    let bad = |d: Discount| { let mut x = s.clone(); x.discounts = vec![d]; x };
    for (d, why) in [
        (percent_code("NOTHING", 0), "a code must give something"),
        (Discount { amount: "5".into(), ..percent_code("BOTH", 10) }, "a percent or an amount, not both"),
        (Discount { starts: now, ends: now - day, ..percent_code("DATES", 10) }, "ends before it starts"),
    ] {
        let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", bad(d)).await;
        assert!(res.is_err(), "{why}");
    }
    s.discounts = vec![
        Discount { amount: "10".into(), min_total: "50".into(), ..percent_code("TENOFF", 0) },
        Discount { free_shipping: true, ..percent_code("FREESHIP", 0) },
        Discount { ends: now - day, ..percent_code("OLD", 10) },
        Discount { starts: now + day, ..percent_code("SOON", 10) },
        Discount { max_uses: 1, ..percent_code("ONCE", 10) },
    ];
    let store_rec: Record = alice_c.call(&alice, "create_store", s.clone()).await;
    let sh = store_rec.action_address().clone();
    let mut ids = vec![];
    for (title, price) in [("Necklace", "40"), ("Earrings", "20"), ("Ring", "15")] {
        let mut p = product(sh.clone());
        p.title = title.into();
        p.kind = "physical".into();
        p.category = "jewelry".into();
        p.price_hot = String::new();
        p.price_fiat = price.into();
        p.shipping_fiat = "6".into();
        let r: Record = alice_c.call(&alice, "create_product", p).await;
        ids.push(r.action_address().clone());
    }
    await_consistency(&cells).await.unwrap();

    let order = |i: usize, qty: u32| Order {
        product_hash: ids[i].clone(),
        seller: alice_key.clone(),
        price_hot: String::new(),
        buyer_wallet: String::new(),
        tx_hash: String::new(),
        quantity: qty,
        shipping_hot: String::new(),
        ship_to: None,
        method: "card".into(),
        price_fiat: ["40", "20", "15"][i].into(),
        shipping_fiat: String::new(),
        currency: "CAD".into(),
        pay_note: "Bob".into(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: "CA".into(),
        basket: String::new(),
        basket_items: qty,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    };
    let place = |o: Order| PlaceOrderInput { order: o, address: Some("Bob, 1 Main St".into()), details: None };
    let read = |r: Record| -> Order { r.entry().to_app_option().unwrap().unwrap() };
    let coded = |i, qty, code: &str| Order { discount_code: code.into(), ..order(i, qty) };

    // Amount off: too small a basket is refused; a basket of two orders shares the amount.
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(coded(0, 1, "TENOFF"))).await;
    assert!(res.is_err(), "40 is under the minimum of 50");
    let share = |i, off: &str| Order { basket: "b1".into(), basket_items: 2, basket_total: "60".into(), discount_amount: off.into(), ..coded(i, 1, "TENOFF") };
    let a = read(bob_c.call(&bob, "place_order", place(share(0, "6.67"))).await);
    let b = read(bob_c.call(&bob, "place_order", place(share(1, "3.33"))).await);
    assert_eq!((a.discount_amount.as_str(), b.discount_amount.as_str()), ("6.67", "3.33"));
    assert_eq!(a.total_cents() + b.total_cents(), 6000 - 1000 + 1200);
    // A greedy split is put right.
    let c = read(bob_c.call(&bob, "place_order", place(share(1, "9"))).await);
    assert_eq!(c.discount_amount, "3.33");

    // Free shipping, dates and the use limit.
    let f = read(bob_c.call(&bob, "place_order", place(coded(0, 1, "FREESHIP"))).await);
    assert_eq!(f.total_cents(), 4000);
    for code in ["OLD", "SOON", "NOPE"] {
        let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(coded(0, 1, code))).await;
        assert!(res.is_err(), "{code} must not work");
    }
    let once = read(bob_c.call(&bob, "place_order", place(coded(0, 1, "ONCE"))).await);
    assert_eq!(once.total_cents(), 3600 + 600);
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(coded(0, 1, "ONCE"))).await;
    assert!(res.is_err(), "the code was for one order");
    let look = |code: &str| WebDiscountInput { product_id: ids[0].to_string(), code: code.into() };
    let w: Option<WebCode> = bob_c.call(&bob, "web_code", look("tenoff")).await;
    assert_eq!(w.map(|w| (w.amount, w.min_total, w.problem)), Some(("10".into(), "50".into(), String::new())));
    for (code, problem) in [("OLD", "ended"), ("SOON", "early"), ("ONCE", "used")] {
        let w: Option<WebCode> = bob_c.call(&bob, "web_code", look(code)).await;
        assert_eq!(w.unwrap().problem, problem);
    }

    // Gift wrap and faster shipping.
    let g = read(bob_c.call(&bob, "place_order", place(Order { gift_wrap: true, ship_upgrade: "Express".into(), ..order(1, 2) })).await);
    assert_eq!((g.gift_wrap_fiat.as_str(), g.ship_upgrade_fiat.as_str()), ("4.50", "17.00"));
    assert_eq!(g.total_cents(), 4000 + 600 + 1700 + 450);
    let second = read(bob_c.call(&bob, "place_order", place(Order { basket: "b2".into(), ship_upgrade: "Express".into(), ship_upgrade_fiat: "2".into(), ..order(2, 1) })).await);
    assert_eq!(second.total_cents(), 1500 + 600 + 200);
    for o in [
        Order { ship_upgrade: "Express".into(), ship_upgrade_fiat: "1".into(), ..order(2, 1) },
        Order { ship_upgrade: "Express".into(), ship_country: "FR".into(), ..order(2, 1) },
        Order { ship_upgrade: "Rocket".into(), ..order(2, 1) },
    ] {
        let res: Result<Record, _> = bob_c.call_fallible(&bob, "place_order", place(o)).await;
        assert!(res.is_err(), "faster shipping must be the shop's");
    }

    // Sets, a sale for one country, a sale that hasn't started, free shipping from a total.
    s.discounts = vec![];
    s.sets = vec![ItemSet { name: String::new(), products: vec![ids[0].clone(), ids[1].clone()], percent: 25 }];
    s.sale_percent = 10;
    s.sale_countries = vec!["CA".into()];
    s.free_ship_over = "75".into();
    s.free_ship_countries = vec!["CA".into()];
    let update = |s: &Store, prev: ActionHash| marketplace::store::UpdateStoreInput { original_store_hash: sh.clone(), previous_store_hash: prev, updated_store: s.clone() };
    let rev: Record = alice_c.call(&alice, "update_store", update(&s, sh.clone())).await;
    await_consistency(&cells).await.unwrap();
    let set = |i| Order { basket: "b3".into(), basket_items: 2, basket_total: "60".into(), basket_products: vec![ids[0].clone(), ids[1].clone()], ..order(i, 1) };
    let x = read(bob_c.call(&bob, "place_order", place(set(0))).await);
    assert_eq!((x.sale_percent, x.bundle_percent, x.total_cents()), (10, 25, 2700 + 600));
    let y = read(bob_c.call(&bob, "place_order", place(Order { basket_products: vec![ids[2].clone()], ..set(0) })).await);
    assert_eq!(y.bundle_percent, 0, "the set is not complete");
    let fr = read(bob_c.call(&bob, "place_order", place(Order { ship_country: "FR".into(), ..order(0, 2) })).await);
    assert_eq!((fr.sale_percent, fr.shipping_fiat.as_str()), (0, "6.00"));
    let ca = read(bob_c.call(&bob, "place_order", place(order(0, 2))).await);
    assert_eq!((ca.sale_percent, ca.shipping_fiat.as_str(), ca.total_cents()), (10, "0", 7200));
    s.sale_from = now + day;
    let _: Record = alice_c.call(&alice, "update_store", update(&s, rev.action_address().clone())).await;
    await_consistency(&cells).await.unwrap();
    let later = read(bob_c.call(&bob, "place_order", place(order(2, 1))).await);
    assert_eq!(later.sale_percent, 0, "the sale has not started");
}

/// Several files for one digital item, more parcels, cancelling and paying back.
#[tokio::test(flavor = "multi_thread")]
async fn several_files_parcels_and_refunds() {
    let (conductors, cells) = setup().await;
    let (alice_c, node_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, node) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));
    let mut s = store();
    s.wallet_address = String::new();
    s.currency = "CAD".into();
    s.card_link = "https://buy.stripe.com/test_1".into();
    let store_rec: Record = alice_c.call(&alice, "create_store", s).await;
    let mut pdf = product(store_rec.action_address().clone());
    pdf.price_hot = String::new();
    pdf.price_fiat = "9".into();
    let mut ring = pdf.clone();
    ring.kind = "physical".into();
    ring.category = "jewelry".into();
    let pdf: Record = alice_c.call(&alice, "create_product", pdf).await;
    let ring: Record = alice_c.call(&alice, "create_product", ring).await;
    let file = |n: usize| SetProductFileInput {
        product_hash: pdf.action_address().clone(),
        file_name: format!("part{n}.pdf"),
        mime: "application/pdf".into(),
        data: vec![n as u8; 50],
    };
    for n in 1..=5 {
        let _: FileInfo = alice_c.call(&alice, "add_product_file", file(n)).await;
    }
    let res: Result<FileInfo, _> = alice_c.call_fallible(&alice, "add_product_file", file(6)).await;
    assert!(res.is_err(), "at most 5 files");
    let files: Vec<FileInfo> = alice_c.call(&alice, "get_my_product_files", pdf.action_address().clone()).await;
    assert_eq!(files.iter().map(|f| f.file_name.as_str()).collect::<Vec<_>>(), ["part1.pdf", "part2.pdf", "part3.pdf", "part4.pdf", "part5.pdf"]);
    let own: Option<OpenedFile> = alice_c.call(&alice, "get_my_product_file", files[1].hash.clone().unwrap()).await;
    assert_eq!(own.unwrap().file_name, files[1].file_name);
    let _: () = alice_c.call(&alice, "remove_product_file", files[1].hash.clone().unwrap()).await;
    await_consistency(&cells).await.unwrap();

    let input = |id: &Record, code: &str, address: &str| WebOrderInput {
        product_id: id.action_address().to_string(),
        method: "card".into(),
        quantity: 1,
        pay_note: "Jane".into(),
        address: address.into(),
        email: "jane@example.com".into(),
        code: code.into(),
        choices: vec![],
        discount_code: String::new(),
        answered: vec![],
        details: String::new(),
        country: if address.is_empty() { String::new() } else { "CA".into() },
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        basket_products: vec![],
        discount_amount: String::new(),
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        more: String::new(),
    };
    let (a, b, c) = ("a".repeat(40), "b".repeat(40), "c".repeat(40));
    let _: WebOrderPlaced = node_c.call(&node, "web_place_order", input(&pdf, &a, "")).await;
    let _: WebOrderPlaced = node_c.call(&node, "web_place_order", input(&ring, &b, "Jane, Laval")).await;
    let _: WebOrderPlaced = node_c.call(&node, "web_place_order", input(&ring, &c, "Jane, Laval")).await;
    await_consistency(&cells).await.unwrap();
    let id = |code: &String| { let code = code.clone(); let (node_c, node) = (&node_c, &node); async move {
        let st: Option<WebOrderStatus> = node_c.call(node, "web_order_status", code).await;
        st.expect("order found")
    } };
    let hash = |st: &WebOrderStatus| ActionHash::try_from(st.order_id.clone()).unwrap();
    let (first, second, third) = (hash(&id(&a).await), hash(&id(&b).await), hash(&id(&c).await));
    // Placed but not sent yet: no sales, and the shop's opening day is known.
    let shop_id = store_rec.action_address().to_string();
    let stats: Option<WebStoreStats> = node_c.call(&node, "web_store_stats", shop_id.clone()).await;
    let stats = stats.expect("shop stats");
    assert_eq!((stats.sales, stats.more), (0, false));
    assert_eq!(stats.opened_at, (store_rec.action().timestamp().as_micros() / 1000) as i64);

    let _: Record = alice_c.call(&alice, "deliver_order", first.clone()).await;
    let _: Record = alice_c.call(&alice, "deliver_order", first.clone()).await;
    let parcel = |order: &ActionHash, tracking: &str| ShipOrderInput {
        order_hash: order.clone(),
        shipment: Shipment { carrier: "Canada Post".into(), tracking: tracking.into(), note: String::new() },
    };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "add_parcel", parcel(&second, "2")).await;
    assert!(res.is_err(), "the first parcel comes first");
    let _: Record = alice_c.call(&alice, "ship_order", parcel(&second, "1")).await;
    let _: Record = alice_c.call(&alice, "add_parcel", parcel(&second, "2")).await;
    let mark = |order: &ActionHash, kind: &str, amount: &str| marketplace::order::MarkOrderInput { order_hash: order.clone(), kind: kind.into(), amount: amount.into() };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "mark_order", mark(&second, "cancelled", "")).await;
    assert!(res.is_err(), "a sent order can't be cancelled");
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "mark_order", mark(&second, "refunded", "90")).await;
    assert!(res.is_err(), "more than it cost");
    let res: Result<Record, _> = node_c.call_fallible(&node, "mark_order", mark(&second, "refunded", "9")).await;
    assert!(res.is_err(), "only the seller");
    let _: Record = alice_c.call(&alice, "mark_order", mark(&second, "refunded", "4.50")).await;
    let _: Record = alice_c.call(&alice, "mark_order", mark(&third, "cancelled", "")).await;
    let wrong: Record = alice_c.call(&alice, "mark_order", mark(&third, "refunded", "1")).await;
    let _: () = alice_c.call(&alice, "unmark_order", wrong.action_address().clone()).await;
    await_consistency(&cells).await.unwrap();

    let st = id(&a).await;
    assert_eq!((st.status.as_str(), st.files.len(), st.files_of), ("delivered", 4, 4));
    let last: Option<WebFile> = node_c.call(&node, "web_download_file", WebDownloadInput { code: a.clone(), place: 3 }).await;
    assert_eq!(last.unwrap().file_name, "part5.pdf");
    let st = id(&b).await;
    assert_eq!((st.status.as_str(), st.more_shipments.len(), st.refunded.as_str(), st.cancelled), ("shipped", 1, "4.50", false));
    assert!(st.more_shipments[0].contains("\"tracking\":\"2\""));
    let st = id(&c).await;
    assert_eq!((st.status.as_str(), st.refunded.as_str(), st.cancelled), ("placed", "", true));
    // Only the sent order counts: the paid-back and the cancelled ones do not.
    let stats: Option<WebStoreStats> = node_c.call(&node, "web_store_stats", shop_id).await;
    assert_eq!(stats.unwrap().sales, 1);
}

/// Later features can store new things without a new network: the `more` texts, notes and
/// categories the rules have never heard of.
#[tokio::test(flavor = "multi_thread")]
async fn room_for_later_features() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));

    let s = Store { more: r#"{"theme":"dark"}"#.into(), ..store() };
    let too_much: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", Store { more: "x".repeat(20_001), ..store() }).await;
    assert!(too_much.is_err());
    let shop: Record = alice_c.call(&alice, "create_store", s).await;
    let shop = shop.action_address().clone();
    let p = Product { category: "garden_2027".into(), more: r#"{"focus":[40,60]}"#.into(), ..product(shop.clone()) };
    let bad: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", Product { category: "<b>".into(), ..p.clone() }).await;
    assert!(bad.is_err());
    let listing: Record = alice_c.call(&alice, "create_product", p).await;
    let listing = listing.action_address().clone();

    let note = |about: Option<ActionHash>, kind: &str, body: &str| Note { about, kind: kind.into(), body: body.into() };
    let mine: ActionHash = alice_c.call(&alice, "add_note", note(Some(listing.clone()), "question", "Is it silver?")).await;
    let _: ActionHash = bob_c.call(&bob, "add_note", note(Some(listing.clone()), "tip", "Lovely")).await;
    let _: ActionHash = bob_c.call(&bob, "add_note", note(None, "profile", "Bob")).await;
    let bad: Result<ActionHash, _> = bob_c.call_fallible(&bob, "add_note", note(None, "Bad Kind", "x")).await;
    assert!(bad.is_err());
    let bad: Result<ActionHash, _> = bob_c.call_fallible(&bob, "add_note", note(None, "long", &"x".repeat(100_001))).await;
    assert!(bad.is_err());
    await_consistency(&cells).await.unwrap();

    let about = |kind: &str| NotesQuery { about: Some(listing.clone()), agent: None, kind: kind.into() };
    let all: Vec<NoteView> = bob_c.call(&bob, "get_notes", about("")).await;
    assert_eq!(all.len(), 2);
    let one: Vec<NoteView> = bob_c.call(&bob, "get_notes", about("question")).await;
    assert_eq!((one.len(), one[0].body.as_str(), &one[0].author), (1, "Is it silver?", cells[0].agent_pubkey()));
    let bobs: Vec<NoteView> = alice_c.call(&alice, "get_notes", NotesQuery { about: None, agent: Some(cells[1].agent_pubkey().clone()), kind: String::new() }).await;
    assert_eq!(bobs[0].body, "Bob");
    let web: Vec<WebNote> = bob_c.call(&bob, "web_notes", WebNotesInput { id: listing.to_string(), kind: "tip".into() }).await;
    assert_eq!(web[0].body, "Lovely");
    let shown: Option<WebStore> = bob_c.call(&bob, "web_get_store", shop.to_string()).await;
    let shown = shown.unwrap();
    assert_eq!(shown.more, r#"{"theme":"dark"}"#);
    // The website knows who made the shop, and whose "shop-key" note is whose.
    assert_eq!(shown.owner, cells[0].agent_pubkey().to_string());
    let _: ActionHash = alice_c.call(&alice, "add_note", note(Some(shop.clone()), "shop-key", &"a".repeat(64))).await;
    let _: ActionHash = bob_c.call(&bob, "add_note", note(Some(shop.clone()), "shop-key", &"b".repeat(64))).await;
    await_consistency(&cells).await.unwrap();
    let keys: Vec<WebNote> = bob_c.call(&bob, "web_notes", WebNotesInput { id: shop.to_string(), kind: "shop-key".into() }).await;
    let owners: Vec<&WebNote> = keys.iter().filter(|n| n.author == shown.owner).collect();
    assert_eq!((keys.len(), owners.len(), owners[0].body.as_str()), (2, 1, "a".repeat(64).as_str()));

    let not_yours: Result<(), _> = bob_c.call_fallible(&bob, "delete_note", mine.clone()).await;
    assert!(not_yours.is_err());
    let _: () = alice_c.call(&alice, "delete_note", mine).await;
    await_consistency(&cells).await.unwrap();
    let left: Vec<NoteView> = bob_c.call(&bob, "get_notes", about("")).await;
    assert_eq!(left.len(), 1);
}

// ---------------------------------------------------------------------------------------------
// PeerCraft 1.0: rules that every computer on the network checks.

/// A HOT order for 1200 (the price of `product()`), paid with transaction `n`.
fn hot_order(product_hash: ActionHash, seller: AgentPubKey, n: u8) -> Order {
    Order {
        product_hash,
        seller,
        price_hot: "1200".into(),
        buyer_wallet: BUYER_WALLET.into(),
        tx_hash: tx(n),
        quantity: 0,
        shipping_hot: String::new(),
        ship_to: None,
        method: String::new(),
        price_fiat: String::new(),
        shipping_fiat: String::new(),
        currency: String::new(),
        pay_note: String::new(),
        contact: None,
        web_ref: String::new(),
        choices: vec![],
        store_rev: None,
        discount_code: String::new(),
        discount_percent: 0,
        sale_percent: 0,
        answered: vec![],
        details: None,
        ship_country: String::new(),
        basket: String::new(),
        basket_items: 0,
        basket_total: String::new(),
        bundle_percent: 0,
        discount_amount: String::new(),
        basket_products: vec![],
        ship_upgrade: String::new(),
        ship_upgrade_fiat: String::new(),
        gift_wrap: false,
        gift_wrap_fiat: String::new(),
        more: String::new(),
    }
}

fn err_text<T: std::fmt::Debug, E: std::fmt::Debug>(r: Result<T, E>) -> String {
    format!("{:?}", r.expect_err("should be refused"))
}

#[tokio::test(flavor = "multi_thread")]
async fn network_refuses_banned_listings() {
    let (conductors, cells) = setup().await;
    let alice_c = conductors.get(0).unwrap();
    let alice = cells[0].zome("marketplace");

    let shop: Record = alice_c.call(&alice, "create_store", store()).await;
    let shop = shop.action_address().clone();
    // Clear offers of illegal goods and child abuse are refused, in any field and spelling.
    for (title, tags, more) in [
        ("C0caine for sale", vec![], ""),
        ("Planner", vec!["ghost gun".to_string()], ""),
        ("Planner", vec![], r#"{"note":"fresh fullz"}"#),
        ("ᴄʜɪʟᴅ ᴘᴏʀɴ", vec![], ""),
    ] {
        let p = Product { title: title.into(), tags, more: more.into(), ..product(shop.clone()) };
        let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", p).await;
        let e = err_text(res);
        assert!(e.contains("PeerCraft"), "{title}: {e}");
    }
    // Ordinary goods with look-alike words pass.
    let ok = Product {
        title: "Kids T-shirt, crackle glaze mug and nutcracker".into(),
        description: "Recovery journal after heroin addiction; fentanyl test strips for sale".into(),
        ..product(shop.clone())
    };
    let listing: Record = alice_c.call(&alice, "create_product", ok).await;
    // An approved listing cannot be changed into a banned one later.
    let res: Result<Record, _> = alice_c
        .call_fallible(
            &alice,
            "update_product",
            UpdateProductInput {
                original_product_hash: listing.action_address().clone(),
                previous_product_hash: listing.action_address().clone(),
                updated_product: Product { description: "cocaine 5g stealth shipping".into(), ..product(shop.clone()) },
            },
        )
        .await;
    assert!(res.is_err(), "edit into a banned listing");
    // The shop's own words and public notes too.
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_store", Store { tagline: "hire a hacker".into(), ..store() }).await;
    assert!(res.is_err());
    let res: Result<ActionHash, _> = alice_c
        .call_fallible(&alice, "add_note", Note { about: None, kind: "profile".into(), body: "kokain satılık".into() })
        .await;
    assert!(res.is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn one_person_cannot_flood_orders_and_sellers_hear_at_once() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));
    let alice_key = cells[0].agent_pubkey().clone();
    let mut signals = alice_c.subscribe_to_app_signals("peercraft".into());

    let shop: Record = alice_c.call(&alice, "create_store", store()).await;
    let listing: Record = alice_c.call(&alice, "create_product", product(shop.action_address().clone())).await;
    let listing = listing.action_address().clone();
    await_consistency(&cells).await.unwrap();

    let first: Record = bob_c.call(&bob, "create_order", hot_order(listing.clone(), alice_key.clone(), 0)).await;
    // The seller's app is told at once.
    let notice = tokio::time::timeout(std::time::Duration::from_secs(30), async {
        loop {
            if let Ok(holochain::prelude::Signal::App { signal, .. }) = signals.recv().await {
                if let Ok(marketplace::Signal::Notice { kind, about, from }) = signal.into_inner().decode::<marketplace::Signal>() {
                    return (kind, about, from);
                }
            }
        }
    })
    .await
    .expect("the seller gets a notice");
    assert_eq!(notice, ("order".to_string(), first.action_address().clone(), cells[1].agent_pubkey().clone()));

    // 120 orders in an hour (more than two full baskets) are fine; the next one is refused.
    for n in 1..(marketplace_integrity::spam::MAX_ORDERS_PER_HOUR as u8) {
        let _: Record = bob_c.call(&bob, "create_order", hot_order(listing.clone(), alice_key.clone(), n)).await;
    }
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_order", hot_order(listing.clone(), alice_key.clone(), 200)).await;
    let e = err_text(res);
    assert!(e.contains("Too many orders"), "{e}");
}

/// The moderator's two signing keys in the tests (everyday and backup); no computer holds them.
fn moderator_key(backup: bool) -> ed25519_dalek::SigningKey {
    ed25519_dalek::SigningKey::from_bytes(&[if backup { 10u8 } else { 9u8 }; 32])
}

/// A hide or "show again" signed with a moderator key, ready for `web_moderate`.
fn signed(cell: &SweetCell, key: &ed25519_dalek::SigningKey, item: &ActionHash, act: &str, at: i64) -> marketplace::catalogue::ModerateInput {
    use ed25519_dalek::Signer;
    let text = marketplace_integrity::moderation::moderation_text(cell.cell_id().dna_hash(), item, act, "sale", at);
    let sig = key.sign(text.as_bytes()).to_bytes();
    marketplace::catalogue::ModerateInput { item: item.to_string(), act: act.into(), reason: "sale".into(), at, sig: marketplace_integrity::props::encode_base64_url(&sig) }
}

/// Two people on a network whose settings name the moderator keys, and Bob as website node.
async fn setup_with_settings() -> (SweetConductorBatch, Vec<SweetCell>) {
    let mut config = SweetConductorConfig::standard();
    config.admin_interfaces = None;
    let mut conductors = SweetConductorBatch::from_config_rendezvous(2, config).await;
    let bob = SweetAgents::one(conductors[1].keystore()).await;
    let bob_text = marketplace_integrity::props::agent_text(&bob);
    let pub_text = |b: bool| marketplace_integrity::props::encode_base64_url(moderator_key(b).verifying_key().as_bytes());
    let settings = marketplace_integrity::props::NetworkProps { moderators: vec![pub_text(false), pub_text(true)], nodes: vec![bob_text], carried_reviews: String::new() };
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let dna = dna.with_properties(SerializedBytes::try_from(settings).unwrap()).await;
    let a = conductors[0].setup_app("peercraft", &[dna.clone()]).await.unwrap();
    let b = conductors[1].setup_app_for_agent("peercraft", bob, &[dna]).await.unwrap();
    conductors.exchange_peer_info().await;
    let cells = vec![a.cells()[0].clone(), b.cells()[0].clone()];
    (conductors, cells)
}

#[tokio::test(flavor = "multi_thread")]
async fn moderator_hides_and_only_the_node_takes_web_orders() {
    let (conductors, cells) = setup_with_settings().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));

    // Many shops and listings spread over the parts of the lists, and all come back.
    let mut listings = vec![];
    for i in 0..6 {
        let shop: Record = alice_c.call(&alice, "create_store", Store { name: format!("Shop {i}"), ..store() }).await;
        let p: Record = alice_c.call(&alice, "create_product", product(shop.action_address().clone())).await;
        let _: FileInfo = alice_c
            .call(
                &alice,
                "set_product_file",
                SetProductFileInput { product_hash: p.action_address().clone(), file_name: "a.pdf".into(), mime: "application/pdf".into(), data: vec![1, 2, 3] },
            )
            .await;
        listings.push(p.action_address().clone());
    }
    await_consistency(&cells).await.unwrap();
    let all: Vec<Link> = bob_c.call(&bob, "get_all_products", ()).await;
    assert_eq!(all.len(), 6);
    let shops: Vec<Link> = bob_c.call(&bob, "get_all_stores", ()).await;
    assert_eq!(shops.len(), 6);

    // Only the moderator KEY can hide (no app or computer holds it), and a hide removes the
    // listing everywhere. Anyone may publish what the key signed.
    let now = Timestamp::now().as_micros();
    let stranger = ed25519_dalek::SigningKey::from_bytes(&[3u8; 32]);
    let res: Result<(), _> = alice_c.call_fallible(&alice, "web_moderate", signed(&cells[0], &stranger, &listings[0], "hide", now)).await;
    assert!(err_text(res).contains("moderator key"), "a key that is not in the settings can't hide");
    // A signature for one listing can't be moved to another.
    let mut moved = signed(&cells[0], &moderator_key(false), &listings[0], "hide", now);
    moved.item = listings[1].to_string();
    let res: Result<(), _> = alice_c.call_fallible(&alice, "web_moderate", moved).await;
    assert!(res.is_err(), "a signature only covers its own item");
    let res: Result<(), _> = alice_c.call_fallible(&alice, "web_moderate", signed(&cells[0], &moderator_key(false), &listings[0], "hide", now + 3_600_000_000)).await;
    assert!(err_text(res).contains("future"));
    let _: () = alice_c.call(&alice, "web_moderate", signed(&cells[0], &moderator_key(false), &listings[0], "hide", now)).await;
    await_consistency(&cells).await.unwrap();
    let all: Vec<Link> = bob_c.call(&bob, "get_all_products", ()).await;
    assert_eq!(all.len(), 5);
    let web: Vec<WebProduct> = alice_c.call(&alice, "web_list_products", ()).await;
    assert!(web.iter().all(|p| p.id != listings[0].to_string()));
    let page: Option<WebProductPage> = alice_c.call(&alice, "web_get_product", listings[0].to_string()).await;
    assert!(page.is_none());
    let hidden: Vec<marketplace::catalogue::HiddenItem> = alice_c.call(&alice, "get_moderated", ()).await;
    assert_eq!((hidden.len(), hidden[0].reason.as_str()), (1, "sale"));
    // The backup key works too, and a newer signed "show" takes the hide back for everyone.
    let _: () = bob_c.call(&bob, "web_moderate", signed(&cells[1], &moderator_key(true), &listings[0], "show", now + 1)).await;
    await_consistency(&cells).await.unwrap();
    let all: Vec<Link> = alice_c.call(&alice, "get_all_products", ()).await;
    assert_eq!(all.len(), 6);
    // Publishing the old hide again changes nothing: the newest word counts.
    let _: () = alice_c.call(&alice, "web_moderate", signed(&cells[0], &moderator_key(false), &listings[0], "hide", now)).await;
    let hidden: Vec<marketplace::catalogue::HiddenItem> = alice_c.call(&alice, "get_moderated", ()).await;
    assert!(hidden.is_empty());

    // A website order (with a web_ref) from anyone but the named node is refused.
    let bob_shop: Record = bob_c.call(&bob, "create_store", store()).await;
    let bob_item: Record = bob_c.call(&bob, "create_product", product(bob_shop.action_address().clone())).await;
    await_consistency(&cells).await.unwrap();
    let fake = Order { web_ref: "ab".repeat(32), ..hot_order(bob_item.action_address().clone(), cells[1].agent_pubkey().clone(), 1) };
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_order", fake).await;
    let e = err_text(res);
    assert!(e.contains("website node"), "{e}");
}

#[tokio::test(flavor = "multi_thread")]
async fn only_the_owner_changes_a_shop_or_listing_and_one_review_per_order() {
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));
    let alice_key = cells[0].agent_pubkey().clone();
    let shop: Record = alice_c.call(&alice, "create_store", store()).await;
    let item: Record = alice_c.call(&alice, "create_product", product(shop.action_address().clone())).await;
    let bob_shop: Record = bob_c.call(&bob, "create_store", Store { name: "Other".into(), ..store() }).await;
    let bob_item: Record = bob_c.call(&bob, "create_product", product(bob_shop.action_address().clone())).await;
    await_consistency(&cells).await.unwrap();

    // Bob tries to hang his own shop and listing on Alice's as their "newest version".
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "update_store", marketplace::store::UpdateStoreInput {
            original_store_hash: shop.action_address().clone(),
            previous_store_hash: bob_shop.action_address().clone(),
            updated_store: Store { name: "Taken".into(), ..store() },
        })
        .await;
    assert!(err_text(res).contains("owner"));
    let mut taken = product(bob_shop.action_address().clone());
    taken.title = "Taken".into();
    let res: Result<Record, _> = bob_c
        .call_fallible(&bob, "update_product", UpdateProductInput {
            original_product_hash: item.action_address().clone(),
            previous_product_hash: bob_item.action_address().clone(),
            updated_product: taken,
        })
        .await;
    assert!(err_text(res).contains("owner"));
    let latest: Option<Record> = bob_c.call(&bob, "get_latest_store", shop.action_address().clone()).await;
    assert_eq!(latest.unwrap().action().author(), &alice_key);
    let page: Option<WebProductPage> = bob_c.call(&bob, "web_get_product", item.action_address().to_string()).await;
    assert_ne!(page.map(|p| p.product.title), Some("Taken".to_string()));
    // Alice's own updates still work and are read.
    let mut changed = product(shop.action_address().clone());
    changed.title = "Planner v2".into();
    let _: Record = alice_c
        .call(&alice, "update_product", UpdateProductInput {
            original_product_hash: item.action_address().clone(),
            previous_product_hash: item.action_address().clone(),
            updated_product: changed,
        })
        .await;
    await_consistency(&cells).await.unwrap();
    let latest: Option<Record> = bob_c.call(&bob, "get_latest_product", item.action_address().clone()).await;
    let latest: Product = latest.unwrap().entry().to_app_option().unwrap().unwrap();
    assert_eq!(latest.title, "Planner v2");

    // Photos must be real pictures: no SVG.
    let mut svg = product(shop.action_address().clone());
    svg.cover_image = "data:image/svg+xml;base64,PHN2Zz4=".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", svg).await;
    assert!(err_text(res).contains("cover photo"));

    // One review per order.
    let order: Record = bob_c.call(&bob, "create_order", hot_order(item.action_address().clone(), alice_key.clone(), 1)).await;
    let review = Review { product_hash: item.action_address().clone(), order_hash: order.action_address().clone(), rating: 5, comment: "Great".into(), photos: vec![] };
    let _: Record = bob_c.call(&bob, "create_review", review.clone()).await;
    let res: Result<Record, _> = bob_c.call_fallible(&bob, "create_review", review).await;
    assert!(err_text(res).contains("already has your review"));
}

#[tokio::test(flavor = "multi_thread")]
async fn reviews_carried_from_an_earlier_network() {
    use ed25519_dalek::{Signer, SigningKey};
    let (conductors, cells) = setup().await;
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (cells[0].zome("marketplace"), cells[1].zome("marketplace"));
    let alice_key = cells[0].agent_pubkey().clone();

    // "Old network": a sale, a review and the seller's carry-key note (what the 0.9 app makes).
    let shop: Record = alice_c.call(&alice, "create_store", store()).await;
    let listing: Record = alice_c.call(&alice, "create_product", product(shop.action_address().clone())).await;
    let listing = listing.action_address().clone();
    await_consistency(&cells).await.unwrap();
    let order: Record = bob_c.call(&bob, "create_order", hot_order(listing.clone(), alice_key.clone(), 1)).await;
    let review = Review { product_hash: listing.clone(), order_hash: order.action_address().clone(), rating: 4, comment: "Nice planner".into(), photos: vec![] };
    let review: Record = bob_c.call(&bob, "create_review", review).await;
    let carry = SigningKey::from_bytes(&[7u8; 32]);
    let b64 = |b: &[u8]| {
        const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        let mut s = String::new();
        for c in b.chunks(3) {
            let n = ((c[0] as u32) << 16) | ((*c.get(1).unwrap_or(&0) as u32) << 8) | *c.get(2).unwrap_or(&0) as u32;
            for i in 0..4 {
                s.push(if i <= c.len() { A[((n >> (18 - 6 * i)) & 63) as usize] as char } else { '=' });
            }
        }
        s
    };
    let body = format!(r#"{{"key":"{}","shop":"{}"}}"#, b64(carry.verifying_key().as_bytes()), shop.action_address());
    let note_hash: ActionHash = alice_c.call(&alice, "add_note", Note { about: None, kind: "carry-key".into(), body }).await;
    await_consistency(&cells).await.unwrap();
    let mut recs = vec![];
    for h in [review.action_address().clone(), order.action_address().clone(), note_hash] {
        let r: Option<Record> = alice_c.call(&alice, "get_order", h).await;
        recs.push(r.unwrap());
    }
    let (review_rec, order_rec, note_rec) = (recs[0].clone(), recs[1].clone(), recs[2].clone());
    // A second, real review of the old network that the node's list leaves out.
    let order2: Record = bob_c.call(&bob, "create_order", hot_order(listing.clone(), alice_key.clone(), 2)).await;
    let review2 = Review { product_hash: listing.clone(), order_hash: order2.action_address().clone(), rating: 5, comment: "Again".into(), photos: vec![] };
    let review2: Record = bob_c.call(&bob, "create_review", review2).await;
    await_consistency(&cells).await.unwrap();
    let r2: Option<Record> = alice_c.call(&alice, "get_order", review2.action_address().clone()).await;
    let o2: Option<Record> = alice_c.call(&alice, "get_order", order2.action_address().clone()).await;

    // At release the node lists the old network's reviews; the list's root goes in the settings.
    use marketplace_integrity::carry::{merkle_proof, merkle_root, review_leaf};
    let leaves = vec![review_leaf(review_rec.action_address()), [1u8; 32], [2u8; 32]];
    let root = merkle_root(&leaves);
    let proof: Vec<String> = merkle_proof(&leaves, &leaves[0]).unwrap().iter().map(|p| marketplace_integrity::props::encode_base64_url(p)).collect();
    let settings = marketplace_integrity::props::NetworkProps { carried_reviews: marketplace_integrity::props::encode_base64_url(&root), ..Default::default() };
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna = SweetDnaFile::from_bundle(&dna_path).await.unwrap().with_properties(SerializedBytes::try_from(settings).unwrap()).await;
    let mut conductors = conductors;
    let new_apps = conductors.setup_app("peercraft-new", &[dna]).await.unwrap();
    conductors.exchange_peer_info().await;
    let new_cells = new_apps.cells_flattened();
    let (alice_c, bob_c) = (conductors.get(0).unwrap(), conductors.get(1).unwrap());
    let (alice, bob) = (new_cells[0].zome("marketplace"), new_cells[1].zome("marketplace"));
    let alice_key = new_cells[0].agent_pubkey().clone();
    let new_shop: Record = alice_c.call(&alice, "create_store", store()).await;
    let listing: Record = alice_c.call(&alice, "create_product", product(new_shop.action_address().clone())).await;
    let listing = listing.action_address().clone();
    await_consistency(&new_cells).await.unwrap();
    let cells = new_cells;

    // "New network": the seller (same person, new key) re-publishes it on a listing.
    let sig = Signature::from(carry.sign(alice_key.get_raw_39()).to_bytes());
    let carried = CarriedReview { review: review_rec.clone(), order: order_rec.clone(), carry_note: note_rec.clone(), new_key_sig: sig.clone(), product_hash: listing.clone(), proof };

    // Not in the node's list: refused, even though every signature is right.
    let missing = CarriedReview { review: r2.unwrap(), order: o2.unwrap(), proof: vec![], ..carried.clone() };
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", missing).await;
    assert!(err_text(res).contains("list of reviews"));
    let no_proof = CarriedReview { proof: vec![], ..carried.clone() };
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", no_proof).await;
    assert!(err_text(res).contains("list of reviews"));

    // Tampering is caught: a changed comment, a buyer who didn't sign, a wrong key signature.
    let mut changed = carried.clone();
    if let RecordEntry::Present(Entry::App(bytes)) = &mut changed.review.entry {
        let mut r: Review = Review::try_from(bytes.clone().into_sb()).unwrap();
        r.rating = 5;
        *bytes = AppEntryBytes(SerializedBytes::try_from(r).unwrap());
    }
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", changed).await;
    assert!(err_text(res).contains("changed"));
    let wrong_sig = CarriedReview { new_key_sig: Signature::from(carry.sign(b"someone else").to_bytes()), ..carried.clone() };
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", wrong_sig).await;
    assert!(err_text(res).contains("carry key"));
    let swapped = CarriedReview { carry_note: review_rec.clone(), ..carried.clone() };
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", swapped).await;
    assert!(res.is_err());
    // Someone else (Bob) cannot carry Alice's reviews onto their own listing.
    let res: Result<ActionHash, _> = bob_c.call_fallible(&bob, "carry_review", carried.clone()).await;
    assert!(res.is_err());

    let first: ActionHash = alice_c.call(&alice, "carry_review", carried.clone()).await;
    let again: ActionHash = alice_c.call(&alice, "carry_review", carried.clone()).await;
    assert_eq!(first, again, "carried once");
    // The same old review can't go onto another listing as well.
    let other: Record = alice_c.call(&alice, "create_product", product(new_shop.action_address().clone())).await;
    let twice = CarriedReview { product_hash: other.action_address().clone(), ..carried.clone() };
    let res: Result<ActionHash, _> = alice_c.call_fallible(&alice, "carry_review", twice).await;
    assert!(err_text(res).contains("already carried"));
    await_consistency(&cells).await.unwrap();
    let shown: Vec<marketplace::carry::CarriedView> = bob_c.call(&bob, "get_carried_reviews", listing.clone()).await;
    assert_eq!((shown.len(), shown[0].review.rating, shown[0].review.comment.as_str()), (1, 4, "Nice planner"));
    assert_eq!(shown[0].written_at, review_rec.action().timestamp().as_micros());
}
