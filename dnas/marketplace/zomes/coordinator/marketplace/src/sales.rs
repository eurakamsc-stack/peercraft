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

fn list_in_catalogue(product_hash: &ActionHash) -> ExternResult<()> {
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

fn delivery_for_order(order_hash: &ActionHash) -> ExternResult<Option<Record>> {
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

/// Seller: encrypt the product's file for the buyer and publish the delivery.
/// Call this only after the payment has been checked on Ethereum.
/// Delivering twice returns the existing delivery.
#[hdk_extern]
pub fn deliver_order(order_hash: ActionHash) -> ExternResult<Record> {
    let order_record = get(order_hash.clone(), GetOptions::default())?
        .ok_or(guest("Order not found"))?;
    let order: Order = order_record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(guest("Order has no entry"))?;
    let seller = me()?;
    if order.seller != seller {
        return Err(guest("Only the seller can deliver this order"));
    }
    if let Some(existing) = delivery_for_order(&order_hash)? {
        return Ok(existing);
    }
    // The order may point at an older revision of the product: files hang off the original.
    let original = original_product_hash(&order.product_hash)?;
    let (_, file) = my_product_files(&original)?
        .into_iter()
        .next()
        .ok_or(guest("Attach a file to this product before delivering"))?;
    let buyer = order_record.action().author().clone();
    let key = random_bytes(32)?.into_vec();
    let nonce = random_bytes(24)?.into_vec();
    let ciphertext = XChaCha20Poly1305::new(Key::from_slice(&key))
        .encrypt(XNonce::from_slice(&nonce), file.data.as_ref())
        .map_err(|_| guest("Could not encrypt the file"))?;
    let wrapped_key = ed_25519_x_salsa20_poly1305_encrypt(seller, buyer.clone(), key.into())?;
    let delivery_hash = create_entry(&EntryTypes::Delivery(Delivery {
        order_hash: order_hash.clone(),
        buyer,
        file_name: file.file_name,
        mime: file.mime,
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
    if key.as_ref().len() != 32 || delivery.nonce.len() != 24 {
        return Err(guest("Delivery is malformed"));
    }
    let data = XChaCha20Poly1305::new(Key::from_slice(key.as_ref()))
        .decrypt(XNonce::from_slice(&delivery.nonce), delivery.ciphertext.as_ref())
        .map_err(|_| guest("Could not decrypt the file"))?;
    Ok(Some(OpenedFile {
        file_name: delivery.file_name,
        mime: delivery.mime,
        data,
    }))
}
