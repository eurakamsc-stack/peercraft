//! Problem reports from buyers, and the always-on node's hidden-shop list.
use hdk::prelude::*;
use marketplace_integrity::*;

fn guest(msg: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(msg.to_string()))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ReportProblemInput {
    pub order_hash: ActionHash,
    pub reason: String,
    pub message: String,
}

/// Buyer: report a problem with one of my orders. The seller sees it in Sales,
/// and it is listed for PeerCraft's moderators.
#[hdk_extern]
pub fn report_problem(input: ReportProblemInput) -> ExternResult<Record> {
    let order_record = get(input.order_hash.clone(), GetOptions::default())?.ok_or(guest("Order not found"))?;
    let order: Order = order_record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Order has no entry"))?;
    let hash = create_entry(&EntryTypes::Report(Report {
        order_hash: input.order_hash.clone(),
        reason: input.reason,
        message: input.message.trim().to_string(),
    }))?;
    create_link(input.order_hash, hash.clone(), LinkTypes::OrderToReports, ())?;
    create_link(order.seller, hash.clone(), LinkTypes::AgentToReports, ())?;
    create_link(Path::from("all_reports").path_entry_hash()?, hash.clone(), LinkTypes::AllReports, ())?;
    get(hash, GetOptions::default())?.ok_or(guest("Could not read the new report"))
}

fn records(links: Vec<Link>) -> ExternResult<Vec<Record>> {
    let mut out = vec![];
    for link in links {
        if let Some(h) = link.target.into_action_hash() {
            if let Some(r) = get(h, GetOptions::default())? {
                out.push(r);
            }
        }
    }
    out.sort_by_key(|r| std::cmp::Reverse(r.action().timestamp()));
    Ok(out)
}

/// Reports filed for one order (buyer and seller both see them).
#[hdk_extern]
pub fn get_reports_for_order(order_hash: ActionHash) -> ExternResult<Vec<Record>> {
    records(get_links(LinkQuery::try_new(order_hash, LinkTypes::OrderToReports)?, GetStrategy::default())?)
}

/// Seller: reports buyers filed about my orders, newest first.
#[hdk_extern]
pub fn get_reports_about_me(_: ()) -> ExternResult<Vec<Record>> {
    let me = agent_info()?.agent_initial_pubkey;
    records(get_links(LinkQuery::try_new(me, LinkTypes::AgentToReports)?, GetStrategy::default())?)
}

/// Moderators: every report on the network, newest first.
#[hdk_extern]
pub fn list_all_reports(_: ()) -> ExternResult<Vec<Record>> {
    records(get_links(
        LinkQuery::try_new(Path::from("all_reports").path_entry_hash()?, LinkTypes::AllReports)?,
        GetStrategy::default(),
    )?)
}

/// Stores this agent has chosen to hide (used by the always-on node for its web shop window).
/// Shops this node hid, and everything a moderator hid for the whole network.
pub(crate) fn blocked() -> ExternResult<HashSet<ActionHash>> {
    let mut all = hidden_stores()?;
    all.extend(crate::catalogue::moderated()?);
    Ok(all)
}

pub(crate) fn hidden_stores() -> ExternResult<HashSet<ActionHash>> {
    let me = agent_info()?.agent_initial_pubkey;
    Ok(get_links(LinkQuery::try_new(me.clone(), LinkTypes::HiddenStores)?, GetStrategy::Local)?
        .into_iter()
        .filter(|l| l.author == me)
        .filter_map(|l| l.target.into_action_hash())
        .collect())
}

/// Node operator: hide a shop from this node's web shop window (after a confirmed problem).
/// Not exposed through the HTTP gateway.
#[hdk_extern]
pub fn hide_store(store_hash: ActionHash) -> ExternResult<()> {
    if !hidden_stores()?.contains(&store_hash) {
        create_link(agent_info()?.agent_initial_pubkey, store_hash, LinkTypes::HiddenStores, ())?;
    }
    Ok(())
}

/// Node operator: show a hidden shop again.
#[hdk_extern]
pub fn unhide_store(store_hash: ActionHash) -> ExternResult<()> {
    let me = agent_info()?.agent_initial_pubkey;
    for link in get_links(LinkQuery::try_new(me.clone(), LinkTypes::HiddenStores)?, GetStrategy::Local)? {
        if link.author == me && link.target.clone().into_action_hash().as_ref() == Some(&store_hash) {
            delete_link(link.create_link_hash, GetOptions::default())?;
        }
    }
    Ok(())
}
