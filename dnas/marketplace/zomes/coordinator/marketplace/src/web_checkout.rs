//! Buying in a web browser, without installing the app.
//!
//! The always-on PeerCraft node places the order on the buyer's behalf, through
//! the HTTP gateway. The buyer keeps a secret order code (made in their browser);
//! the order only stores a hash of it. With the code the buyer can see the order
//! status, the tracking number or download the file. The node is the order's
//! author, so deliveries are encrypted for the node, which opens them only for
//! someone who shows the code.
//!
//! Card and PayPal orders only: HOT payments stay in the desktop app.
use hdk::prelude::*;
use marketplace_integrity::*;

use crate::product::get_latest_product;

/// A repeated order code (the same order sent twice) is looked for among this many of the
/// node's latest chain actions: a repeat comes within seconds, and the check stays as fast
/// with a million orders on the chain as with ten.
///
/// There is no cap on how many orders the node takes: many buyers at once in one shop is a
/// good day, never a reason to refuse a sale. One visitor flooding a shop with orders is
/// stopped before the node, on peer-craft.com (web/src/orderlimit.js), which knows who is
/// asking; the node only lets orders in through peer-craft.com (web/deploy/server/Caddyfile).
const RECENT_ACTIONS: u32 = 5_000;

fn guest(msg: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(msg.to_string()))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebOrderInput {
    /// Product id as shown by web_list_products (its original hash).
    pub product_id: String,
    /// "card", "paypal" or "cash" (pay when picking up).
    pub method: String,
    /// Items (physical products only).
    pub quantity: u32,
    /// What the buyer tells the seller to find the payment.
    pub pay_note: String,
    /// Name and delivery address (physical products only).
    pub address: String,
    /// The buyer's e-mail, so the seller can write to them.
    pub email: String,
    /// The secret order code made in the buyer's browser (32 to 128 characters).
    pub code: String,
    /// One choice per product option, in order.
    #[serde(default)]
    pub choices: Vec<String>,
    /// A discount code the buyer typed, or "".
    #[serde(default)]
    pub discount_code: String,
    /// Which personalization boxes the buyer filled in, in order.
    #[serde(default)]
    pub answered: Vec<bool>,
    /// The answers and the buyer's files (JSON text), sealed for the seller, or "".
    #[serde(default)]
    pub details: String,
    /// Two-letter country the item ships to (physical, not pickup).
    #[serde(default)]
    pub country: String,
    /// Checkout id shared by the orders of one basket, its item count and items total from this shop.
    #[serde(default)]
    pub basket: String,
    #[serde(default)]
    pub basket_items: u32,
    #[serde(default)]
    pub basket_total: String,
    /// Product ids in the basket (for "buy these together" sets).
    #[serde(default)]
    pub basket_products: Vec<String>,
    /// This order's part of an amount-off code, faster shipping and what it adds.
    #[serde(default)]
    pub discount_amount: String,
    #[serde(default)]
    pub ship_upgrade: String,
    #[serde(default)]
    pub ship_upgrade_fiat: String,
    #[serde(default)]
    pub gift_wrap: bool,
    /// Room for later features.
    #[serde(default)]
    pub more: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebOrderPlaced {
    pub order_id: String,
}

#[derive(Serialize, Deserialize, Debug, Default)]
pub struct WebOrderStatus {
    pub order_id: String,
    pub product_id: String,
    pub title: String,
    pub kind: String,
    pub method: String,
    pub quantity: u32,
    pub price_fiat: String,
    pub shipping_fiat: String,
    pub currency: String,
    /// Percent off the item price from a discount code (0 when none).
    #[serde(default)]
    pub discount_percent: u8,
    /// Shop sale in force when the order was placed.
    #[serde(default)]
    pub sale_percent: u8,
    /// Buy-more percent (0 when none).
    #[serde(default)]
    pub bundle_percent: u8,
    /// The shop's thank-you offer for the next order: code and percent ("" / 0 when none).
    #[serde(default)]
    pub thanks_code: String,
    #[serde(default)]
    pub thanks_percent: u8,
    pub placed_at: i64,
    /// "placed" (waiting for the seller), "shipped" or "delivered" (file ready).
    pub status: String,
    /// For shipped orders: {"carrier":..,"tracking":..,"note":..} as JSON text.
    pub shipment: String,
    /// The buyer has reported a problem with this order.
    pub reported: bool,
    /// Everything the buyer pays for this order, and the parts not named above.
    #[serde(default)]
    pub total_fiat: String,
    #[serde(default)]
    pub discount_amount: String,
    #[serde(default)]
    pub ship_upgrade: String,
    #[serde(default)]
    pub ship_upgrade_fiat: String,
    #[serde(default)]
    pub gift_wrap: bool,
    #[serde(default)]
    pub gift_wrap_fiat: String,
    #[serde(default)]
    pub more: String,
    /// What the browser said the whole basket was (the payment page checks it).
    #[serde(default)]
    pub basket: String,
    #[serde(default)]
    pub basket_items: u32,
    #[serde(default)]
    pub basket_total: String,
    #[serde(default)]
    pub basket_products: Vec<String>,
    /// Parcels after the first one, like `shipment`.
    #[serde(default)]
    pub more_shipments: Vec<String>,
    /// Files ready to download, and how many the seller sends in all.
    #[serde(default)]
    pub files: Vec<WebFileInfo>,
    #[serde(default)]
    pub files_of: u8,
    #[serde(default)]
    pub cancelled: bool,
    /// Money paid back so far ("" = none).
    #[serde(default)]
    pub refunded: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebFileInfo {
    pub place: u8,
    pub file_name: String,
    pub size: u32,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebFile {
    pub file_name: String,
    pub mime: String,
    /// The file, base64 encoded.
    pub data_base64: String,
}

fn web_ref(code: &str) -> ExternResult<String> {
    let code = code.trim();
    if code.len() < 32 || code.len() > 128 {
        return Err(guest("Order code is not valid"));
    }
    // BLAKE2b-256 (Holochain's entry hash) of the code wrapped as raw entry bytes.
    let bytes = SerializedBytes::from(UnsafeBytes::from(code.as_bytes().to_vec()));
    let hash = hash_entry(Entry::App(AppEntryBytes(bytes)))?;
    Ok(hash.get_raw_32().iter().map(|b| format!("{:02x}", b)).collect())
}

/// Orders this node placed for web buyers, newest first.
fn my_web_orders() -> ExternResult<Vec<(Record, Order)>> {
    web_orders_in(ChainQueryFilterRange::Unbounded)
}

/// Web orders among the node's latest RECENT_ACTIONS chain actions, newest first.
fn recent_web_orders() -> ExternResult<Vec<(Record, Order)>> {
    let head = agent_info()?.chain_head.1;
    web_orders_in(ChainQueryFilterRange::ActionSeqRange(head.saturating_sub(RECENT_ACTIONS), head))
}

fn web_orders_in(range: ChainQueryFilterRange) -> ExternResult<Vec<(Record, Order)>> {
    let order_type: EntryType = UnitEntryTypes::Order.try_into()?;
    let records = query(
        ChainQueryFilter::new()
            .sequence_range(range)
            .entry_type(order_type)
            .include_entries(true),
    )?;
    Ok(records
        .into_iter()
        .rev()
        .filter_map(|r| {
            let order = r.entry().to_app_option::<Order>().ok().flatten()?;
            (!order.web_ref.is_empty()).then_some((r, order))
        })
        .collect())
}

fn is_email(s: &str) -> bool {
    let s = s.trim();
    s.len() >= 3
        && s.len() <= 200
        && s.contains('@')
        && !s.contains(char::is_whitespace)
        && !s.starts_with('@')
        && !s.ends_with('@')
}

/// Place an order for a web buyer (card or PayPal, paid on the seller's own page).
#[hdk_extern]
pub fn web_place_order(input: WebOrderInput) -> ExternResult<WebOrderPlaced> {
    let reference = web_ref(&input.code)?;
    if recent_web_orders()?.iter().any(|(_, o)| o.web_ref == reference) {
        return Err(guest("This order code was already used"));
    }
    if input.method != rules::METHOD_CARD && input.method != rules::METHOD_PAYPAL && input.method != rules::METHOD_CASH {
        return Err(guest("Pay by card, PayPal or at pickup here; HOT payments are made in the app"));
    }
    if !is_email(&input.email) {
        return Err(guest("Please enter a valid e-mail address"));
    }
    let original = ActionHash::try_from(input.product_id.clone()).map_err(|_| guest("Unknown product"))?;
    let latest = get_latest_product(original.clone())?.ok_or(guest("Product not found"))?;
    let product: Product = latest
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Product not found"))?;
    let store_record = crate::store::get_latest_store(product.store_hash.clone())?.ok_or(guest("Shop not found"))?;
    let store: Store = store_record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Shop not found"))?;
    let blocked = crate::report::blocked()?;
    if blocked.contains(&product.store_hash) || blocked.contains(&original) {
        return Err(guest("This shop is not available"));
    }
    let seller = latest.action().author().clone();
    let me = agent_info()?.agent_initial_pubkey;
    let boxed = |text: String| ed_25519_x_salsa20_poly1305_encrypt(me.clone(), seller.clone(), text.into_bytes().into());
    let physical = product.is_physical();
    let pickup = input.method == rules::METHOD_CASH;
    if pickup && !physical {
        return Err(guest("Pickup is only for handmade items"));
    }
    let discount_code = input.discount_code.trim().to_uppercase();
    let ship_to = if physical && !pickup {
        let address = input.address.trim().to_string();
        if address.is_empty() || address.len() > rules::MAX_ADDRESS_BYTES {
            return Err(guest("Please enter your name and delivery address"));
        }
        Some(boxed(address)?)
    } else {
        None
    };
    let order = Order {
        product_hash: latest.action_address().clone(),
        seller: seller.clone(),
        price_hot: String::new(),
        buyer_wallet: String::new(),
        tx_hash: String::new(),
        quantity: if physical { input.quantity.max(1) } else { 0 },
        shipping_hot: String::new(),
        ship_to,
        method: input.method,
        price_fiat: product.order_price(&input.choices, &input.answered),
        shipping_fiat: if physical && !pickup { product.shipping_fiat.clone() } else { String::new() },
        currency: store.currency,
        pay_note: input.pay_note.trim().to_string(),
        contact: Some(boxed(input.email.trim().to_string())?),
        web_ref: reference,
        choices: input.choices,
        store_rev: Some(store_record.action_address().clone()),
        discount_code,
        discount_percent: 0, // set by create_order from the shop's codes
        sale_percent: 0, // set by create_order from the shop's current sale
        details: crate::order::seal_details(&seller, &input.answered, Some(input.details).filter(|d| !d.is_empty()))?,
        answered: input.answered,
        ship_country: if physical && !pickup { input.country.trim().to_uppercase() } else { String::new() },
        basket: input.basket.trim().chars().take(64).collect(),
        basket_items: input.basket_items,
        basket_total: input.basket_total.trim().to_string(),
        bundle_percent: 0, // set by create_order from the shop's buy-more offers
        discount_amount: input.discount_amount.trim().to_string(),
        basket_products: input.basket_products.into_iter().take(rules::MAX_BASKET_ITEMS)
            .filter_map(|p| ActionHash::try_from(p).ok()).collect(),
        ship_upgrade: if physical && !pickup { input.ship_upgrade.trim().to_string() } else { String::new() },
        ship_upgrade_fiat: if physical && !pickup { input.ship_upgrade_fiat.trim().to_string() } else { String::new() },
        gift_wrap: physical && input.gift_wrap,
        gift_wrap_fiat: String::new(), // set by create_order from the shop's price
        more: input.more,
    };
    let record = crate::order::create_order(order)?;
    Ok(WebOrderPlaced {
        order_id: record.action_address().to_string(),
    })
}

fn find(code: &str) -> ExternResult<Option<(Record, Order)>> {
    let reference = web_ref(code)?;
    Ok(my_web_orders()?.into_iter().find(|(_, o)| o.web_ref == reference))
}

/// Status of a web order, for the buyer who has its code.
#[hdk_extern]
pub fn web_order_status(code: String) -> ExternResult<Option<WebOrderStatus>> {
    let Some((record, order)) = find(&code)? else {
        return Ok(None);
    };
    let order_hash = record.action_address().clone();
    let original = crate::sales::get_original_product_hash(order.product_hash.clone())?;
    let product: Option<Product> = get_latest_product(original.clone())?
        .and_then(|r| r.entry().to_app_option::<Product>().ok().flatten());
    let thanks = match &product {
        Some(p) => crate::store::get_latest_store(p.store_hash.clone())?
            .and_then(|r| r.entry().to_app_option::<Store>().ok().flatten())
            .and_then(|s| s.offers.into_iter().find(|o| o.kind == "thanks")),
        None => None,
    };
    let (title, kind) = product
        .map(|p| (p.title.clone(), if p.is_physical() { "physical" } else { "digital" }.to_string()))
        .unwrap_or_default();
    let mut status = WebOrderStatus {
        order_id: order_hash.to_string(),
        product_id: original.to_string(),
        title,
        kind: kind.clone(),
        method: order.method.clone(),
        quantity: order.units(),
        price_fiat: order.price_fiat.clone(),
        shipping_fiat: order.shipping_fiat.clone(),
        currency: order.currency.clone(),
        discount_percent: order.discount_percent,
        sale_percent: order.sale_percent,
        bundle_percent: order.bundle_percent,
        thanks_code: thanks.as_ref().map(|o| o.code.clone()).unwrap_or_default(),
        thanks_percent: thanks.as_ref().map_or(0, |o| o.percent),
        placed_at: record.action().timestamp().as_micros(),
        status: "placed".into(),
        shipment: String::new(),
        reported: !crate::report::get_reports_for_order(order_hash.clone())?.is_empty(),
        total_fiat: rules::format_cents(order.total_cents()),
        discount_amount: order.discount_amount.clone(),
        ship_upgrade: order.ship_upgrade.clone(),
        ship_upgrade_fiat: order.ship_upgrade_fiat.clone(),
        gift_wrap: order.gift_wrap,
        gift_wrap_fiat: order.gift_wrap_fiat.clone(),
        more: order.more.clone(),
        basket: order.basket.clone(),
        basket_items: order.basket_items,
        basket_total: order.basket_total.clone(),
        basket_products: order.basket_products.iter().map(|p| p.to_string()).collect(),
        ..Default::default()
    };
    for d in crate::sales::list_deliveries(order_hash.clone())? {
        if d.mime == crate::sales::SHIPMENT_MIME {
            let text = String::from_utf8(crate::sales::open_one_delivery(d.hash)?.data).unwrap_or_default();
            if status.shipment.is_empty() {
                status.status = "shipped".into();
                status.shipment = text;
            } else {
                status.more_shipments.push(text);
            }
        } else {
            status.status = "delivered".into();
            status.files_of = d.of.max(1);
            status.files.push(WebFileInfo { place: d.place, file_name: d.file_name, size: d.size });
        }
    }
    let mut refunded = 0;
    for (_, e) in crate::order::events_of(&order_hash)? {
        if e.kind == EVENT_CANCELLED {
            status.cancelled = true;
        } else {
            refunded += rules::cents(&e.amount).unwrap_or(0);
        }
    }
    if refunded > 0 {
        status.refunded = rules::format_cents(refunded);
    }
    Ok(Some(status))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebDownloadInput {
    pub code: String,
    /// `place` of the file in the order status.
    #[serde(default)]
    pub place: u8,
}

/// The first delivered file of a digital web order, for the buyer who has its code.
#[hdk_extern]
pub fn web_download(code: String) -> ExternResult<Option<WebFile>> {
    web_download_file(WebDownloadInput { code, place: 0 })
}

/// One delivered file of a digital web order, for the buyer who has its code.
#[hdk_extern]
pub fn web_download_file(input: WebDownloadInput) -> ExternResult<Option<WebFile>> {
    let Some((record, _)) = find(&input.code)? else {
        return Ok(None);
    };
    let Some(info) = crate::sales::list_deliveries(record.action_address().clone())?
        .into_iter()
        .find(|d| d.place == input.place && d.mime != crate::sales::SHIPMENT_MIME)
    else {
        return Ok(None);
    };
    let file = crate::sales::open_one_delivery(info.hash)?;
    Ok(Some(WebFile {
        file_name: file.file_name,
        mime: file.mime,
        data_base64: base64(&file.data),
    }))
}

fn base64(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = (b[0] as u32) << 16 | (b[1] as u32) << 8 | b[2] as u32;
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

/// Seller (or buyer): read the e-mail the buyer left with the order.
#[hdk_extern]
pub fn read_contact(order_hash: ActionHash) -> ExternResult<Option<String>> {
    let record = get(order_hash, GetOptions::default())?.ok_or(guest("Order not found"))?;
    let order: Order = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Order has no entry"))?;
    let Some(boxed) = order.contact else {
        return Ok(None);
    };
    let me = agent_info()?.agent_initial_pubkey;
    let buyer = record.action().author().clone();
    let other = if me == order.seller {
        buyer
    } else if me == buyer {
        order.seller
    } else {
        return Err(guest("Only the buyer and seller can read this"));
    };
    let bytes = ed_25519_x_salsa20_poly1305_decrypt(me, other, boxed)?;
    Ok(String::from_utf8(bytes.as_ref().to_vec()).ok())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebReportInput {
    pub code: String,
    /// "not_received", "not_as_described", "file_problem" or "other".
    pub reason: String,
    pub message: String,
}

/// A web buyer reports a problem with their order (needs the order code).
#[hdk_extern]
pub fn web_report(input: WebReportInput) -> ExternResult<()> {
    let Some((record, _)) = find(&input.code)? else {
        return Err(guest("Order not found"));
    };
    let order_hash = record.action_address().clone();
    if crate::report::get_reports_for_order(order_hash.clone())?.len() >= 3 {
        return Err(guest("This order already has reports"));
    }
    crate::report::report_problem(crate::report::ReportProblemInput {
        order_hash,
        reason: input.reason,
        message: input.message,
    })?;
    Ok(())
}
