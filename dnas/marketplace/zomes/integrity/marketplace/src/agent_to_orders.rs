use hdi::prelude::*;
use crate::rules::*;

pub fn validate_create_link_agent_to_orders(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let order_hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, order): (Record, crate::Order) = get_entry(order_hash)?;
    if action.data.base_address.clone().into_agent_pub_key() != Some(order.seller) {
        return invalid("Sales links must start from the order's seller");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_agent_to_orders(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "AgentToOrders links cannot be deleted".to_string(),
    ))
}
