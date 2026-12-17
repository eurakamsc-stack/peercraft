use holochain::prelude::*;
use holochain::sweettest::*;
use marketplace::review::*;
use marketplace_integrity::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_review() {
    // Create a conductor with the standard config
    let mut conductor = SweetConductor::standard().await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let app = conductor.setup_app("test-app", &[dna_file]).await.unwrap();
    let zome = app.cells()[0].zome("marketplace");

    let review = sample_review(&conductor, &zome).await;

    // Agent creates a Review
    let _: Record = conductor.call(&zome, "create_review", review.clone()).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_read_review() {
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

    let review = sample_review(&alice_conductor, &alice_zome).await;

    // Alice creates a Review
    let record: Record = alice_conductor
        .call(&alice_zome, "create_review", review.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the created Review
    let propagated_record: Record = bob_conductor
        .call(
            &bob_zome,
            "get_review",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(record, propagated_record);

    // Bob gets the Reviews for the new Product
    let links_to_products: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_product",
            Review::try_from(review.clone()).unwrap().product_hash,
        )
        .await;
    assert_eq!(links_to_products.len(), 1);
    assert_eq!(
        links_to_products[0].target,
        record.signed_action.hashed.hash.clone().into()
    );

    // Bob gets the Reviews for the new Order
    let links_to_orders: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_order",
            Review::try_from(review.clone()).unwrap().order_hash,
        )
        .await;
    assert_eq!(links_to_orders.len(), 1);
    assert_eq!(
        links_to_orders[0].target,
        record.signed_action.hashed.hash.clone().into()
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_delete_review() {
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

    let review = sample_review(&alice_conductor, &alice_zome).await;

    // Alice creates a Review
    let record: Record = alice_conductor
        .call(&alice_zome, "create_review", review.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the Reviews for the new Product
    let links_to_products: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_product",
            Review::try_from(review.clone()).unwrap().product_hash,
        )
        .await;
    assert_eq!(links_to_products.len(), 1);
    assert_eq!(
        links_to_products[0].target,
        record.signed_action.hashed.hash.clone().into()
    );

    // Bob gets the Reviews for the new Order
    let links_to_orders: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_order",
            Review::try_from(review.clone()).unwrap().order_hash,
        )
        .await;
    assert_eq!(links_to_orders.len(), 1);
    assert_eq!(
        links_to_orders[0].target,
        record.signed_action.hashed.hash.clone().into()
    );

    // Alice deletes the Review
    let _delete_action_hash: ActionHash = alice_conductor
        .call(
            &alice_zome,
            "delete_review",
            record.signed_action.hashed.hash.clone(),
        )
        .await;

    // Wait for the entry deletion to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the oldest delete for the Review
    let oldest_delete_for_review: Option<SignedActionHashed> = bob_conductor
        .call(
            &bob_zome,
            "get_oldest_delete_for_review",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert!(oldest_delete_for_review.is_some());

    // Bob gets the deletions for the Review
    let deletes_for_review: Option<Vec<SignedActionHashed>> = bob_conductor
        .call(
            &bob_zome,
            "get_all_deletes_for_review",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(deletes_for_review.unwrap().len(), 1);

    // Bob gets the Reviews for the Product again
    let links_to_products: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_product",
            Review::try_from(review.clone()).unwrap().product_hash,
        )
        .await;
    assert_eq!(links_to_products.len(), 0);

    // Bob gets the deleted Review for the Products
    let deleted_links_to_products: Vec<(SignedActionHashed, Vec<SignedActionHashed>)> =
        bob_conductor
            .call(
                &bob_zome,
                "get_deleted_reviews_for_product",
                Review::try_from(review.clone()).unwrap().product_hash,
            )
            .await;
    assert_eq!(deleted_links_to_products.len(), 1);

    // Bob gets the Reviews for the Order again
    let links_to_orders: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_reviews_for_order",
            Review::try_from(review.clone()).unwrap().order_hash,
        )
        .await;
    assert_eq!(links_to_orders.len(), 0);

    // Bob gets the deleted Review for the Orders
    let deleted_links_to_orders: Vec<(SignedActionHashed, Vec<SignedActionHashed>)> = bob_conductor
        .call(
            &bob_zome,
            "get_deleted_reviews_for_order",
            Review::try_from(review.clone()).unwrap().order_hash,
        )
        .await;
    assert_eq!(deleted_links_to_orders.len(), 1);
}
