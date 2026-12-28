//! A buyer's problem report about an order (for example: paid, nothing arrived).
//! It reaches the seller first, and PeerCraft can see all reports to act on
//! shops that do not respond. Reports are public on the network, so they must
//! not contain addresses or other private details.
use hdi::prelude::*;
use crate::rules::*;

pub const MAX_REPORT_CHARS: usize = 2_000;
pub const REPORT_REASONS: [&str; 4] = ["not_received", "not_as_described", "file_problem", "other"];

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Report {
    pub order_hash: ActionHash,
    /// One of REPORT_REASONS.
    pub reason: String,
    pub message: String,
}

pub fn validate_create_report(
    action: TypedAction<EntryCreationData>,
    report: Report,
) -> ExternResult<ValidateCallbackResult> {
    let (order_record, _order): (Record, crate::Order) = get_entry(report.order_hash.clone())?;
    if order_record.action().author() != action.author() {
        return invalid("Only the buyer of an order can report a problem with it");
    }
    if !REPORT_REASONS.contains(&report.reason.as_str()) {
        return invalid("Unknown report reason");
    }
    if report.message.trim().is_empty() || char_len(&report.message) > MAX_REPORT_CHARS {
        return invalid("Describe the problem in 1 to 2000 characters");
    }
    if crate::props::is_node(action.author())? {
        return Ok(ValidateCallbackResult::Valid);
    }
    crate::spam::rate_check(&action, crate::UnitEntryTypes::Report, crate::spam::MAX_REPORTS_PER_HOUR, "problem reports")
}

/// Links for reports and the node's own hidden-shop list: anyone may add them;
/// only their author may remove them. Readers decide whose links they trust.
pub fn validate_create_link_reports(
    _action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_own(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the author can remove this link");
    }
    Ok(ValidateCallbackResult::Valid)
}
