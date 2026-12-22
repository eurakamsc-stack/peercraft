//! Selling and delivering digital files.
//!
//! The seller keeps each product's file as a private entry on their own source chain.
//! When an order is paid, the seller encrypts the file in the zome with a fresh one-use
//! key (XChaCha20-Poly1305) and boxes that 32-byte key for the buyer's agent key, then
//! publishes both as a `Delivery`; only that buyer can open it.
//! Only the small key goes through the keystore, whose requests are capped near 8 KiB.
use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{Key, XChaCha20Poly1305, XNonce};
use hdk::prelude::*;
use marketplace_integrity::*;

fn guest(msg: &str) -> WasmError {
    wasm_error!(WasmErrorInner::Guest(msg.to_string()))
}

fn me() -> ExternResult<AgentPubKey> {
    Ok(agent_info()?.agent_initial_pubkey)
}

#[derive(Serialize, Deserialize, Debug)]
pub struct SetProductFileInput {
    pub product_hash: ActionHash,
    pub file_name: String,
    pub mime: String,
    #[serde(with = "serde_bytes")]
    pub data: Vec<u8>,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct FileInfo {
    pub file_name: String,
    pub mime: String,
    pub size: u32,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct OpenedFile {
    pub file_name: String,
    pub mime: String,
    #[serde(with = "serde_bytes")]
    pub data: Vec<u8>,
}

/// The live (not deleted) product files on my own chain for this product, newest first.
fn my_product_files(product_hash: &ActionHash) -> ExternResult<Vec<(ActionHash, ProductFile)>> {
    let file_type: EntryType = UnitEntryTypes::ProductFile.try_into()?;
    let creates = query(
        ChainQueryFilter::new()
            .entry_type(file_type)
            .include_entries(true),
    )?;
    let deleted: HashSet<ActionHash> = query(ChainQueryFilter::new().action_type(ActionType::Delete))?
        .into_iter()
        .filter_map(|r| match &r.action().data {
            ActionData::Delete(d) => Some(d.deletes_address.clone()),
            _ => None,
        })
        .collect();
    let mut out = vec![];
    for record in creates.into_iter().rev() {
        let hash = record.action_address().clone();
        if deleted.contains(&hash) {
            continue;
        }
        if let Some(file) = record
            .entry()
            .to_app_option::<ProductFile>()
            .map_err(|e| wasm_error!(e))?
        {
            if &file.product_hash == product_hash {
                out.push((hash, file));
            }
        }
    }
    Ok(out)
}

fn assert_my_product(product_hash: &ActionHash) -> ExternResult<()> {
    let record = get(product_hash.clone(), GetOptions::default())?
        .ok_or(guest("Product not found"))?;
    if record.action().author() != &me()? {
        return Err(guest("This product belongs to another seller"));
    }
    Ok(())
}

/// Attach (or replace) the file a product sells. Kept private on the seller's chain.
#[hdk_extern]
pub fn set_product_file(input: SetProductFileInput) -> ExternResult<FileInfo> {
    assert_my_product(&input.product_hash)?;
    for (hash, _) in my_product_files(&input.product_hash)? {
        delete_entry(hash)?;
    }
    let size = input.data.len() as u32;
    list_in_catalogue(&input.product_hash)?;
    create_entry(&EntryTypes::ProductFile(ProductFile {
        product_hash: input.product_hash,
        file_name: input.file_name.clone(),
        mime: input.mime.clone(),
        data: input.data,
    }))?;
    Ok(FileInfo {
        file_name: input.file_name,
        mime: input.mime,
        size,
    })
}

pub(crate) fn list_in_catalogue(product_hash: &ActionHash) -> ExternResult<()> {
    let path = Path::from("all_products");
    let listed = get_links(
        LinkQuery::try_new(path.path_entry_hash()?, LinkTypes::AllProducts)?,
        GetStrategy::default(),
    )?
    .into_iter()
    .any(|l| l.target.into_action_hash().as_ref() == Some(product_hash));
    if !listed {
        create_link(
            path.path_entry_hash()?,
            product_hash.clone(),
            LinkTypes::AllProducts,
            (),
        )?;
    }
    Ok(())
}

/// What file (if any) I have attached to one of my products.
#[hdk_extern]
pub fn get_my_product_file_info(product_hash: ActionHash) -> ExternResult<Option<FileInfo>> {
    Ok(my_product_files(&product_hash)?
        .into_iter()
        .next()
        .map(|(_, f)| FileInfo {
            size: f.data.len() as u32,
            file_name: f.file_name,
            mime: f.mime,
        }))
}

/// Orders where I am the seller.
#[hdk_extern]
pub fn get_my_sales() -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(me()?, LinkTypes::AgentToOrders)?,
        GetStrategy::default(),
    )
}

