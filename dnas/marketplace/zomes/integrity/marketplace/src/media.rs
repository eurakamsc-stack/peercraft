//! Photos 6 to 20 and listing videos, kept apart from the product so lists stay light.
//! A product names its media by action hash, in display order.
use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Media {
    /// A data URL: data:image/...;base64,... or data:video/mp4;base64,... (or webm).
    pub data: String,
}

pub fn is_video(data: &str) -> bool {
    data.starts_with("data:video/mp4;base64,") || data.starts_with("data:video/webm;base64,")
}

pub fn validate_create_media(media: Media) -> ExternResult<ValidateCallbackResult> {
    if media.data.starts_with("data:image/") {
        if media.data.len() > MAX_IMAGE_CHARS {
            return invalid("Each photo must be an image of at most 400 KB");
        }
    } else if !is_video(&media.data) || media.data.len() > MAX_VIDEO_CHARS {
        return invalid("The video must be an MP4 or WebM file of at most 2 MB");
    }
    Ok(ValidateCallbackResult::Valid)
}

/// A file the buyer sends with an order (a photo to print, a logo). The key is not
/// here: it travels inside the order's sealed details, so only the seller can open it.
#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct OrderFile {
    #[serde(with = "serde_bytes")]
    pub nonce: Vec<u8>,
    #[serde(with = "serde_bytes")]
    pub ciphertext: Vec<u8>,
}

pub fn validate_create_order_file(file: OrderFile) -> ExternResult<ValidateCallbackResult> {
    if file.nonce.len() != 24 || file.ciphertext.len() < 17 || file.ciphertext.len() > MAX_FILE_BYTES + 16 {
        return invalid("The file must be between 1 byte and 3 MB");
    }
    Ok(ValidateCallbackResult::Valid)
}

/// Only the author may remove their media.
pub fn validate_delete_own(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the author can remove this");
    }
    Ok(ValidateCallbackResult::Valid)
}
