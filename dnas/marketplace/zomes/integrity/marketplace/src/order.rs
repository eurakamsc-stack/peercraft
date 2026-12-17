use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Order {
    pub product_hash: ActionHash,
    pub seller: AgentPubKey,
    pub price_hot: String,
    pub buyer_wallet: String,
    pub tx_hash: String,
}

pub fn validate_create_order(
    action: TypedAction<EntryCreationData>,
    order: Order,
) -> ExternResult<ValidateCallbackResult> {
    let (product_record, product): (Record, crate::Product) =
        get_entry(order.product_hash.clone())?;
    if product_record.action().author() != &order.seller {
        return invalid("Order seller must be the product's seller");
    }
    if action.author() == &order.seller {
        return invalid("You cannot buy your own product");
    }
    if order.price_hot != product.price_hot {
        return invalid("Order price must match the product price");
    }
    if !is_eth_address(&order.buyer_wallet) {
        return invalid("Buyer wallet must look like 0x followed by 40 hex characters");
    }
    if !is_tx_hash(&order.tx_hash) {
        return invalid("Payment transaction hash is not valid");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_order(
    _action: TypedAction<UpdateData>,
    _order: Order,
    _original_action: TypedAction<EntryCreationData>,
    _original_order: Order,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "Orders cannot be updated".to_string(),
    ))
}

pub fn validate_delete_order(
    _action: TypedAction<DeleteData>,
    _original_action: TypedAction<EntryCreationData>,
    _original_order: Order,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "Orders cannot be deleted".to_string(),
    ))
}

pub fn validate_create_link_product_to_orders(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let order_hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, order): (Record, crate::Order) = get_entry(order_hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(order.product_hash) {
        return invalid("Order is for another product");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_product_to_orders(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "ProductToOrders links cannot be deleted".to_string(),
    ))
}

pub fn validate_create_link_my_orders(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    if action.data.base_address.clone().into_agent_pub_key().as_ref() != Some(action.author()) {
        return invalid("My orders links must start from your own key");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_my_orders(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    invalid("Order history cannot be removed")
}
