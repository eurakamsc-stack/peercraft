//! Private buyer–seller messages. Only the two people in a conversation can read them.
use hdk::prelude::*;
use marketplace_integrity::*;

const MAX_MESSAGE_CHARS: usize = 2_000;

fn guest(msg: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(msg.to_string()))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct SendMessageInput {
    pub to: AgentPubKey,
    pub about: Option<ActionHash>,
    pub text: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct PlainMessage {
    pub hash: ActionHash,
    pub from: AgentPubKey,
    pub to: AgentPubKey,
    pub about: Option<ActionHash>,
    pub text: String,
    /// Microseconds since 1970.
    pub time: i64,
}

#[hdk_extern]
pub fn send_message(input: SendMessageInput) -> ExternResult<ActionHash> {
    let text = input.text.trim().to_string();
    if text.is_empty() || text.chars().count() > MAX_MESSAGE_CHARS {
        return Err(guest("Write 1 to 2000 characters"));
    }
    let me = agent_info()?.agent_initial_pubkey;
    if me == input.to {
        return Err(guest("You cannot send a message to yourself"));
    }
    let body = ed_25519_x_salsa20_poly1305_encrypt(me.clone(), input.to.clone(), text.into_bytes().into())?;
    let hash = create_entry(&EntryTypes::Message(Message { to: input.to.clone(), about: input.about, body }))?;
    create_link(me, hash.clone(), LinkTypes::AgentToMessages, ())?;
    create_link(input.to.clone(), hash.clone(), LinkTypes::AgentToMessages, ())?;
    crate::notify::notify(input.to, "message", hash.clone());
    Ok(hash)
}

/// Every message I sent or received, oldest first, decrypted.
#[hdk_extern]
pub fn get_my_messages(_: ()) -> ExternResult<Vec<PlainMessage>> {
    let me = agent_info()?.agent_initial_pubkey;
    let links = get_links(LinkQuery::try_new(me.clone(), LinkTypes::AgentToMessages)?, GetStrategy::default())?;
    let mut seen = std::collections::HashSet::new();
    let mut out = vec![];
    for link in links {
        let Some(h) = link.target.into_action_hash() else { continue };
        if !seen.insert(h.clone()) {
            continue;
        }
        let Some(record) = get(h.clone(), GetOptions::default())? else { continue };
        let Ok(Some(msg)) = record.entry().to_app_option::<Message>() else { continue };
        let from = record.action().author().clone();
        let other = if from == me { msg.to.clone() } else if msg.to == me { from.clone() } else { continue };
        let Ok(bytes) = ed_25519_x_salsa20_poly1305_decrypt(me.clone(), other, msg.body) else { continue };
        let Ok(text) = String::from_utf8(bytes.as_ref().to_vec()) else { continue };
        out.push(PlainMessage {
            hash: h,
            from,
            to: msg.to,
            about: msg.about,
            text,
            time: record.action().timestamp().as_micros(),
        });
    }
    out.sort_by_key(|m| m.time);
    Ok(out)
}
