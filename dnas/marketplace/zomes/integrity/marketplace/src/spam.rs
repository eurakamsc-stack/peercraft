//! Network rule (1.0): one person cannot flood the network with orders or messages.
//!
//! Real sales are never blocked (see peercraft-order-limits): the limits are far above what a
//! person does by hand. One basket checkout makes one order per item (at most 50), so 120 orders
//! in an hour is more than two full baskets. The website node, which places the orders of every
//! website buyer, is left out when its key is named in the network settings (props.rs).
//!
//! The rule reads the author's own recent actions (agent activity), which every validator can
//! fetch and which always gives the same answer, so all computers agree.
use hdi::prelude::*;
use crate::rules::invalid;

/// Orders one person may place in one hour.
pub const MAX_ORDERS_PER_HOUR: usize = 120;
/// Messages one person may send in one hour.
pub const MAX_MESSAGES_PER_HOUR: usize = 300;
/// Problem reports one person may send in one hour.
pub const MAX_REPORTS_PER_HOUR: usize = 30;
/// How far back the rule looks, in actions (an order is about four actions: entry and links).
const LOOKBACK: u32 = 1_500;
const HOUR_MICROS: i64 = 3_600_000_000;

/// Refuses the action when its author already made `limit` entries of the same kind in the
/// hour before it.
pub fn rate_check(
    action: &TypedAction<EntryCreationData>,
    kind: crate::UnitEntryTypes,
    limit: usize,
    what: &str,
) -> ExternResult<ValidateCallbackResult> {
    // Only new entries count; updates and the first actions of a chain pass.
    let EntryCreationData::Create(_) = &action.data else {
        return Ok(ValidateCallbackResult::Valid);
    };
    let Some(prev) = action.prev_action().cloned() else {
        return Ok(ValidateCallbackResult::Valid);
    };
    let def = ScopedEntryDefIndex::try_from(kind)?;
    let since = action.timestamp().as_micros() - HOUR_MICROS;
    let activity = must_get_agent_activity(action.author().clone(), ChainFilter::take(prev, LOOKBACK))?;
    let mut count = 0;
    for a in activity {
        let act = &a.action.hashed.content;
        if act.timestamp().as_micros() < since {
            continue;
        }
        let same = matches!(act.data, ActionData::Create(_))
            && matches!(act.entry_type(), Some(EntryType::App(d)) if d.zome_index == def.zome_index && d.entry_index == def.zome_type);
        if same {
            count += 1;
            if count >= limit {
                return invalid(&format!("Too many {what} from one person in one hour"));
            }
        }
    }
    Ok(ValidateCallbackResult::Valid)
}
