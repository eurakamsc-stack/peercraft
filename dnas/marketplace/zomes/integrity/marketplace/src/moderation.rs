//! Optional moderator (network settings `moderators`, see props.rs).
//!
//! A moderator can only HIDE something for everyone: a shop, a listing, a review or a note.
//! Nothing is deleted; orders, payments and messages are never touched.
//!
//! The moderator is not an app or a computer on the network but a signing key kept by the owner,
//! away from the network (web/tools/moderator-key.html). Every hide, or taking a hide back
//! ("show"), is a short text signed with that key; anyone (the website node, an app) may publish
//! it as a link from the "moderation" list to the item, and the network checks the signature.
//! So the key never sits on a server, and a stolen server or app can't hide anything.
//!
//! The links are never removed: for each item the newest signed word ("hide" or "show") counts.
//! The signed text names this network, so a signature can't be reused on another one.
//! With no moderator keys in the settings, nobody can make these links and the list stays empty.
use hdi::prelude::*;
use crate::rules::*;

pub const MODERATION_ANCHOR: &str = "moderation";
pub const MAX_REASON_BYTES: usize = 200;
/// How far ahead of the publisher's clock a signed time may be (clocks differ a little).
const CLOCK_SLACK_MICROS: i64 = 10 * 60 * 1_000_000;

/// What a moderation link's tag holds.
#[derive(Serialize, Deserialize, SerializedBytes, Debug, Clone, PartialEq)]
pub struct ModerationTag {
    /// "hide" or "show".
    pub act: String,
    /// Short topic, like "child" or "sale" (never the words themselves).
    pub reason: String,
    /// When the moderator signed it, microseconds since 1970.
    pub at: i64,
    /// Ed25519 signature of `moderation_text` by one of the network's moderator keys.
    pub sig: Signature,
}

/// Hash text as apps show it: "u" and the 39 bytes in URL-safe base64.
pub fn hash_text<T: HashType>(hash: &HoloHash<T>) -> String {
    format!("u{}", crate::props::encode_base64_url(hash.get_raw_39()))
}

/// The exact text a moderator signs (the key tool builds the same one).
pub fn moderation_text(dna: &DnaHash, item: &ActionHash, act: &str, reason: &str, at: i64) -> String {
    format!("peercraft-moderation:1:{}:{}:{}:{}:{}", hash_text(dna), act, hash_text(item), at, reason)
}

pub fn moderation_tag(tag: &LinkTag) -> Option<ModerationTag> {
    ModerationTag::try_from(SerializedBytes::from(UnsafeBytes::from(tag.0.clone()))).ok()
}

pub fn validate_create_link_moderation(action: TypedAction<CreateLinkData>) -> ExternResult<ValidateCallbackResult> {
    let keys = crate::props::network_props()?.moderators;
    if keys.is_empty() {
        return invalid("This PeerCraft network has no moderator");
    }
    if action.data.base_address != Path::from(MODERATION_ANCHOR).path_entry_hash()?.into() {
        return invalid("Hides belong in the moderation list");
    }
    let Some(item) = action.data.target_address.clone().into_action_hash() else {
        return invalid("Only shops, listings, reviews and notes can be hidden");
    };
    let Some(tag) = moderation_tag(&action.data.tag) else {
        return invalid("A hide must carry the moderator's signature");
    };
    if tag.act != "hide" && tag.act != "show" {
        return invalid("A moderator can only hide or show again");
    }
    if tag.reason.len() > MAX_REASON_BYTES || tag.reason.contains(':') {
        return invalid("The reason must be a short topic");
    }
    if tag.at > action.timestamp().as_micros() + CLOCK_SLACK_MICROS {
        return invalid("A hide can't be dated in the future");
    }
    let text = moderation_text(&dna_info()?.hash, &item, &tag.act, &tag.reason, tag.at).into_bytes();
    for key in &keys {
        let Some(raw) = crate::props::decode_base64(key) else { continue };
        if raw.len() != 32 {
            continue;
        }
        if verify_signature_raw(AgentPubKey::from_raw_32(raw), tag.sig.clone(), text.clone())? {
            return Ok(ValidateCallbackResult::Valid);
        }
    }
    invalid("Only PeerCraft's moderator key can hide something")
}

pub fn validate_delete_link_moderation(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    invalid("Moderation history can't be removed; a newer signed \"show\" takes a hide back")
}
