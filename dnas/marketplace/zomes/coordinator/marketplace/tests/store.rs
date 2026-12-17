use holochain::prelude::*;
use holochain::sweettest::*;
use marketplace::store::*;
use marketplace_integrity::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_store() {
    // Create a conductor with the standard config
    let mut conductor = SweetConductor::standard().await;
    let dna_path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../workdir/marketplace.dna");
    let dna_file = SweetDnaFile::from_bundle(&dna_path).await.unwrap();
    let app = conductor.setup_app("test-app", &[dna_file]).await.unwrap();
    let zome = app.cells()[0].zome("marketplace");

    let store = sample_store(&conductor, &zome).await;

    // Agent creates a Store
    let _: Record = conductor.call(&zome, "create_store", store.clone()).await;
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_read_store() {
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

    let store = sample_store(&alice_conductor, &alice_zome).await;

    // Alice creates a Store
    let record: Record = alice_conductor
        .call(&alice_zome, "create_store", store.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the created Store
    let propagated_record: Record = bob_conductor
        .call(
            &bob_zome,
            "get_original_store",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(record, propagated_record);
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_update_store() {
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

    let store = sample_store(&alice_conductor, &alice_zome).await;

    // Alice creates a Store
    let record: Record = alice_conductor
        .call(&alice_zome, "create_store", store.clone())
        .await;

    let original_action_hash = record.signed_action.hashed.hash.clone();

    // Alice updates the Store
    let content_update = sample_store(&alice_conductor, &alice_zome).await;
    let update_input = UpdateStoreInput {
        original_store_hash: original_action_hash.clone(),
        previous_store_hash: original_action_hash.clone(),
        updated_store: content_update.clone(),
    };
    let updated_record: Record = alice_conductor
        .call(&alice_zome, "update_store", update_input)
        .await;

    // Wait for the updated entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the updated Store
    let read_updated_record_1: Record = bob_conductor
        .call(
            &bob_zome,
            "get_latest_store",
            updated_record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(updated_record, read_updated_record_1);

    // Alice updates the Store again
    let content_update = sample_store(&alice_conductor, &alice_zome).await;
    let update_input = UpdateStoreInput {
        original_store_hash: original_action_hash.clone(),
        previous_store_hash: updated_record.signed_action.hashed.hash.clone(),
        updated_store: content_update.clone(),
    };
    let updated_record: Record = alice_conductor
        .call(&alice_zome, "update_store", update_input)
        .await;

    // Wait for the updated entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the updated Store
    let read_updated_record_2: Record = bob_conductor
        .call(
            &bob_zome,
            "get_latest_store",
            updated_record.signed_action.hashed.hash.clone(),
        )
        .await;
    let RecordEntry::Present(entry) = read_updated_record_2.entry else {
        panic!(
            "Expected Present entry, got {:?}",
            read_updated_record_2.entry
        );
    };
    assert_eq!(Store::try_from(entry.clone()).unwrap(), content_update);

    // Bob gets all the revisions for Store
    let revisions: Vec<Record> = bob_conductor
        .call(
            &bob_zome,
            "get_all_revisions_for_store",
            original_action_hash,
        )
        .await;
    assert_eq!(revisions.len(), 3);
    let RecordEntry::Present(ref entry) = revisions[2].entry else {
        panic!("Expected Present entry, got {:?}", revisions[2].entry);
    };
    assert_eq!(Store::try_from(entry).unwrap(), content_update);
}

#[tokio::test(flavor = "multi_thread")]
async fn create_and_delete_store() {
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

    let store = sample_store(&alice_conductor, &alice_zome).await;

    // Alice creates a Store
    let record: Record = alice_conductor
        .call(&alice_zome, "create_store", store.clone())
        .await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Alice deletes the Store
    let _delete_action_hash: ActionHash = alice_conductor
        .call(
            &alice_zome,
            "delete_store",
            record.signed_action.hashed.hash.clone(),
        )
        .await;

    // Wait for the entry deletion to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets the oldest delete for the Store
    let oldest_delete_for_store: Option<SignedActionHashed> = bob_conductor
        .call(
            &bob_zome,
            "get_oldest_delete_for_store",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert!(oldest_delete_for_store.is_some());

    // Bob gets the deletions for the Store
    let deletes_for_store: Option<Vec<SignedActionHashed>> = bob_conductor
        .call(
            &bob_zome,
            "get_all_deletes_for_store",
            record.signed_action.hashed.hash.clone(),
        )
        .await;
    assert_eq!(deletes_for_store.unwrap().len(), 1);
}
