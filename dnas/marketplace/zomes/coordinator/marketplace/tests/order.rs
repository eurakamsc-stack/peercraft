use holochain::prelude::*;
use holochain::sweettest::*;
use marketplace::order::*;
use marketplace_integrity::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_order() {
    // Create a conductor with the standard config
    let mut conductor = SweetConductor::standard().await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let app = conductor.setup_app("test-app", &[dna_file]).await.unwrap();
    let zome = app.cells()[0].zome("marketplace");

    let order = sample_order(&conductor, &zome).await;

    // Agent creates a Order
    let _: Record = conductor.call(&zome, "create_order", order.clone()).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_read_order() {
    // Create conductors with the standard config
    let mut conductors = SweetConductorBatch::standard(2).await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let apps = conductors.setup_app("test-app", &[dna_file]).await.unwrap();
    let cells = apps.cells_flattened();
    let alice_conductor = conductors.get(0).unwrap();
    let alice_zome = cells[0].zome("marketplace");
    let bob_conductor = conductors.get(1).unwrap();
    let bob_zome = cells[1].zome("marketplace");

    let order = sample_order(&alice_conductor, &alice_zome).await;

    // Alice creates a Order
    let record: Record = alice_conductor
        .call(&alice_zome, "create_order", order.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the created Order
    let propagated_record: Record = bob_conductor
        .call(
            &bob_zome,
            "get_order",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(record, propagated_record);

    // Bob gets the Orders for the new Product
    let links_to_products: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_orders_for_product",
            Order::try_from(order.clone()).unwrap().product_hash,
        )
        .await;
    assert_eq!(links_to_products.len(), 1);
    assert_eq!(
        links_to_products[0].target,
        record.signed_action.hashed.hash.clone().into()
    );
}
