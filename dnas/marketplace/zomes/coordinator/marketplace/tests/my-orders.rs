use holochain::prelude::*;
use holochain::sweettest::*;
use std::path::Path;

mod common;
use common::*;

#[tokio::test(flavor = "multi_thread")]
async fn create_a_order_and_get_my_orders() {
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

    // Bob gets my orders
    let collection_output: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_my_orders",
            alice_zome.cell_id().agent_pubkey().clone(),
        )
        .await;
    assert_eq!(collection_output.len(), 0);

    // Alice creates a Order
    let create_record: Record = create_order(&alice_conductor, &alice_zome).await;

    // Wait for the created entry to be propagated to the other node.
    await_consistency(&cells).await.unwrap();

    // Bob gets my orders again
    let collection_output: Vec<Link> = bob_conductor
        .call(
            &bob_zome,
            "get_my_orders",
            alice_zome.cell_id().agent_pubkey().clone(),
        )
        .await;
    assert_eq!(collection_output.len(), 1);
    assert_eq!(
        collection_output[0].target,
        create_record.signed_action.hashed.hash.clone().into()
    );
}
