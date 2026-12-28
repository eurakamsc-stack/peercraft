//! Moving to a later network (for the big update AFTER 1.0). Holochain's own signposts:
//! the old chain is closed with a pointer to the new network, and the new chain opens with a
//! pointer back. They carry no data (orders and reviews travel as signed records, see the
//! integrity zome's carry.rs), but they let later rules know where a chain came from.
//! Nothing in the app calls these yet. After `close_chain` this chain accepts no new writes.
use hdk::prelude::*;

#[derive(Serialize, Deserialize, Debug)]
pub struct OpenChainInput {
    /// The network this person comes from.
    pub prev_dna: DnaHash,
    /// The hash of the close action on the old chain.
    pub close_hash: ActionHash,
}

#[hdk_extern]
pub fn close_chain_for_move(new_dna: DnaHash) -> ExternResult<ActionHash> {
    close_chain(Some(MigrationTarget::Dna(new_dna)))
}

#[hdk_extern]
pub fn open_chain_from_move(input: OpenChainInput) -> ExternResult<ActionHash> {
    open_chain(MigrationTarget::Dna(input.prev_dna), input.close_hash)
}
