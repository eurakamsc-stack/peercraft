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
    /// How many items (physical products only; 0 is read as 1).
    #[serde(default)]
    pub quantity: u32,
    /// Shipping price copied from the product (physical products only).
    #[serde(default)]
    pub shipping_hot: String,
    /// Delivery address, boxed so only the buyer and seller can read it.
    #[serde(default)]
    pub ship_to: Option<XSalsa20Poly1305EncryptedData>,
    /// "hot" (default when empty), "card" or "paypal".
    #[serde(default)]
    pub method: String,
    /// Card/PayPal price and shipping copied from the product, in the store's currency.
    #[serde(default)]
    pub price_fiat: String,
    #[serde(default)]
    pub shipping_fiat: String,
    #[serde(default)]
    pub currency: String,
    /// What the buyer tells the seller to find the payment (name or receipt number).
    #[serde(default)]
    pub pay_note: String,
    /// How to reach the buyer (e-mail), boxed so only the buyer and seller can read it.
    #[serde(default)]
    pub contact: Option<XSalsa20Poly1305EncryptedData>,
    /// Orders placed in a web browser through the always-on node: the hex
    /// BLAKE2b-256 hash of the buyer's secret order code. Empty for app orders.
    #[serde(default)]
    pub web_ref: String,
    /// The buyer's choice for each product option, in the product's option order.
    #[serde(default)]
    pub choices: Vec<String>,
}

impl Order {
    pub fn units(&self) -> u32 {
        self.quantity.max(1)
    }
    pub fn is_hot(&self) -> bool {
        self.method.is_empty() || self.method == METHOD_HOT
    }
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
    let (_store_record, store): (Record, crate::Store) = get_entry(product.store_hash.clone())?;
    if order.is_hot() {
        if !is_price(&product.price_hot) || order.price_hot != product.price_hot {
            return invalid("Order price must match the product price");
        }
        if !is_eth_address(&order.buyer_wallet) {
            return invalid("Buyer wallet must look like 0x followed by 40 hex characters");
        }
        if !is_tx_hash(&order.tx_hash) {
            return invalid("Payment transaction hash is not valid");
        }
        if !order.price_fiat.is_empty() || !order.shipping_fiat.is_empty() {
            return invalid("HOT orders have no card price");
        }
    } else {
        if order.method != METHOD_CARD && order.method != METHOD_PAYPAL {
            return invalid("Unknown payment method");
        }
        if !store.accepts(&order.method) {
            return invalid("This shop does not take that payment method");
        }
        if !is_fiat_price(&product.price_fiat) || order.price_fiat != product.price_fiat {
            return invalid("Order price must match the product price");
        }
        if order.currency != store.currency {
            return invalid("Order currency must match the shop currency");
        }
        if !order.price_hot.is_empty() || !order.buyer_wallet.is_empty() || !order.tx_hash.is_empty() || !order.shipping_hot.is_empty() {
            return invalid("Card and PayPal orders have no HOT payment details");
        }
        if char_len(&order.pay_note) > 300 {
            return invalid("Payment note is too long");
        }
    }
    if !order.web_ref.is_empty() && !is_web_ref(&order.web_ref) {
        return invalid("Web order reference is not valid");
    }
    if order.choices.len() != product.options.len()
        || !product.options.iter().zip(&order.choices).all(|(o, c)| o.values.contains(c))
    {
        return invalid("Choose one of the offered options for each product option");
    }
    if product.is_physical() {
        if order.units() > MAX_QUANTITY {
            return invalid("You can order at most 99 items at once");
        }
        if product.stock.map_or(false, |left| order.units() > left) {
            return invalid("Not enough items in stock");
        }
        if order.is_hot() && normalize_amount(&order.shipping_hot) != normalize_amount(&product.shipping_hot) {
            return invalid("Order shipping must match the product shipping price");
        }
        if !order.is_hot() && normalize_amount(&order.shipping_fiat) != normalize_amount(&product.shipping_fiat) {
            return invalid("Order shipping must match the product shipping price");
        }
        if order.ship_to.is_none() {
            return invalid("Physical orders need a delivery address");
        }
    } else if order.quantity > 1 || !order.shipping_hot.is_empty() || !order.shipping_fiat.is_empty() || order.ship_to.is_some() {
        return invalid("Digital orders have no quantity, shipping or address");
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
