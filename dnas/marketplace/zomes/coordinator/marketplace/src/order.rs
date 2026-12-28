use hdk::prelude::*;
use marketplace_integrity::*;

fn guest(msg: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(msg.to_string()))
}

/// How many checkouts of this seller already used a code. Orders of one basket count once.
fn code_uses(seller: &AgentPubKey, code: &str, basket: &str) -> ExternResult<u32> {
    let links = get_links(LinkQuery::try_new(seller.clone(), LinkTypes::AgentToOrders)?, GetStrategy::default())?;
    let mut baskets: HashSet<String> = HashSet::new();
    let mut n = 0;
    for hash in links.into_iter().filter_map(|l| l.target.into_action_hash()) {
        let Some(o) = get(hash, GetOptions::default())?.and_then(|r| r.entry().to_app_option::<Order>().ok().flatten()) else { continue };
        if o.discount_code != code || (!basket.is_empty() && o.basket == basket) {
            continue;
        }
        if o.basket.is_empty() || baskets.insert(o.basket) {
            n += 1;
        }
    }
    Ok(n)
}

/// Why a code can't be used now, for a basket total in cents ("" = it can).
pub(crate) fn code_problem(code: &Discount, seller: &AgentPubKey, basket: &str, total: Option<u64>) -> ExternResult<&'static str> {
    let now = sys_time()?.as_micros();
    if !code.is_on(now) {
        return Ok(if now / 1000 < code.starts { "early" } else { "ended" });
    }
    if let Some(total) = total {
        if rules::cents(&code.min_total).map_or(true, |m| total < m) {
            return Ok("small");
        }
    }
    if code.max_uses > 0 && code_uses(seller, &code.code, basket)? >= code.max_uses {
        return Ok("used");
    }
    Ok("")
}

