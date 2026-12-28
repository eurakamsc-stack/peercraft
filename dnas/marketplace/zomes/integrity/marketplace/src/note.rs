//! Room for later: a short public text that anyone can attach to a shop, a listing, an
//! order, a review or a person. New app features can use new kinds of notes, or the `more`
//! field of shops, listings and orders, without changing these rules (which would move
//! everyone to a new network).
use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Note {
    /// The first version of what the note is about; None means the author.
    #[serde(default)]
    pub about: Option<ActionHash>,
    /// What the note is for, like "collection": lowercase letters, digits and dashes.
    pub kind: String,
    pub body: String,
}

pub fn validate_create_note(note: Note) -> ExternResult<ValidateCallbackResult> {
    let kind_ok = (1..=40).contains(&note.kind.len())
        && note.kind.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !kind_ok {
        return invalid("Unknown kind of note");
    }
    if note.body.len() > MAX_NOTE_BYTES {
        return invalid("This note is too long");
    }
    // Notes are public: the same network rule as listings.
    crate::banned::check_texts(&[&note.body])
}

/// Notes hang under what they are about, or under their author.
pub fn validate_create_link_notes(action: TypedAction<CreateLinkData>) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, note): (Record, Note) = get_entry(hash)?;
    let base = action.data.base_address.clone();
    let right = match note.about {
        Some(about) => base.into_action_hash() == Some(about),
        None => base.into_agent_pub_key().as_ref() == Some(action.author()),
    };
    if !right {
        return invalid("This note belongs somewhere else");
    }
    Ok(ValidateCallbackResult::Valid)
}
