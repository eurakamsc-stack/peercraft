//! End-to-end marketplace flow between a seller (Alice) and a buyer (Bob).
use holochain::prelude::*;
use holochain::sweettest::*;
use marketplace::sales::*;
use marketplace::web::*;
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
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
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
    let listed: Vec<Link> = alice_c.call(&alice, "get_all_products", ()).await;
    assert!(listed.is_empty());
    let web: Vec<WebProduct> = alice_c.call(&alice, "web_list_products", ()).await;
    assert!(web.is_empty(), "web shop window hides products without a file");

    let mut p = product(rec.action_address().clone());
    p.price_hot = "free".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", p).await;
    assert!(res.is_err(), "price must be a number");

    let mut p = product(rec.action_address().clone());
    p.category = "cars".into();
    let res: Result<Record, _> = alice_c.call_fallible(&alice, "create_product", p).await;
    assert!(res.is_err(), "unknown category");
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
            },
        )
        .await;
}
