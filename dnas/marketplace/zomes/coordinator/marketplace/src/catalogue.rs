//! The network-wide lists of shops and listings (1.0): each list is cut into
//! `CATALOGUE_SHARDS` parts so no single computer holds every link, and items a moderator
//! hid (network settings) are left out everywhere.
use hdk::prelude::*;
use marketplace_integrity::*;
use marketplace_integrity::rules::{catalogue_anchor, catalogue_part, CATALOGUE_SHARDS};
pub use marketplace_integrity::rules::{ALL_PRODUCTS, ALL_STORES};
use std::collections::HashSet;

/// How many parts are asked for at once. A small computer answers 5 such questions at a time (Holochain's
/// own setting, `incoming_request_concurrency_limit`) and silently ignores the rest; asking for all
/// 16 parts together left a newly installed app waiting for answers that never came.
const AT_ONCE: u8 = 4;

/// Every link of a list, a few parts at a time; a part without an answer is soon asked for again.
pub fn list_links(list: &str, link_type: LinkTypes) -> ExternResult<Vec<Link>> {
    let hidden = moderated()?;
    let options = GetOptions::network().with_timeout_ms(8_000);
    let mut found = Vec::new();
    for first in (0..CATALOGUE_SHARDS).step_by(AT_ONCE as usize) {
        let mut tries = 0;
        found.extend(loop {
            let inputs = (first..(first + AT_ONCE).min(CATALOGUE_SHARDS))
                .map(|s| Ok(GetLinksInput::from_query(LinkQuery::try_new(catalogue_part(list, s)?, link_type)?, options.clone())))
                .collect::<ExternResult<Vec<_>>>()?;
            match HDK.with(|h| h.borrow().get_links(inputs)) {
                Ok(links) => break links,
                Err(e) if tries >= 4 => return Err(e),
                Err(_) => tries += 1,
            }
        });
    }
    Ok(found
        .into_iter()
        .flatten()
        .filter(|l| l.target.clone().into_action_hash().map_or(true, |h| !hidden.contains(&h)))
        .collect())
}

/// The links of the one part an item belongs to (to check or remove that item).
pub fn part_links(list: &str, item: &ActionHash, link_type: LinkTypes) -> ExternResult<Vec<Link>> {
    get_links(LinkQuery::try_new(catalogue_anchor(list, item)?, link_type)?, GetStrategy::default())
}

/// Adds an item to its part of a list, once.
pub fn add(list: &str, item: &ActionHash, link_type: LinkTypes) -> ExternResult<()> {
    let listed = part_links(list, item, link_type)?
        .into_iter()
        .any(|l| l.target.into_action_hash().as_ref() == Some(item));
    if !listed {
        create_link(catalogue_anchor(list, item)?, item.clone(), link_type, ())?;
    }
    Ok(())
}

/// Removes my links to an item from its part of a list.
pub fn remove(list: &str, item: &ActionHash, link_type: LinkTypes) -> ExternResult<()> {
    for link in part_links(list, item, link_type)? {
        if link.target.into_action_hash().as_ref() == Some(item) {
            delete_link(link.create_link_hash, GetOptions::default())?;
        }
    }
    Ok(())
}

/// Whether an item is in its list (and not hidden by a moderator).
pub fn is_listed(list: &str, item: &ActionHash, link_type: LinkTypes) -> ExternResult<bool> {
    let listed = part_links(list, item, link_type)?
        .into_iter()
        .any(|l| l.target.into_action_hash().as_ref() == Some(item));
    Ok(listed && !moderated()?.contains(item))
}

/// Every moderation link, decoded (the network only accepts ones the moderator key signed).
fn moderation_links() -> ExternResult<Vec<(ActionHash, ModerationTag, Link)>> {
    Ok(get_links(
        LinkQuery::try_new(Path::from(MODERATION_ANCHOR).path_entry_hash()?, LinkTypes::Moderation)?,
        GetStrategy::default(),
    )?
    .into_iter()
    .filter_map(|l| Some((l.target.clone().into_action_hash()?, moderation_tag(&l.tag)?, l)))
    .collect())
}

