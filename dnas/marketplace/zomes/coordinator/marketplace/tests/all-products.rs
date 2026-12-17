use holochain::prelude::*;
use holochain::sweettest::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_a_product_and_get_all_products() {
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

    // Bob gets all products
    let collection_output: Vec<Link> = bob_conductor.call(&bob_zome, "get_all_products", ()).await;
    assert_eq!(collection_output.len(), 0);

    // Alice creates a Product
    let create_record: Record = create_product(&alice_conductor, &alice_zome).await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets all products again
    let collection_output: Vec<Link> = bob_conductor.call(&bob_zome, "get_all_products", ()).await;
    assert_eq!(collection_output.len(), 1);
    assert_eq!(
        collection_output[0].target,
        create_record.signed_action.hashed.hash.clone().into()
    );

    // Alice deletes the Product
    let _delete_action_hash: ActionHash = alice_conductor
        .call(
            &alice_zome,
            "delete_product",
            create_record.signed_action.hashed.hash.clone(),
        )
        .await;

    // Wait for the entry deletion to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets all products again
    let collection_output: Vec<Link> = bob_conductor.call(&bob_zome, "get_all_products", ()).await;
    assert_eq!(collection_output.len(), 0);
}
