//! The node's list tool (web/deploy/carry-proofs.py) builds the same tree as the network rules.
use hdi::prelude::ActionHash;
use marketplace_integrity::carry::*;

#[test]
fn same_root_as_the_node_tool() {
    let hashes: Vec<Vec<u8>> = (0u8..5)
        .map(|i| [vec![0x84, 0x29, 0x24], (0u8..32).map(|j| i.wrapping_mul(31).wrapping_add(j)).collect(), vec![0; 4]].concat())
        .collect();
    let leaves: Vec<[u8; 32]> = hashes.iter().map(|h| review_leaf(&ActionHash::from_raw_39(h.clone()))).collect();
    let hex: String = merkle_root(&leaves).iter().map(|b| format!("{b:02x}")).collect();
    // python3 web/deploy/carry-proofs.py gives this root for the same five hashes.
    assert_eq!(hex, "0f9b1e9c0238324c1070526fe609f850ddc87453e43705e941b729e7ce87b553");
}
