//! A short listing video, kept apart from the product so lists stay light.
use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct ProductVideo {
    /// The product's original (first) action.
    pub product_hash: ActionHash,
    /// A data URL: data:video/mp4;base64,... or data:video/webm;base64,...
    pub video: String,
}

pub fn validate_create_product_video(
    action: TypedAction<EntryCreationData>,
    video: ProductVideo,
) -> ExternResult<ValidateCallbackResult> {
    let (record, _): (Record, crate::Product) = get_entry(video.product_hash.clone())?;
    if record.action().author() != action.author() {
        return invalid("Only the seller can add a video to a listing");
    }
    if video.video.len() > MAX_VIDEO_CHARS
        || !(video.video.starts_with("data:video/mp4;base64,") || video.video.starts_with("data:video/webm;base64,"))
    {
        return invalid("The video must be an MP4 or WebM file of at most 2 MB");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_product_video(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the seller can remove a listing video");
    }
    Ok(ValidateCallbackResult::Valid)
}

/// Product (original action) to its video, by the seller.
pub fn validate_create_link_product_to_video(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    let Some(target) = action.data.target_address.clone().into_action_hash() else {
        return invalid("Video links must point to a video");
    };
    let (record, video): (Record, ProductVideo) = get_entry(target)?;
    if record.action().author() != action.author() {
        return invalid("Only the seller can link a listing video");
    }
    if action.data.base_address.clone().into_action_hash() != Some(video.product_hash) {
        return invalid("The video belongs to another listing");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_product_to_video(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the seller can remove a listing video");
    }
    Ok(ValidateCallbackResult::Valid)
}
