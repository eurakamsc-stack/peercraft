use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Review {
    pub product_hash: ActionHash,
    pub order_hash: ActionHash,
    pub rating: u32,
    pub comment: String,
    /// Up to 3 photos of the item (JPEG data URLs).
    #[serde(default)]
    pub photos: Vec<String>,
}

fn validate_review_photos(review: &Review) -> ExternResult<ValidateCallbackResult> {
    if review.photos.len() > MAX_REVIEW_PHOTOS {
        return invalid("A review can have at most 3 photos");
    }
    if review.photos.iter().any(|p| !is_image(p) || p.len() > MAX_IMAGE_CHARS) {
        return invalid("Review photo is too large");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_review(
    action: TypedAction<EntryCreationData>,
    review: Review,
) -> ExternResult<ValidateCallbackResult> {
    let (order_record, order): (Record, crate::Order) = get_entry(review.order_hash.clone())?;
    if order_record.action().author() != action.author() {
        return invalid("Only the buyer of an order can review it");
    }
    // The order may point at a later revision of the product; reviews hang off the original.
    if order.product_hash != review.product_hash {
        let mut hash = order.product_hash.clone();
        let mut matches_original = false;
        for _ in 0..50 {
            match &must_get_action(hash.clone())?.action().data {
                ActionData::Update(u) => hash = u.original_action_address.clone(),
                _ => break,
            }
            if hash == review.product_hash {
                matches_original = true;
                break;
            }
        }
        if !matches_original {
            return invalid("Review must be for the product that was ordered");
        }
    }
    if review.rating < 1 || review.rating > 5 {
        return invalid("Rating must be between 1 and 5");
    }
    if char_len(&review.comment) > 2000 {
        return invalid("Review is too long");
    }
    match crate::banned::check_texts(&[&review.comment])? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    if let ValidateCallbackResult::Invalid(e) = validate_review_photos(&review)? {
        return invalid(&e);
    }
    one_review_per_order(&action, &review)
}

/// One review per order (1.0). The buyer placed the order on their own chain, so every validator
/// reads the same actions: those after the order up to this review. The website node, which
/// writes the reviews of website buyers, keeps its own one-per-order check (web.rs) and is left
/// out here, because its chain is very long.
fn one_review_per_order(action: &TypedAction<EntryCreationData>, review: &Review) -> ExternResult<ValidateCallbackResult> {
    let EntryCreationData::Create(_) = &action.data else {
        return Ok(ValidateCallbackResult::Valid);
    };
    let Some(prev) = action.prev_action().cloned() else {
        return Ok(ValidateCallbackResult::Valid);
    };
    if crate::props::is_node(action.author())? {
        return Ok(ValidateCallbackResult::Valid);
    }
    let def = ScopedEntryDefIndex::try_from(crate::UnitEntryTypes::Review)?;
    let since_order = must_get_agent_activity(action.author().clone(), ChainFilter::until_hash(prev, review.order_hash.clone()))?;
    for a in since_order {
        let act = &a.action.hashed.content;
        let is_review = matches!(act.data, ActionData::Create(_))
            && matches!(act.entry_type(), Some(EntryType::App(d)) if d.zome_index == def.zome_index && d.entry_index == def.zome_type);
        if !is_review {
            continue;
        }
        let Some(hash) = act.entry_hash() else { continue };
        let earlier = match must_get_entry(hash.clone())?.content {
            Entry::App(bytes) => Review::try_from(bytes.into_sb()).map(|r| r.order_hash == review.order_hash).unwrap_or(false),
            _ => false,
        };
        if earlier {
            return invalid("This order already has your review; change that one instead");
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_review(
    action: TypedAction<UpdateData>,
    review: Review,
    original_action: TypedAction<EntryCreationData>,
    original_review: Review,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the reviewer can change a review");
    }
    if review.order_hash != original_review.order_hash
        || review.product_hash != original_review.product_hash
    {
        return invalid("A review cannot move to another order");
    }
    if review.rating < 1 || review.rating > 5 || char_len(&review.comment) > 2000 {
        return invalid("Rating must be between 1 and 5 and the review at most 2000 characters");
    }
    match crate::banned::check_texts(&[&review.comment])? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    validate_review_photos(&review)
}

pub fn validate_delete_review(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
    _original_review: Review,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the reviewer can delete a review");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_link_product_to_reviews(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, review): (Record, crate::Review) = get_entry(hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(review.product_hash) {
        return invalid("Review is for another product");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_product_to_reviews(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return Ok(ValidateCallbackResult::Invalid("Only the link's author can remove it".into()));
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_link_order_to_reviews(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, review): (Record, crate::Review) = get_entry(hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(review.order_hash) {
        return invalid("Review is for another order");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_order_to_reviews(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return Ok(ValidateCallbackResult::Invalid("Only the link's author can remove it".into()));
    }
    Ok(ValidateCallbackResult::Valid)
}


/// A seller's public reply to a review: base = review, target = seller's key,
/// tag = the reply text (UTF-8). Only the seller of the reviewed order may reply.
pub fn validate_create_link_review_replies(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    let Some(review_hash) = action.data.base_address.clone().into_action_hash() else {
        return invalid("Reply base must be a review");
    };
    let (_, review): (Record, crate::Review) = get_entry(review_hash)?;
    let (_, order): (Record, crate::Order) = get_entry(review.order_hash)?;
    if &order.seller != action.author() {
        return invalid("Only the seller can reply to a review");
    }
    if action.data.target_address.clone().into_agent_pub_key().as_ref() != Some(action.author()) {
        return invalid("Reply target must be the seller");
    }
    let tag = &action.data.tag.0;
    let Ok(text) = std::str::from_utf8(tag) else {
        return invalid("Reply must be text");
    };
    if text.trim().is_empty() || tag.len() > MAX_REPLY_BYTES {
        return invalid("Reply must be 1 to about 800 characters");
    }
    crate::banned::check_texts(&[text])
}
