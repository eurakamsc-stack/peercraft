//! The network-wide lists of shops and listings (1.0): each list is cut into
//! `CATALOGUE_SHARDS` parts so no single computer holds every link, and items a moderator
//! hid (network settings) are left out everywhere.
use hdk::prelude::*;
use marketplace_integrity::*;
use marketplace_integrity::rules::{catalogue_anchor, catalogue_part, CATALOGUE_SHARDS};
pub use marketplace_integrity::rules::{ALL_PRODUCTS, ALL_STORES};
use std::collections::HashSet;

/// Every link of a list, all parts fetched in one call.
pub fn list_links(list: &str, link_type: LinkTypes) -> ExternResult<Vec<Link>> {
    let inputs = (0..CATALOGUE_SHARDS)
        .map(|s| Ok(GetLinksInput::from_query(LinkQuery::try_new(catalogue_part(list, s)?, link_type)?, GetStrategy::default())))
        .collect::<ExternResult<Vec<_>>>()?;
    let hidden = moderated()?;
    Ok(HDK
        .with(|h| h.borrow().get_links(inputs))?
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

/// What a moderator hid (only moderators can make these links: the network checks it).
pub fn moderated() -> ExternResult<HashSet<ActionHash>> {
    Ok(get_links(
        LinkQuery::try_new(Path::from(MODERATION_ANCHOR).path_entry_hash()?, LinkTypes::Moderation)?,
        GetStrategy::default(),
    )?
    .into_iter()
    .filter_map(|l| l.target.into_action_hash())
    .collect())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct HiddenItem {
    pub item: ActionHash,
    /// Short topic, like "child" or "sale".
    pub reason: String,
    pub by: AgentPubKey,
    /// Microseconds since 1970.
    pub time: i64,
}

/// Everything hidden by a moderator, newest first (for apps and the website to leave out).
#[hdk_extern]
pub fn get_moderated(_: ()) -> ExternResult<Vec<HiddenItem>> {
    let mut out: Vec<HiddenItem> = get_links(
        LinkQuery::try_new(Path::from(MODERATION_ANCHOR).path_entry_hash()?, LinkTypes::Moderation)?,
        GetStrategy::default(),
    )?
    .into_iter()
    .filter_map(|l| {
        Some(HiddenItem {
            item: l.target.into_action_hash()?,
            reason: String::from_utf8(l.tag.0).unwrap_or_default(),
            by: l.author,
            time: l.timestamp.as_micros(),
        })
    })
    .collect();
    out.sort_by(|a, b| b.time.cmp(&a.time));
    Ok(out)
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModerateInput {
    /// First version of a shop or listing, or a review or note.
    pub item: ActionHash,
    pub reason: String,
}

/// Moderator only (the network refuses it from anyone else): hide an item for everyone.
#[hdk_extern]
pub fn moderate_hide(input: ModerateInput) -> ExternResult<()> {
    if catalogue_hidden(&input.item)? {
        return Ok(());
    }
    let reason: String = input.reason.chars().take(60).collect();
    create_link(
        Path::from(MODERATION_ANCHOR).path_entry_hash()?,
        input.item,
        LinkTypes::Moderation,
        LinkTag::new(reason.into_bytes()),
    )?;
    Ok(())
}

/// Moderator only: take every hide of an item back.
#[hdk_extern]
pub fn moderate_unhide(item: ActionHash) -> ExternResult<()> {
    for link in get_links(
        LinkQuery::try_new(Path::from(MODERATION_ANCHOR).path_entry_hash()?, LinkTypes::Moderation)?,
        GetStrategy::default(),
    )? {
        if link.target.clone().into_action_hash().as_ref() == Some(&item) {
            delete_link(link.create_link_hash, GetOptions::default())?;
        }
    }
    Ok(())
}

fn catalogue_hidden(item: &ActionHash) -> ExternResult<bool> {
    Ok(moderated()?.contains(item))
}