/// For each item, the newest signed word ("hide" or "show"); only hidden items are returned.
fn current_hides() -> ExternResult<Vec<HiddenItem>> {
    let mut newest: std::collections::HashMap<ActionHash, (ModerationTag, Link)> = Default::default();
    for (item, tag, link) in moderation_links()? {
        let newer = newest.get(&item).map_or(true, |(t, _)| (tag.at, tag.act == "show") > (t.at, t.act == "show"));
        if newer {
            newest.insert(item, (tag, link));
        }
    }
    let mut out: Vec<HiddenItem> = newest
        .into_iter()
        .filter(|(_, (t, _))| t.act == "hide")
        .map(|(item, (t, l))| HiddenItem { item, reason: t.reason, by: l.author, time: t.at })
        .collect();
    out.sort_by(|a, b| b.time.cmp(&a.time));
    Ok(out)
}

/// What the moderator hid and has not shown again.
pub fn moderated() -> ExternResult<HashSet<ActionHash>> {
    Ok(current_hides()?.into_iter().map(|h| h.item).collect())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct HiddenItem {
    pub item: ActionHash,
    /// Short topic, like "child" or "sale".
    pub reason: String,
    /// Who published the signed hide (the website node or an app; not the moderator).
    pub by: AgentPubKey,
    /// When the moderator signed it, microseconds since 1970.
    pub time: i64,
}

/// Everything the moderator hid, newest first (for apps and the website to leave out).
#[hdk_extern]
pub fn get_moderated(_: ()) -> ExternResult<Vec<HiddenItem>> {
    current_hides()
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModerationTextInput {
    pub item: ActionHash,
    /// "hide" or "show".
    pub act: String,
    pub reason: String,
    /// Microseconds since 1970.
    pub at: i64,
}

/// The exact text the moderator key must sign for this network (the key tool can also build it
/// itself from the network code).
#[hdk_extern]
pub fn web_moderation_text(input: ModerationTextInput) -> ExternResult<String> {
    Ok(moderation_text(&dna_info()?.hash, &input.item, &input.act, &input.reason, input.at))
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModerateInput {
    /// First version of a shop or listing, or a review or note, as text ("uhCkk...").
    pub item: String,
    /// "hide" or "show".
    pub act: String,
    pub reason: String,
    /// When it was signed, microseconds since 1970.
    pub at: i64,
    /// The moderator key's signature of `web_moderation_text`, as base64 text (what the key tool
    /// gives, so it can travel as JSON through the website gateway).
    pub sig: String,
}

/// Publishes a hide (or a "show again") that the moderator signed away from the network. Anyone may
/// call it, the website node included: without the key's signature the network refuses it.
#[hdk_extern]
pub fn web_moderate(input: ModerateInput) -> ExternResult<()> {
    let sig: [u8; 64] = marketplace_integrity::props::decode_base64(&input.sig)
        .and_then(|b| b.try_into().ok())
        .ok_or(wasm_error!(WasmErrorInner::Guest("The signature is not valid text".into())))?;
    let item = ActionHash::try_from(input.item.clone())
        .map_err(|_| wasm_error!(WasmErrorInner::Guest("Unknown item".into())))?;
    let tag = ModerationTag { act: input.act, reason: input.reason, at: input.at, sig: Signature::from(sig) };
    if moderation_links()?.iter().any(|(i, t, _)| i == &item && t == &tag) {
        return Ok(());
    }
    let bytes = SerializedBytes::try_from(tag).map_err(|e| wasm_error!(e))?;
    create_link(
        Path::from(MODERATION_ANCHOR).path_entry_hash()?,
        item,
        LinkTypes::Moderation,
        LinkTag::new(bytes.bytes().to_vec()),
    )?;
    Ok(())
}
