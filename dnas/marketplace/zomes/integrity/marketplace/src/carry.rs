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
//! So only the same seller can bring a review back, and nobody can invent or change one.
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