pub(crate) fn delivery_for_order(order_hash: &ActionHash) -> ExternResult<Option<Record>> {
    let links = get_links(
        LinkQuery::try_new(order_hash.clone(), LinkTypes::OrderToDeliveries)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(hash) = link.target.into_action_hash() {
            if let Some(record) = get(hash, GetOptions::default())? {
                return Ok(Some(record));
            }
        }
    }
    Ok(None)
}

fn read_order(order_hash: &ActionHash) -> ExternResult<(Record, Order)> {
    let record = get(order_hash.clone(), GetOptions::default())?
        .ok_or(guest("Order not found"))?;
    let order: Order = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Order has no entry"))?;
    Ok((record, order))
}

fn read_product(product_hash: &ActionHash) -> ExternResult<Product> {
    get(product_hash.clone(), GetOptions::default())?
        .ok_or(guest("Product not found"))?
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Product has no entry"))
}

fn encrypt(data: &[u8]) -> ExternResult<(Vec<u8>, Vec<u8>, Vec<u8>)> {
    let key = random_bytes(32)?.into_vec();
    let nonce = random_bytes(24)?.into_vec();
    let ciphertext = XChaCha20Poly1305::new(Key::from_slice(&key))
        .encrypt(XNonce::from_slice(&nonce), data)
        .map_err(|_| guest("Could not encrypt this"))?;
    Ok((key, nonce, ciphertext))
}

fn decrypt(key: &[u8], nonce: &[u8], ciphertext: &[u8]) -> ExternResult<Vec<u8>> {
    if key.len() != 32 || nonce.len() != 24 {
        return Err(guest("The encrypted data is malformed"));
    }
    XChaCha20Poly1305::new(Key::from_slice(key))
        .decrypt(XNonce::from_slice(nonce), ciphertext)
        .map_err(|_| guest("Could not decrypt the file"))
}

/// Encrypt `data` so that only I and `to` can read it.
pub(crate) fn seal(to: &AgentPubKey, data: &[u8]) -> ExternResult<Sealed> {
    let (key, nonce, ciphertext) = encrypt(data)?;
    let wrapped_key = ed_25519_x_salsa20_poly1305_encrypt(me()?, to.clone(), key.into())?;
    Ok(Sealed { wrapped_key, nonce, ciphertext })
}

/// Encrypt `data` for the order's buyer and publish it as the order's delivery.
fn publish_delivery(
    order_hash: ActionHash,
    buyer: AgentPubKey,
    file_name: String,
    mime: String,
    data: &[u8],
) -> ExternResult<Record> {
    let Sealed { wrapped_key, nonce, ciphertext } = seal(&buyer, data)?;
    let delivery_hash = create_entry(&EntryTypes::Delivery(Delivery {
        order_hash: order_hash.clone(),
        buyer,
        file_name,
        mime,
        wrapped_key,
        nonce,
        ciphertext,
    }))?;
    create_link(
        order_hash,
        delivery_hash.clone(),
        LinkTypes::OrderToDeliveries,
        (),
    )?;
    get(delivery_hash, GetOptions::default())?.ok_or(guest("Could not read the new delivery"))
}

/// Seller: encrypt the product's file for the buyer and publish the delivery.
/// Call this only after the payment has been checked on Ethereum.
/// Delivering twice returns the existing delivery.
#[hdk_extern]
pub fn deliver_order(order_hash: ActionHash) -> ExternResult<Record> {
    let (order_record, order) = read_order(&order_hash)?;
    if order.seller != me()? {
        return Err(guest("Only the seller can deliver this order"));
    }
    if let Some(existing) = delivery_for_order(&order_hash)? {
        return Ok(existing);
    }
    if read_product(&order.product_hash)?.is_physical() {
        return Err(guest("This is a physical product: mark it as shipped instead"));
    }
    // The order may point at an older revision of the product: files hang off the original.
    let original = original_product_hash(&order.product_hash)?;
    let (_, file) = my_product_files(&original)?
        .into_iter()
        .next()
        .ok_or(guest("Attach a file to this product before delivering"))?;
    let buyer = order_record.action().author().clone();
    publish_delivery(order_hash, buyer, file.file_name, file.mime, &file.data)
}

