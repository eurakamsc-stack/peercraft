//! A private note between a buyer and a seller. The text is boxed with the
//! sender's and the recipient's keys, so only those two can read it.
use hdi::prelude::*;
use crate::rules::*;

/// Encrypted size limit (a ~2000-character message plus box overhead).
pub const MAX_MESSAGE_BYTES: usize = 8_400;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Message {
    pub to: AgentPubKey,
    /// The product or order this message is about, if any.
    pub about: Option<ActionHash>,
    pub body: XSalsa20Poly1305EncryptedData,
}

pub fn validate_create_message(
    action: TypedAction<EntryCreationData>,
    message: Message,
) -> ExternResult<ValidateCallbackResult> {
    if &message.to == action.author() {
        return invalid("You cannot send a message to yourself");
    }
    if message.body.as_encrypted_data_ref().len() > MAX_MESSAGE_BYTES {
        return invalid("Message is too long");
    }
    if crate::props::is_node(action.author())? {
        return Ok(ValidateCallbackResult::Valid);
    }
    crate::spam::rate_check(&action, crate::UnitEntryTypes::Message, crate::spam::MAX_MESSAGES_PER_HOUR, "messages")
}

/// Inbox links: from the sender or the recipient to a message by the link's author.
pub fn validate_create_link_message(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    let Some(target) = action.data.target_address.clone().into_action_hash() else {
        return invalid("Message links must point to a message");
    };
    let (record, message): (Record, Message) = get_entry(target)?;
    if record.action().author() != action.author() {
        return invalid("Only the sender can link a message");
    }
    let base = action.data.base_address.clone().into_agent_pub_key();
    if base.as_ref() != Some(action.author()) && base.as_ref() != Some(&message.to) {
        return invalid("Message links belong to the sender or the recipient");
    }
    Ok(ValidateCallbackResult::Valid)
}
