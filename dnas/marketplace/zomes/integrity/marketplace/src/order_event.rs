//! What the seller did with an order after it was placed: cancelled it or paid money back.
//! The money itself moves on the seller's Stripe or PayPal page; this only tells the buyer
//! and keeps the shop's numbers right. Public on the network, so it holds no private text.
use hdi::prelude::*;
use crate::rules::*;

pub const EVENT_CANCELLED: &str = "cancelled";
pub const EVENT_REFUNDED: &str = "refunded";

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct OrderEvent {
    pub order_hash: ActionHash,
    /// "cancelled" or "refunded".
    pub kind: String,
    /// Refunds: how much was paid back, in the order's currency.
    #[serde(default)]
    pub amount: String,
}

pub fn validate_create_order_event(
    action: TypedAction<EntryCreationData>,
    event: OrderEvent,
) -> ExternResult<ValidateCallbackResult> {
    let (_, order): (Record, crate::Order) = get_entry(event.order_hash.clone())?;
    if action.author() != &order.seller {
        return invalid("Only the seller can cancel or refund an order");
    }
    match event.kind.as_str() {
        EVENT_CANCELLED if event.amount.is_empty() => Ok(ValidateCallbackResult::Valid),
        EVENT_CANCELLED => invalid("Note the money paid back as a refund"),
        EVENT_REFUNDED if order.is_hot() => {
            if !is_price(&event.amount) {
                return invalid("Write how much you paid back");
            }
            Ok(ValidateCallbackResult::Valid)
        }
        EVENT_REFUNDED => {
            if !is_fiat_price(&event.amount) {
                return invalid("Write how much you paid back");
            }
            // A sales tax may have been added on the payment page, so allow a third on top.
            let most = order.total_cents() + order.total_cents() / 3;
            if cents(&event.amount).map_or(true, |c| c > most) {
                return invalid("You can't pay back more than the order cost");
            }
            Ok(ValidateCallbackResult::Valid)
        }
        _ => invalid("Unknown order event"),
    }
}

pub fn validate_create_link_order_to_events(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, event): (Record, OrderEvent) = get_entry(hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(event.order_hash) {
        return invalid("This belongs to another order");
    }
    Ok(ValidateCallbackResult::Valid)
}