/// Fills in what follows from the shop as it is now: sale, discounts, shipping and gift wrap.
fn fit_order(order: &mut Order, product: &Product, store: &Store) -> ExternResult<()> {
    if order.is_hot() {
        order.sale_percent = 0;
        return Ok(());
    }
    let shipped = product.is_physical() && !order.is_pickup();
    order.sale_percent = store.sale_at(sys_time()?.as_micros(), &order.ship_country);
    let own = order.items_cents();
    if rules::cents(&order.basket_total).unwrap_or(0) < own {
        order.basket_total = rules::format_cents(own);
    }
    order.basket_items = order.basket_items.max(order.units());
    let total = rules::cents(&order.basket_total).unwrap_or(0);
    let mut free_shipping = store.ships_free(total, &order.ship_country);
    if order.discount_code.is_empty() {
        order.discount_percent = 0;
        order.discount_amount = String::new();
        let set = if store.sets.is_empty() {
            0
        } else {
            store.set_for(&crate::sales::get_original_product_hash(order.product_hash.clone())?, &order.basket_products)
        };
        order.bundle_percent = store.bundle_for(order.basket_items, total).max(set);
    } else {
        order.bundle_percent = 0;
        let code = store.code(&order.discount_code).ok_or(guest("This discount code is not valid"))?;
        match code_problem(&code, &order.seller, &order.basket, Some(total))? {
            "" => {}
            "small" => return Err(guest("The basket is too small for this discount code")),
            "used" => return Err(guest("This discount code has been used up")),
            _ => return Err(guest("This discount code does not work today")),
        }
        order.discount_percent = code.percent;
        // The shop page splits an amount over the basket's orders; accept its split when it is right.
        let (low, high) = code.share(own, total);
        if high == 0 {
            order.discount_amount = String::new();
        } else if !rules::cents(&order.discount_amount).map_or(false, |c| c >= low && c <= high) {
            order.discount_amount = rules::format_cents(low);
        }
        free_shipping |= code.free_shipping;
    }
    if shipped {
        order.shipping_fiat = if free_shipping {
            "0".into()
        } else {
            product.shipping_cents(&order.ship_country, order.units()).map(rules::format_cents).unwrap_or_default()
        };
        if order.ship_upgrade.is_empty() {
            order.ship_upgrade_fiat = String::new();
        } else if order.ship_upgrade_fiat.is_empty() {
            let up = store.upgrade(&order.ship_upgrade, &order.ship_country).ok_or(guest("This shop doesn't offer that shipping"))?;
            let c = |s: &str| rules::cents(s).unwrap_or(0);
            order.ship_upgrade_fiat = rules::format_cents(c(&up.price) + c(&up.extra) * (order.units() as u64 - 1));
        }
    }
    order.gift_wrap_fiat = if order.gift_wrap { rules::normalize_amount(&store.gift_wrap_price).to_string() } else { String::new() };
    Ok(())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct MarkOrderInput {
    pub order_hash: ActionHash,
    /// "cancelled" or "refunded".
    pub kind: String,
    /// Refunds: the amount paid back.
    #[serde(default)]
    pub amount: String,
}

/// Seller: note that an order was cancelled or money was paid back. The buyer sees it.
#[hdk_extern]
pub fn mark_order(input: MarkOrderInput) -> ExternResult<Record> {
    if input.kind == EVENT_CANCELLED {
        if let Some(e) = events_of(&input.order_hash)?.into_iter().find(|(_, e)| e.kind == EVENT_CANCELLED) {
            return Ok(e.0);
        }
        if crate::sales::delivery_for_order(&input.order_hash)?.is_some() {
            return Err(guest("This order was already sent. Note a refund instead."));
        }
    }
    let hash = create_entry(&EntryTypes::OrderEvent(OrderEvent {
        order_hash: input.order_hash.clone(),
        kind: input.kind,
        amount: input.amount,
    }))?;
    create_link(input.order_hash, hash.clone(), LinkTypes::OrderToEvents, ())?;
    get(hash, GetOptions::default())?.ok_or(guest("Could not read the new note"))
}

/// Seller: take back a cancellation or refund noted by mistake.
#[hdk_extern]
pub fn unmark_order(event_hash: ActionHash) -> ExternResult<()> {
    delete_entry(event_hash)?;
    Ok(())
}

/// Cancellations and refunds of an order, oldest first.
pub(crate) fn events_of(order_hash: &ActionHash) -> ExternResult<Vec<(Record, OrderEvent)>> {
    let links = get_links(LinkQuery::try_new(order_hash.clone(), LinkTypes::OrderToEvents)?, GetStrategy::default())?;
    let mut out = vec![];
    for hash in links.into_iter().filter_map(|l| l.target.into_action_hash()) {
        if let Some(r) = get(hash, GetOptions::default())? {
            if let Some(e) = r.entry().to_app_option::<OrderEvent>().ok().flatten() {
                out.push((r, e));
            }
        }
    }
    out.sort_by_key(|(r, _)| r.action().timestamp());
    Ok(out)
}

#[hdk_extern]
pub fn get_order_events(order_hash: ActionHash) -> ExternResult<Vec<Record>> {
    Ok(events_of(&order_hash)?.into_iter().map(|(r, _)| r).collect())
}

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
                fit_order(&mut order, &product, &store)?;
            }
        }
    }
    // Relaxed: when many orders are written at the same moment (the always-on node places every
    // website order on its one chain), each is put on top of the others instead of being refused
    // because another order moved the chain head first (HeadMoved).
    let order_hash = relaxed_create_entry(&EntryTypes::Order(order.clone()))?;
    relaxed_create_link(
        order.product_hash.clone(),
        order_hash.clone(),
        LinkTypes::ProductToOrders,
        (),
    )?;
    let record = get(order_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly created Order".to_string())
    ))?;
    let my_agent_pub_key = agent_info()?.agent_initial_pubkey;
    relaxed_create_link(
        my_agent_pub_key,
        order_hash.clone(),
        LinkTypes::MyOrders,
        (),
    )?;
    // So the seller can find their sales.
    relaxed_create_link(
        order.seller.clone(),
        order_hash.clone(),
        LinkTypes::AgentToOrders,
        (),
    )?;
    crate::notify::notify(order.seller.clone(), "order", order_hash);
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

/// create_entry that does not fail when another write moved the chain head meanwhile.
fn relaxed_create_entry(input: &EntryTypes) -> ExternResult<ActionHash> {
    let ScopedEntryDefIndex { zome_index, zome_type } = input.try_into()?;
    let visibility = EntryVisibility::from(input);
    create(CreateInput::new(
        EntryDefLocation::app(zome_index, zome_type),
        visibility,
        input.try_into()?,
        ChainTopOrdering::Relaxed,
    ))
}

/// create_link that does not fail when another write moved the chain head meanwhile.
fn relaxed_create_link(
    base: impl Into<AnyLinkableHash>,
    target: impl Into<AnyLinkableHash>,
    link_type: LinkTypes,
    tag: impl Into<LinkTag>,
) -> ExternResult<ActionHash> {
    let ScopedLinkType { zome_index, zome_type } = link_type.try_into()?;
    HDK.with(|h| {
        h.borrow().create_link(CreateLinkInput::new(
            base.into(),
            target.into(),
            zome_index,
            zome_type,
            tag.into(),
            ChainTopOrdering::Relaxed,
        ))
    })
}
