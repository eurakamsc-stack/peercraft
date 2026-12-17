use holochain::prelude::*;
use holochain::sweettest::*;
use marketplace::product::*;
use marketplace_integrity::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_product() {
    // Create a conductor with the standard config
    let mut conductor = SweetConductor::standard().await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let app = conductor.setup_app("test-app", &[dna_file]).await.unwrap();
    let zome = app.cells()[0].zome("marketplace");

    let product = sample_product(&conductor, &zome).await;

    // Agent creates a Product
    let _: Record = conductor
        .call(&zome, "create_product", product.clone())
        .await;
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_read_product() {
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

    let product = sample_product(&alice_conductor, &alice_zome).await;

    // Alice creates a Product
    let record: Record = alice_conductor
        .call(&alice_zome, "create_product", product.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the created Product
    let propagated_record: Record = bob_conductor
        .call(
            &bob_zome,
            "get_original_product",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(record, propagated_record);

    // Bob gets the Products for the new Store
    let links_to_stores: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_products_for_store",
            Product::try_from(product.clone()).unwrap().store_hash,
        )
        .await;
    assert_eq!(links_to_stores.len(), 1);
    assert_eq!(
        links_to_stores[0].target,
        record.signed_action.hashed.hash.clone().into()
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_update_product() {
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

    let product = sample_product(&alice_conductor, &alice_zome).await;

    // Alice creates a Product
    let record: Record = alice_conductor
        .call(&alice_zome, "create_product", product.clone())
        .await;

    let original_action_hash = record.signed_action.hashed.hash.clone();

    // Alice updates the Product
    let content_update = sample_product(&alice_conductor, &alice_zome).await;
    let update_input = UpdateProductInput {
        original_product_hash: original_action_hash.clone(),
        previous_product_hash: original_action_hash.clone(),
        updated_product: content_update.clone(),
    };
    let updated_record: Record = alice_conductor
        .call(&alice_zome, "update_product", update_input)
        .await;

    // Wait for the updated entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the updated Product
    let read_updated_record_1: Record = bob_conductor
        .call(
            &bob_zome,
            "get_latest_product",
            updated_record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(updated_record, read_updated_record_1);

    // Alice updates the Product again
    let content_update = sample_product(&alice_conductor, &alice_zome).await;
    let update_input = UpdateProductInput {
        original_product_hash: original_action_hash.clone(),
        previous_product_hash: updated_record.signed_action.hashed.hash.clone(),
        updated_product: content_update.clone(),
    };
    let updated_record: Record = alice_conductor
        .call(&alice_zome, "update_product", update_input)
        .await;

    // Wait for the updated entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the updated Product
    let read_updated_record_2: Record = bob_conductor
        .call(
            &bob_zome,
            "get_latest_product",
            updated_record.signed_action.hashed.hash.clone(),
        )
        .await;
    let RecordEntry::Present(entry) = read_updated_record_2.entry else {
        panic!(
            "Expected Present entry, got {:?}",
            read_updated_record_2.entry
        );
    };
    assert_eq!(Product::try_from(entry.clone()).unwrap(), content_update);

    // Bob gets all the revisions for Product
    let revisions: Vec<Record> = bob_conductor
        .call(
            &bob_zome,
            "get_all_revisions_for_product",
            original_action_hash,
        )
        .await;
    assert_eq!(revisions.len(), 3);
    let RecordEntry::Present(ref entry) = revisions[2].entry else {
        panic!("Expected Present entry, got {:?}", revisions[2].entry);
    };
    assert_eq!(Product::try_from(entry).unwrap(), content_update);
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_delete_product() {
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

    let product = sample_product(&alice_conductor, &alice_zome).await;

    // Alice creates a Product
    let record: Record = alice_conductor
        .call(&alice_zome, "create_product", product.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the Products for the new Store
    let links_to_stores: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_products_for_store",
            Product::try_from(product.clone()).unwrap().store_hash,
        )
        .await;
    assert_eq!(links_to_stores.len(), 1);
    assert_eq!(
        links_to_stores[0].target,
        record.signed_action.hashed.hash.clone().into()
    );

    // Alice deletes the Product
    let _delete_action_hash: ActionHash = alice_conductor
        .call(
            &alice_zome,
            "delete_product",
            record.signed_action.hashed.hash.clone(),
        )
        .await;

    // Wait for the entry deletion to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the oldest delete for the Product
    let oldest_delete_for_product: Option<SignedActionHashed> = bob_conductor
        .call(
            &bob_zome,
            "get_oldest_delete_for_product",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert!(oldest_delete_for_product.is_some());

    // Bob gets the deletions for the Product
    let deletes_for_product: Option<Vec<SignedActionHashed>> = bob_conductor
        .call(
            &bob_zome,
            "get_all_deletes_for_product",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(deletes_for_product.unwrap().len(), 1);

    // Bob gets the Products for the Store again
    let links_to_stores: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_products_for_store",
            Product::try_from(product.clone()).unwrap().store_hash,
        )
        .await;
    assert_eq!(links_to_stores.len(), 0);

    // Bob gets the deleted Product for the Stores
    let deleted_links_to_stores: Vec<(SignedActionHashed, Vec<SignedActionHashed>)> = bob_conductor
        .call(
            &bob_zome,
            "get_deleted_products_for_store",
            Product::try_from(product.clone()).unwrap().store_hash,
        )
        .await;
    assert_eq!(deleted_links_to_stores.len(), 1);
}
