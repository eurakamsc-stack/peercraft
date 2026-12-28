//! Optional moderator (network settings `moderators`, see props.rs).
//!
//! A moderator can only HIDE something for everyone: a shop, a listing, a review or a note.
//! The hide is a link from the "moderation" list to the hidden item, tagged with a short reason
//! (a topic like "child" or "sale", never the words). Nothing is deleted; orders, payments and
//! messages are never touched; any moderator can take a hide back.
//! With no moderators in the settings, nobody can make these links and the list stays empty.
use hdi::prelude::*;
use crate::rules::*;

pub const MODERATION_ANCHOR: &str = "moderation";
pub const MAX_REASON_BYTES: usize = 200;

pub fn validate_create_link_moderation(action: TypedAction<CreateLinkData>) -> ExternResult<ValidateCallbackResult> {
    if !crate::props::is_moderator(action.author())? {
        return invalid("Only a PeerCraft moderator can hide something");
    }
    if action.data.base_address != Path::from(MODERATION_ANCHOR).path_entry_hash()?.into() {
        return invalid("Hides belong in the moderation list");
    }
    if action.data.target_address.clone().into_action_hash().is_none() {
        return invalid("Only shops, listings, reviews and notes can be hidden");
    }
    let tag = &action.data.tag.0;
    if tag.len() > MAX_REASON_BYTES || std::str::from_utf8(tag).is_err() {
        return invalid("The reason must be a short text");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_moderation(
    action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if !crate::props::is_moderator(action.author())? {
        return invalid("Only a PeerCraft moderator can take a hide back");
    }
    Ok(ValidateCallbackResult::Valid)
}
