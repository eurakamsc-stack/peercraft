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
    /// The shop revision the buyer saw (payment ways, currency, discount codes).
    /// None means the shop as first created.
    #[serde(default)]
    pub store_rev: Option<ActionHash>,
    /// Discount code the buyer entered, and its percent off the item price.
    #[serde(default)]
    pub discount_code: String,
    #[serde(default)]
    pub discount_percent: u8,
    /// Shop-wide sale percent in force when the order was placed.
    #[serde(default)]
    pub sale_percent: u8,
    /// Which personalization boxes the buyer filled in, in the product's order. This is
    /// public (the price depends on it); what they wrote is in `details`.
    #[serde(default)]
    pub answered: Vec<bool>,
    /// The answers and the keys of the buyer's files, sealed so that only the buyer
    /// and the seller can read them.
    #[serde(default)]
    pub details: Option<Sealed>,
    /// Country the item is shipped to (two letters, physical non-pickup card/PayPal orders):
    /// the shipping price depends on it. The full address stays boxed in `ship_to`.
    #[serde(default)]
    pub ship_country: String,
    /// One checkout can make several orders (one per item). They share this id,
    /// and carry the number of items and the items total (shop currency) bought
    /// from this shop in that checkout: the seller can check minimums and offers.
    #[serde(default)]
    pub basket: String,
    #[serde(default)]
    pub basket_items: u32,
    #[serde(default)]
    pub basket_total: String,
    /// "Buy more, save more" percent off the item price (instead of a code).
    #[serde(default)]
    pub bundle_percent: u8,
    /// This order's part of an amount-off code ("" = none). A basket's parts add up to the amount.
    #[serde(default)]
    pub discount_amount: String,
    /// First versions of the products in the basket, for "buy these together" sets.
    #[serde(default)]
    pub basket_products: Vec<ActionHash>,
    /// Name of the faster shipping the buyer chose ("" = standard) and what it adds.
    #[serde(default)]
    pub ship_upgrade: String,
    #[serde(default)]
    pub ship_upgrade_fiat: String,
    /// The buyer asked for gift wrapping (once per basket), at the shop's price.
    #[serde(default)]
    pub gift_wrap: bool,
    #[serde(default)]
    pub gift_wrap_fiat: String,
    /// Room for later features (JSON text the app and website agree on); no price rule reads it.
    #[serde(default)]
    pub more: String,
}

/// Text encrypted in the zome with a one-use key that is boxed for the other person.
/// (Only the small key goes through the keystore, whose requests are capped near 8 KiB.)
#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Sealed {
    pub wrapped_key: XSalsa20Poly1305EncryptedData,
    #[serde(with = "serde_bytes")]
    pub nonce: Vec<u8>,
    #[serde(with = "serde_bytes")]
    pub ciphertext: Vec<u8>,
}

impl Order {
    pub fn units(&self) -> u32 {
        self.quantity.max(1)
    }
    /// Card, PayPal and pickup: price of the items before any discount, in cents.
    pub fn items_cents(&self) -> u64 {
        cents(&self.price_fiat).unwrap_or(0).saturating_mul(self.units() as u64)
    }
    /// Card, PayPal and pickup: everything the buyer pays for this order, in cents.
    pub fn total_cents(&self) -> u64 {
        let c = |s: &str| cents(s).unwrap_or(0);
        let sale = percent_off(self.items_cents(), self.sale_percent);
        percent_off(sale, self.discount_percent.max(self.bundle_percent))
            .saturating_sub(c(&self.discount_amount))
            + c(&self.shipping_fiat) + c(&self.ship_upgrade_fiat) + c(&self.gift_wrap_fiat)
    }
    pub fn is_hot(&self) -> bool {
        self.method.is_empty() || self.method == METHOD_HOT
    }
    pub fn is_pickup(&self) -> bool {
        self.method == METHOD_CASH
    }
}

/// The first version of a product, given any of its revisions.
fn first_version(hash: ActionHash) -> ExternResult<ActionHash> {
    let mut hash = hash;
    for _ in 0..200 {
        match &must_get_action(hash.clone())?.action().data {
            ActionData::Update(u) => hash = u.original_action_address.clone(),
            _ => break,
        }
    }
    Ok(hash)
}

