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

/// At most this many browser orders per ten minutes, for the whole node.
const MAX_WEB_ORDERS_PER_10_MIN: usize = 30;
const TEN_MIN_MICROS: i64 = 10 * 60 * 1_000_000;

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
    /// The buyer's answer to the product's personalization request, or "".
    #[serde(default)]
    pub personalization: String,
    /// Answers to the extra personalization boxes, in order.
    #[serde(default)]
    pub extra_personalization: Vec<String>,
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
    let order_type: EntryType = UnitEntryTypes::Order.try_into()?;
    let records = query(
        ChainQueryFilter::new()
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
    let recent = my_web_orders()?;
    let now = sys_time()?.as_micros();
    let last_ten = recent
        .iter()
        .take_while(|(r, _)| now - r.action().timestamp().as_micros() < TEN_MIN_MICROS)
        .count();
    if last_ten >= MAX_WEB_ORDERS_PER_10_MIN {
        return Err(guest("Too many orders right now. Please try again in a few minutes."));
    }
    if recent.iter().any(|(_, o)| o.web_ref == reference) {
        return Err(guest("This order code was already used"));
    }
    if input.method != rules::METHOD_CARD && input.method != rules::METHOD_PAYPAL && input.method != rules::METHOD_CASH {
        return Err(guest("Pay by card, PayPal or at pickup here; HOT payments are made in the app"));
    }
    if !is_email(&input.email) {
        return Err(guest("Please enter a valid e-mail address"));
    }
    let original = ActionHash::try_from(input.product_id.clone()).map_err(|_| guest("Unknown product"))?;
    let latest = get_latest_product(original)?.ok_or(guest("Product not found"))?;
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
    if crate::report::hidden_stores()?.contains(&product.store_hash) {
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
    let discount_percent = if discount_code.is_empty() {
        0
    } else {
        store.code_percent(&discount_code).ok_or(guest("This discount code is not valid"))?
    };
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
        price_fiat: product.fiat_price_for(&input.choices),
        shipping_fiat: if physical && !pickup { product.shipping_fiat.clone() } else { String::new() },
        currency: store.currency,
        pay_note: input.pay_note.trim().to_string(),
        contact: Some(boxed(input.email.trim().to_string())?),
        web_ref: reference,
        choices: input.choices,
        store_rev: Some(store_record.action_address().clone()),
        discount_code,
        discount_percent,
        sale_percent: 0, // set by create_order from the shop's current sale
        personalization: input.personalization.trim().to_string(),
        extra_personalization: input.extra_personalization.iter().map(|a| a.trim().to_string()).collect(),
        ship_country: if physical && !pickup { input.country.trim().to_uppercase() } else { String::new() },
        basket: input.basket.trim().chars().take(64).collect(),
        basket_items: input.basket_items,
        basket_total: input.basket_total.trim().to_string(),
        bundle_percent: 0, // set by create_order from the shop's buy-more offers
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
    };
    if let Some(file) = crate::sales::open_delivery(order_hash)? {
        if file.mime == crate::sales::SHIPMENT_MIME {
            status.status = "shipped".into();
            status.shipment = String::from_utf8(file.data).unwrap_or_default();
        } else {
            status.status = "delivered".into();
        }
    }
    Ok(Some(status))
}

/// The delivered file of a digital web order, for the buyer who has its code.
#[hdk_extern]
pub fn web_download(code: String) -> ExternResult<Option<WebFile>> {
    let Some((record, _)) = find(&code)? else {
        return Ok(None);
    };
    let Some(file) = crate::sales::open_delivery(record.action_address().clone())? else {
        return Ok(None);
    };
    if file.mime == crate::sales::SHIPMENT_MIME {
        return Ok(None);
    }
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
