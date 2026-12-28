//! Reviews carried over from an earlier PeerCraft network (1.0 onwards).
//!
//! Each big update starts a new network, and each seller gets a new key there. Reviews were
//! signed by the buyer on the old network, so they cannot simply be written again. Instead the
//! seller's app re-publishes the ORIGINAL signed records, and every computer checks them:
//!
//! 1. the review, its order and the seller's "carry-key" note are genuine records, unchanged and
//!    signed by their authors (hash and signature checked here);
//! 2. the review was written by the buyer of that order, for that seller;
//! 3. on the old network the seller named a carry key K in a note signed with the old key
//!    (made by the 0.9 app, PR 27), and K has signed the seller's NEW key.
//!
//! 4. the review is in the list of the old network's reviews that PeerCraft's node made when the
//!    new network started: the list's Merkle root is in the network settings (props.rs
//!    `carried_reviews`), and the carried review brings its proof. Records made offline with new
//!    keys were never on the old network, so they are not in the list.
//!
//! So only the same seller can bring a review back, and only one that was really written.
use hdi::prelude::*;
use crate::rules::*;

pub const CARRY_NOTE_KIND: &str = "carry-key";

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct CarriedReview {
    /// The review record exactly as the old network gave it.
    pub review: Record,
    /// The order the review is about (old network).
    pub order: Record,
    /// The old seller key's note that names the carry key.
    pub carry_note: Record,
    /// The carry key's signature over the new seller key (its 39 bytes).
    pub new_key_sig: Signature,
    /// The listing on this network that shows the review (first version).
    pub product_hash: ActionHash,
    /// Sibling hashes (base64, 32 bytes each) from this review's leaf up to the root in the
    /// network settings (see `review_leaf` / `merkle_parent`).
    #[serde(default)]
    pub proof: Vec<String>,
}

/// The list's leaf for one old review: blake2b-256 of "pc-review:" and the review's 39 hash bytes.
pub fn review_leaf(review: &ActionHash) -> [u8; 32] {
    let mut data = b"pc-review:".to_vec();
    data.extend_from_slice(review.get_raw_39());
    to32(holo_hash::encode::blake2b_256(&data))
}

/// Two nodes of the list's tree make their parent: blake2b-256 of the smaller one, then the other.
pub fn merkle_parent(a: &[u8; 32], b: &[u8; 32]) -> [u8; 32] {
    let (lo, hi) = if a <= b { (a, b) } else { (b, a) };
    to32(holo_hash::encode::blake2b_256(&[lo.as_slice(), hi.as_slice()].concat()))
}

fn to32(v: Vec<u8>) -> [u8; 32] {
    let mut out = [0u8; 32];
    out.copy_from_slice(&v[..32]);
    out
}

/// The root of a list of leaves (sorted first; an odd last node goes up as it is). Used by the
/// node's list tool and the tests.
pub fn merkle_root(leaves: &[[u8; 32]]) -> [u8; 32] {
    let mut level: Vec<[u8; 32]> = leaves.to_vec();
    level.sort();
    if level.is_empty() {
        return [0u8; 32];
    }
    while level.len() > 1 {
        level = level.chunks(2).map(|c| if c.len() == 2 { merkle_parent(&c[0], &c[1]) } else { c[0] }).collect();
    }
    level[0]
}

/// The proof for one leaf of the list (same tree as `merkle_root`).
pub fn merkle_proof(leaves: &[[u8; 32]], leaf: &[u8; 32]) -> Option<Vec<[u8; 32]>> {
    let mut level: Vec<[u8; 32]> = leaves.to_vec();
    level.sort();
    let mut at = level.iter().position(|l| l == leaf)?;
    let mut proof = vec![];
    while level.len() > 1 {
        let sib = at ^ 1;
        if sib < level.len() {
            proof.push(level[sib]);
        }
        level = level.chunks(2).map(|c| if c.len() == 2 { merkle_parent(&c[0], &c[1]) } else { c[0] }).collect();
        at /= 2;
    }
    Some(proof)
}

fn in_old_list(review: &ActionHash, proof: &[String]) -> ExternResult<bool> {
    let root = crate::props::network_props()?.carried_reviews;
    let Some(root) = crate::props::decode_base64(&root).filter(|r| r.len() == 32) else {
        return Ok(false);
    };
    let mut node = review_leaf(review);
    for p in proof.iter().take(64) {
        let Some(sib) = crate::props::decode_base64(p).filter(|s| s.len() == 32) else {
            return Ok(false);
        };
        node = merkle_parent(&node, &to32(sib));
    }
    Ok(node.as_slice() == root.as_slice())
}

/// Checks that a record is whole and signed by its author. Returns the record's hash.
fn genuine(record: &Record, what: &str) -> ExternResult<Result<ActionHash, String>> {
    let action = record.action().clone();
    let hash = hash_action(action.clone())?;
    if &hash != record.action_address() {
        return Ok(Err(format!("The carried {what} was changed")));
    }
    if !verify_signature(action.author().clone(), record.signature().clone(), &action)? {
        return Ok(Err(format!("The carried {what} is not signed by its author")));
    }
    let Some(entry) = record.entry().as_option() else {
        return Ok(Err(format!("The carried {what} has no content")));
    };
    if action.entry_hash() != Some(&hash_entry(entry.clone())?) {
        return Ok(Err(format!("The carried {what} was changed")));
    }
    Ok(Ok(hash))
}

