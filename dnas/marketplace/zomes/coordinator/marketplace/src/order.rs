use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn create_order(mut order: Order) -> ExternResult<Record> {
    // Check the order against the shop as it is now (payment ways, discount codes, sale).
    let product: Option<Product> = get(order.product_hash.clone(), GetOptions::default())?
        .and_then(|r| r.entry().to_app_option().ok().flatten());
    if let Some(product) = product {
        if let Some(latest) = crate::store::get_latest_store(product.store_hash.clone())? {
            if order.store_rev.is_none() {
                order.store_rev = Some(latest.action_address().clone());
            }
            let store: Option<Store> = latest.entry().to_app_option().ok().flatten();
            if let Some(store) = store {
                if store.vacation {
                    return Err(wasm_error!(WasmErrorInner::Guest(
                        "This shop is on vacation and takes no orders right now".to_string()
                    )));
                }
                let hot = order.method.is_empty() || order.method == rules::METHOD_HOT;
                order.sale_percent = if hot { 0 } else { store.sale_at(sys_time()?.as_micros()) };
                if !hot {
                    // Shipping for the buyer's country and quantity, and the best buy-more offer.
                    if product.is_physical() && order.method != rules::METHOD_CASH {
                        if let Some(c) = product.shipping_cents(&order.ship_country, order.units()) {
                            order.shipping_fiat = rules::format_cents(c);
                        }
                    }
                    let units = if product.is_physical() { order.units() } else { 1 };
                    let own = rules::cents(&order.price_fiat).unwrap_or(0) * units as u64;
                    if rules::cents(&order.basket_total).unwrap_or(0) < own {
                        order.basket_total = rules::format_cents(own);
                    }
                    order.basket_items = order.basket_items.max(units);
                    order.bundle_percent = if order.discount_code.is_empty() {
                        store.bundle_for(order.basket_items, rules::cents(&order.basket_total).unwrap_or(0))
                    } else {
                        0
                    };
                }
            }
        }
    }
    let order_hash = create_entry(&EntryTypes::Order(order.clone()))?;
    create_link(
        order.product_hash.clone(),
        order_hash.clone(),
        LinkTypes::ProductToOrders,
        (),
    )?;
    let record = get(order_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly created Order".to_string())
    ))?;
    let my_agent_pub_key = agent_info()?.agent_initial_pubkey;
    create_link(
        my_agent_pub_key,
        order_hash.clone(),
        LinkTypes::MyOrders,
        (),
    )?;
    // So the seller can find their sales.
    create_link(
        order.seller.clone(),
        order_hash.clone(),
        LinkTypes::AgentToOrders,
        (),
    )?;
    Ok(record)
}

#[hdk_extern]
pub fn get_order(order_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(details) = get_details(order_hash, GetOptions::default())? else {
        return Ok(None);
    };
    match details {
        Details::Record(details) => Ok(Some(details.record)),
        _ => Err(wasm_error!(WasmErrorInner::Guest(
            "Malformed get details response".to_string()
        ))),
    }
}

#[hdk_extern]
pub fn get_orders_for_product(product_hash: ActionHash) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(product_hash, LinkTypes::ProductToOrders)?,
        GetStrategy::default(),
    )
}

#[derive(Serialize, Deserialize, Debug)]
pub struct PlaceOrderInput {
    pub order: Order,
    /// Delivery address for physical products, as plain text. It is boxed here
    /// so that only the buyer and the seller can ever read it.
    pub address: Option<String>,
    /// What the buyer wrote in the personalization boxes and the files they sent (JSON text
    /// made by the app). Sealed here for the seller; `order.answered` says which boxes.
    #[serde(default)]
    pub details: Option<String>,
}

/// Seals the buyer's personalization for the seller.
pub(crate) fn seal_details(seller: &AgentPubKey, answered: &[bool], details: Option<String>) -> ExternResult<Option<Sealed>> {
    match details {
        Some(d) if answered.contains(&true) => {
            if d.len() > rules::MAX_DETAILS_BYTES {
                return Err(wasm_error!(WasmErrorInner::Guest("Personalization is too long".to_string())));
            }
            Ok(Some(crate::sales::seal(seller, d.as_bytes())?))
        }
        _ => Ok(None),
    }
}

/// Buyer: place an order. For physical products the address is encrypted for the seller.
#[hdk_extern]
pub fn place_order(input: PlaceOrderInput) -> ExternResult<Record> {
    let mut order = input.order;
    order.ship_to = match input.address {
        Some(address) => {
            let address = address.trim().to_string();
            if address.is_empty() || address.len() > marketplace_integrity::rules::MAX_ADDRESS_BYTES {
                return Err(wasm_error!(WasmErrorInner::Guest(
                    "Delivery address must be 1 to 4000 characters".to_string()
                )));
            }
            let me = agent_info()?.agent_initial_pubkey;
            Some(ed_25519_x_salsa20_poly1305_encrypt(
                me,
                order.seller.clone(),
                address.into_bytes().into(),
            )?)
        }
        None => None,
    };
    order.details = seal_details(&order.seller, &order.answered, input.details)?;
    create_order(order)
}