/// The mime type of a shipping notice, so the buyer's app shows tracking instead of a file.
pub const SHIPMENT_MIME: &str = "application/vnd.peercraft.shipment+json";

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Shipment {
    pub carrier: String,
    pub tracking: String,
    pub note: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct ShipOrderInput {
    pub order_hash: ActionHash,
    pub shipment: Shipment,
}

/// Seller: mark a paid physical order as shipped. The carrier and tracking number
/// are encrypted for the buyer. If the product tracks stock, it goes down.
/// Shipping twice returns the existing notice.
#[hdk_extern]
pub fn ship_order(input: ShipOrderInput) -> ExternResult<Record> {
    let (order_record, order) = read_order(&input.order_hash)?;
    if order.seller != me()? {
        return Err(guest("Only the seller can ship this order"));
    }
    if let Some(existing) = delivery_for_order(&input.order_hash)? {
        return Ok(existing);
    }
    if !read_product(&order.product_hash)?.is_physical() {
        return Err(guest("This is a digital product: deliver the file instead"));
    }
    let s = &input.shipment;
    if s.carrier.chars().count() > 80 || s.tracking.chars().count() > 120 || s.note.chars().count() > 1000 {
        return Err(guest("Carrier, tracking number or note is too long"));
    }
    let data = serde_json_bytes(s)?;
    let buyer = order_record.action().author().clone();
    let record = publish_delivery(
        input.order_hash,
        buyer,
        "shipment.json".into(),
        SHIPMENT_MIME.into(),
        &data,
    )?;
    reduce_stock(&order.product_hash, order.units(), &order.choices)?;
    Ok(record)
}

fn serde_json_bytes(s: &Shipment) -> ExternResult<Vec<u8>> {
    // A tiny hand-written JSON so the zome needs no JSON library.
    fn esc(v: &str) -> String {
        let mut o = String::with_capacity(v.len() + 2);
        for c in v.chars() {
            match c {
                '"' => o.push_str("\\\""),
                '\\' => o.push_str("\\\\"),
                '\n' => o.push_str("\\n"),
                '\r' => o.push_str("\\r"),
                '\t' => o.push_str("\\t"),
                c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
                c => o.push(c),
            }
        }
        o
    }
    Ok(format!(
        "{{\"carrier\":\"{}\",\"tracking\":\"{}\",\"note\":\"{}\"}}",
        esc(&s.carrier),
        esc(&s.tracking),
        esc(&s.note)
    )
    .into_bytes())
}

fn reduce_stock(product_hash: &ActionHash, units: u32, choices: &[String]) -> ExternResult<()> {
    let original = original_product_hash(product_hash)?;
    let Some(latest) = crate::product::get_latest_product(original.clone())? else {
        return Ok(());
    };
    let product: Product = latest
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Product has no entry"))?;
    let choice = product.combination(&product.stock_on, choices).filter(|i| *i < product.option_stock.len());
    if product.stock.is_none() && choice.is_none() {
        return Ok(());
    }
    let mut updated = product;
    if let Some(left) = updated.stock {
        updated.stock = Some(left.saturating_sub(units));
    }
    if let Some(i) = choice {
        updated.option_stock[i] = updated.option_stock[i].saturating_sub(units);
    }
    crate::product::update_product(crate::product::UpdateProductInput {
        original_product_hash: original,
        previous_product_hash: latest.action_address().clone(),
        updated_product: updated,
    })?;
    Ok(())
}

/// Buyer or seller: read the delivery address of a physical order.
#[hdk_extern]
pub fn read_ship_to(order_hash: ActionHash) -> ExternResult<Option<String>> {
    let (order_record, order) = read_order(&order_hash)?;
    let Some(boxed) = order.ship_to else {
        return Ok(None);
    };
    let me = me()?;
    let buyer = order_record.action().author().clone();
    let other = if me == order.seller {
        buyer
    } else if me == buyer {
        order.seller
    } else {
        return Err(guest("Only the buyer and seller can read this address"));
    };
    let bytes = ed_25519_x_salsa20_poly1305_decrypt(me, other, boxed)?;
    String::from_utf8(bytes.as_ref().to_vec())
        .map(Some)
        .map_err(|_| guest("Address is not valid text"))
}

/// The first version of a product, given any of its revisions.
#[hdk_extern]
pub fn get_original_product_hash(product_hash: ActionHash) -> ExternResult<ActionHash> {
    original_product_hash(&product_hash)
}

/// Walk an updated product back to its original create action.
fn original_product_hash(product_hash: &ActionHash) -> ExternResult<ActionHash> {
    let mut hash = product_hash.clone();
    for _ in 0..100 {
        let record = get(hash.clone(), GetOptions::default())?
            .ok_or(guest("Product not found"))?;
        match &record.action().data {
            ActionData::Update(u) => hash = u.original_action_address.clone(),
            _ => return Ok(hash),
        }
    }
    Err(guest("Product history is too long"))
}

/// Buyer: has the seller delivered this order yet?
#[hdk_extern]
pub fn is_order_delivered(order_hash: ActionHash) -> ExternResult<bool> {
    Ok(delivery_for_order(&order_hash)?.is_some())
}

/// Buyer: decrypt the delivered file. `None` until the seller has delivered.
#[hdk_extern]
pub fn open_delivery(order_hash: ActionHash) -> ExternResult<Option<OpenedFile>> {
    let Some(record) = delivery_for_order(&order_hash)? else {
        return Ok(None);
    };
    let delivery: Delivery = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Delivery has no entry"))?;
    let buyer = me()?;
    if delivery.buyer != buyer {
        return Err(guest("This delivery is for another buyer"));
    }
    let seller = record.action().author().clone();
    let key = ed_25519_x_salsa20_poly1305_decrypt(buyer, seller, delivery.wrapped_key)?;
    let data = decrypt(key.as_ref(), &delivery.nonce, &delivery.ciphertext)?;
    Ok(Some(OpenedFile {
        file_name: delivery.file_name,
        mime: delivery.mime,
        data,
    }))
}

/// Buyer or seller: what the buyer wrote in the personalization boxes and which files
/// they sent, as the JSON text their app made. None when the order has none.
#[hdk_extern]
pub fn read_details(order_hash: ActionHash) -> ExternResult<Option<String>> {
    let (order_record, order) = read_order(&order_hash)?;
    let Some(sealed) = order.details else {
        return Ok(None);
    };
    let me = me()?;
    let buyer = order_record.action().author().clone();
    let other = if me == order.seller {
        buyer
    } else if me == buyer {
        order.seller
    } else {
        return Err(guest("Only the buyer and seller can read this"));
    };
    let key = ed_25519_x_salsa20_poly1305_decrypt(me, other, sealed.wrapped_key)?;
    let text = decrypt(key.as_ref(), &sealed.nonce, &sealed.ciphertext)?;
    String::from_utf8(text).map(Some).map_err(|_| guest("The details are not valid text"))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct AddOrderFileInput {
    #[serde(with = "serde_bytes")]
    pub data: Vec<u8>,
}

/// Where a buyer's file is and the key that opens it. Goes into the order's sealed details.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OrderFileRef {
    pub hash: ActionHash,
    #[serde(with = "serde_bytes")]
    pub key: Vec<u8>,
}

/// Buyer: store a file for an order, encrypted with a fresh key.
#[hdk_extern]
pub fn add_order_file(input: AddOrderFileInput) -> ExternResult<OrderFileRef> {
    if input.data.is_empty() || input.data.len() > rules::MAX_FILE_BYTES {
        return Err(guest("The file must be between 1 byte and 3 MB"));
    }
    let (key, nonce, ciphertext) = encrypt(&input.data)?;
    let hash = create_entry(&EntryTypes::OrderFile(OrderFile { nonce, ciphertext }))?;
    Ok(OrderFileRef { hash, key })
}

#[derive(Serialize, Deserialize, Debug)]
pub struct OrderFileData {
    #[serde(with = "serde_bytes")]
    pub data: Vec<u8>,
}

/// Open a buyer's file; None while it is still on its way to this computer.
#[hdk_extern]
pub fn open_order_file(input: OrderFileRef) -> ExternResult<Option<OrderFileData>> {
    let Some(file) = get(input.hash, GetOptions::default())?
        .and_then(|r| r.entry().to_app_option::<OrderFile>().ok().flatten())
    else {
        return Ok(None);
    };
    Ok(Some(OrderFileData { data: decrypt(&input.key, &file.nonce, &file.ciphertext)? }))
}