/// The shop revision an order names: the shop the product belongs to, or one
/// of that shop's later revisions by the same seller.
fn order_store(order: &Order, product: &crate::Product) -> ExternResult<Result<crate::Store, String>> {
    let Some(rev) = order.store_rev.clone() else {
        let (_, store): (Record, crate::Store) = get_entry(product.store_hash.clone())?;
        return Ok(Ok(store));
    };
    let (record, store): (Record, crate::Store) = get_entry(rev.clone())?;
    if record.action().author() != &order.seller {
        return Ok(Err("The shop belongs to someone else".into()));
    }
    let mut hash = rev;
    for _ in 0..200 {
        if hash == product.store_hash {
            return Ok(Ok(store));
        }
        match &must_get_action(hash.clone())?.action().data {
            ActionData::Update(u) => hash = u.original_action_address.clone(),
            _ => break,
        }
    }
    Ok(Err("The shop revision is not this product's shop".into()))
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
    // Network rules (1.0): when the website node is named in the network settings, only it
    // places website orders; and one person cannot place hundreds of orders in an hour.
    let node = crate::props::is_node(action.author())?;
    if !order.web_ref.is_empty() && !node && crate::props::nodes_named()? {
        return invalid("Website orders are placed by PeerCraft's website node");
    }
    if !node && order.web_ref.is_empty() {
        match crate::spam::rate_check(&action, crate::UnitEntryTypes::Order, crate::spam::MAX_ORDERS_PER_HOUR, "orders")? {
            ValidateCallbackResult::Valid => {}
            other => return Ok(other),
        }
    }
    let store = match order_store(&order, &product)? {
        Ok(store) => store,
        Err(e) => return invalid(&e),
    };
    if order.more.len() > MAX_MORE_BYTES {
        return invalid("The order holds too much extra information");
    }
    if store.vacation {
        return invalid("This shop is on vacation and takes no orders right now");
    }
    if order.answered.len() != product.boxes() {
        return invalid("Answer each personalization box of this item");
    }
    let required = std::iter::once(product.personalization_required).chain(product.extra_personalization.iter().map(|f| f.required));
    if required.zip(&order.answered).any(|(required, answered)| required && !answered) {
        return invalid("This item needs your personalization");
    }
    match &order.details {
        None if order.answered.contains(&true) => return invalid("The personalization is missing"),
        Some(_) if !order.answered.contains(&true) => return invalid("This item has no personalization"),
        Some(d) if d.nonce.len() != 24 || d.ciphertext.len() > MAX_DETAILS_BYTES + 16 => {
            return invalid("Personalization is too long");
        }
        _ => {}
    }
    if char_len(&order.basket) > 64 || order.basket_items > 10_000 || cents(&order.basket_total).is_none() {
        return invalid("Basket details are not valid");
    }
    if order.basket_products.len() > MAX_BASKET_ITEMS {
        return invalid("Basket details are not valid");
    }
    if order.is_hot() {
        if !order.discount_amount.is_empty() || !order.ship_upgrade.is_empty() || !order.ship_upgrade_fiat.is_empty()
            || order.gift_wrap || !order.gift_wrap_fiat.is_empty()
        {
            return invalid("Discounts, faster shipping and gift wrap work with card, PayPal and pickup payments");
        }
        if !is_price(&product.price_hot) || order.price_hot != product.price_hot {
            return invalid("Order price must match the product price");
        }
        if product.personalization_cents(&order.answered) != Some(0) {
            return invalid("Paid personalization works with card, PayPal and pickup payments");
        }
        if !product.option_prices.is_empty() && product.fiat_price_for(&order.choices).is_empty() {
            return invalid("This combination is not sold");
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
        if !order.discount_code.is_empty() || order.discount_percent != 0 || order.sale_percent != 0 || order.bundle_percent != 0 {
            return invalid("Discount codes and sales work with card, PayPal and pickup payments");
        }
    } else {
        if order.method != METHOD_CARD && order.method != METHOD_PAYPAL && order.method != METHOD_CASH {
            return invalid("Unknown payment method");
        }
        if !store.accepts(&order.method) {
            return invalid("This shop does not take that payment method");
        }
        if !is_fiat_price(&order.price_fiat) || order.price_fiat != product.order_price(&order.choices, &order.answered) {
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
        let now = action.timestamp().as_micros();
        // The basket covers at least this order's items.
        let units = if product.is_physical() { order.units() } else { 1 };
        let own = order.items_cents();
        let (items, total) = (order.basket_items.max(units), cents(&order.basket_total).unwrap_or(0).max(own));
        if order.bundle_percent != 0 {
            if !order.discount_code.is_empty() {
                return invalid("Use either a discount code or a buy-more offer");
            }
            let set = if store.sets.is_empty() { 0 } else { store.set_for(&first_version(order.product_hash.clone())?, &order.basket_products) };
            if store.bundle_for(items, total).max(set) != order.bundle_percent {
                return invalid("This buy-more offer does not apply to this basket");
            }
        }
        let mut free_shipping = store.ships_free(total, &order.ship_country);
        let off = cents(&order.discount_amount);
        if order.discount_code.is_empty() {
            if order.discount_percent != 0 || off != Some(0) {
                return invalid("A discount needs a code");
            }
        } else {
            let Some(code) = store.code(&order.discount_code).filter(|d| d.percent == order.discount_percent) else {
                return invalid("This discount code is not valid for this shop");
            };
            if !code.is_on(now) {
                return invalid("This discount code does not work today");
            }
            if cents(&code.min_total).map_or(true, |m| total < m) {
                return invalid("The basket is too small for this discount code");
            }
            let (low, high) = code.share(own, total);
            if !off.map_or(false, |c| c >= low && c <= high) {
                return invalid("The amount off does not match the discount code");
            }
            free_shipping |= code.free_shipping;
        }
        if order.gift_wrap {
            if store.gift_wrap_price.is_empty() || !product.is_physical() {
                return invalid("This item can't be gift wrapped");
            }
            if order.gift_wrap_fiat.is_empty() || cents(&order.gift_wrap_fiat) != cents(&store.gift_wrap_price) {
                return invalid("The gift wrap price must match the shop's price");
            }
        } else if !order.gift_wrap_fiat.is_empty() {
            return invalid("The gift wrap price must match the shop's price");
        }
        if product.is_physical() && !order.is_pickup() {
            let expected = if free_shipping { Some(0) } else { product.shipping_cents(&order.ship_country, order.units()) };
            if expected.is_none() || cents(&order.shipping_fiat) != expected {
                return invalid("Order shipping must match the product shipping price");
            }
            if order.ship_upgrade.is_empty() {
                if !order.ship_upgrade_fiat.is_empty() {
                    return invalid("Choose a faster shipping");
                }
            } else {
                let Some(up) = store.upgrade(&order.ship_upgrade, &order.ship_country) else {
                    return invalid("This shop doesn't offer that shipping");
                };
                let (first, extra) = (cents(&up.price).unwrap_or(0), cents(&up.extra).unwrap_or(0));
                // The first item pays the full price once per basket; the others pay the extra price.
                let paid = cents(&order.ship_upgrade_fiat);
                let rest = extra * (units as u64 - 1);
                if paid != Some(first + rest) && (order.basket.is_empty() || paid != Some(extra + rest)) {
                    return invalid("The faster shipping price must match the shop's price");
                }
            }
        } else if !order.ship_upgrade.is_empty() || !order.ship_upgrade_fiat.is_empty() {
            return invalid("Only shipped items have faster shipping");
        }
        if !store.min_order.is_empty() && cents(&store.min_order).map_or(false, |m| total < m) {
            return invalid("This shop has a minimum order amount");
        }
        if order.sale_percent != store.sale_at(now, &order.ship_country) {
            return invalid("The sale percent does not match the shop's sale");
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
        if product.stock_for(&order.choices).map_or(false, |left| order.units() > left) {
            return invalid("Not enough items in stock");
        }
        if order.is_pickup() {
            if !order.shipping_fiat.is_empty() || order.ship_to.is_some() || !order.ship_country.is_empty() {
                return invalid("Pickup orders have no shipping or address");
            }
        } else {
            if order.is_hot() && normalize_amount(&order.shipping_hot) != normalize_amount(&product.shipping_hot) {
                return invalid("Order shipping must match the product shipping price");
            }
            if !order.is_hot() {
                // The country may be left out only when the item has one price for everywhere.
                let needs_country = !product.ship_rates.is_empty() || !product.ships_to.is_empty()
                    || !store.sale_countries.is_empty() || !store.free_ship_countries.is_empty();
                if (needs_country || !order.ship_country.is_empty()) && !is_country(&order.ship_country) {
                    return invalid("Choose the country the item is shipped to");
                }
                if !product.ships_to.is_empty() && !product.ships_to.contains(&order.ship_country) {
                    return invalid("This item doesn't ship to that country");
                }
            }
            if order.ship_to.is_none() {
                return invalid("Physical orders need a delivery address");
            }
        }
    } else if order.is_pickup() {
        return invalid("Pickup is for handmade items, not digital files");
    } else if order.quantity > 1 || !order.shipping_hot.is_empty() || !order.shipping_fiat.is_empty() || order.ship_to.is_some() || !order.ship_country.is_empty() {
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