fn content<T>(record: &Record) -> Option<T>
where
    T: TryFrom<SerializedBytes, Error = SerializedBytesError>,
{
    record.entry().to_app_option::<T>().ok().flatten()
}

/// The text value of `"key"` in a small JSON object like {"key":"...","shop":"..."}.
pub fn json_text(body: &str, name: &str) -> Option<String> {
    let at = body.find(&format!("\"{name}\""))? + name.len() + 2;
    let rest = body[at..].trim_start().strip_prefix(':')?.trim_start().strip_prefix('"')?;
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

pub fn validate_create_carried_review(
    action: TypedAction<EntryCreationData>,
    carried: CarriedReview,
) -> ExternResult<ValidateCallbackResult> {
    let EntryCreationData::Create(_) = &action.data else {
        return invalid("Carried reviews cannot be changed");
    };
    for (record, what) in [(&carried.review, "review"), (&carried.order, "order"), (&carried.carry_note, "note")] {
        if let Err(e) = genuine(record, what)? {
            return invalid(&e);
        }
    }
    if !in_old_list(carried.review.action_address(), &carried.proof)? {
        return invalid("This review is not in the earlier network's list of reviews");
    }
    let order_hash = carried.order.action_address().clone();
    let (Some(review), Some(order), Some(note)) = (
        content::<crate::Review>(&carried.review),
        content::<crate::Order>(&carried.order),
        content::<crate::Note>(&carried.carry_note),
    ) else {
        return invalid("A carried review needs a review, its order and the seller's carry note");
    };
    if review.order_hash != order_hash || carried.review.action().author() != carried.order.action().author() {
        return invalid("The review must be by the buyer of that order");
    }
    if &order.seller != carried.carry_note.action().author() {
        return invalid("The carry note must be the seller's");
    }
    if note.kind != CARRY_NOTE_KIND || note.about.is_some() {
        return invalid("This is not a carry-key note");
    }
    let Some(key) = json_text(&note.body, "key").and_then(|k| crate::props::decode_base64(&k)) else {
        return invalid("The carry note has no key");
    };
    let Ok(key) = <[u8; 32]>::try_from(key.as_slice()) else {
        return invalid("The carry key must be 32 bytes");
    };
    let carry_key = AgentPubKey::from_raw_32(key.to_vec());
    if !verify_signature_raw(carry_key, carried.new_key_sig.clone(), action.author().get_raw_39().to_vec())? {
        return invalid("The carry key did not sign this seller's new key");
    }
    if review.rating < 1 || review.rating > 5 || char_len(&review.comment) > 2000 {
        return invalid("Rating must be between 1 and 5 and the review at most 2000 characters");
    }
    match crate::banned::check_texts(&[&review.comment])? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    let product_record = must_get_valid_record(carried.product_hash.clone())?;
    let is_product = product_record.entry().to_app_option::<crate::Product>().ok().flatten().is_some();
    if !is_product || product_record.action().author() != action.author() {
        return invalid("Carried reviews go on one of your own listings");
    }
    if !matches!(product_record.action().data, ActionData::Create(_)) {
        return invalid("Use the listing's first version");
    }
    carried_once(&action, &carried)
}

/// An old review (and an old order) goes onto one listing only, once. Every carried review is on
/// the seller's own chain, so every validator reads the same earlier ones.
fn carried_once(action: &TypedAction<EntryCreationData>, carried: &CarriedReview) -> ExternResult<ValidateCallbackResult> {
    let Some(prev) = action.prev_action().cloned() else {
        return Ok(ValidateCallbackResult::Valid);
    };
    let def = ScopedEntryDefIndex::try_from(crate::UnitEntryTypes::CarriedReview)?;
    for a in must_get_agent_activity(action.author().clone(), ChainFilter::new(prev))? {
        let act = &a.action.hashed.content;
        let same_type = matches!(act.data, ActionData::Create(_))
            && matches!(act.entry_type(), Some(EntryType::App(d)) if d.zome_index == def.zome_index && d.entry_index == def.zome_type);
        let Some(hash) = act.entry_hash().filter(|_| same_type) else { continue };
        let Entry::App(bytes) = must_get_entry(hash.clone())?.content else { continue };
        let Ok(earlier) = CarriedReview::try_from(bytes.into_sb()) else { continue };
        if earlier.review.action_address() == carried.review.action_address()
            || earlier.order.action_address() == carried.order.action_address()
        {
            return invalid("This review was already carried over");
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

/// Link from a listing (first version) to a carried review of it, made by the seller.
pub fn validate_create_link_carried_reviews(action: TypedAction<CreateLinkData>) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, carried): (Record, CarriedReview) = get_entry(hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(carried.product_hash) {
        return invalid("This review belongs to another listing");
    }
    Ok(ValidateCallbackResult::Valid)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn json() {
        assert_eq!(json_text(r#"{"key":"abc=","shop":"x"}"#, "key").as_deref(), Some("abc="));
        assert_eq!(json_text(r#"{ "shop": "x", "key" : "k" }"#, "key").as_deref(), Some("k"));
        assert_eq!(json_text(r#"{"shop":"x"}"#, "key"), None);
    }
}
