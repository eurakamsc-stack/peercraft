use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn create_product(product: Product) -> ExternResult<Record> {
    let product_hash = create_entry(&EntryTypes::Product(product.clone()))?;
    create_link(
        product.store_hash.clone(),
        product_hash.clone(),
        LinkTypes::StoreToProducts,
        (),
    )?;
    let record = get(product_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly created Product".to_string())
    ))?;
    // A digital product shows up in the shared catalogue once its file is attached
    // (see `sales::set_product_file`), so buyers never pay for something undeliverable.
    // A physical product is shipped by the seller, so it is listed right away.
    if product.is_physical() {
        crate::sales::list_in_catalogue(&product_hash)?;
    }
    Ok(record)
}

#[hdk_extern]
pub fn get_latest_product(original_product_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(original) = get(original_product_hash.clone(), GetOptions::default())? else {
        return Ok(None);
    };
    let owner = original.action().author().clone();
    // Only the owner's own "newest version" links count (the network also checks this).
    let latest = get_links(
        LinkQuery::try_new(original_product_hash, LinkTypes::ProductUpdates)?,
        GetStrategy::default(),
    )?
    .into_iter()
    .filter(|l| l.author == owner)
    .max_by(|a, b| a.timestamp.cmp(&b.timestamp))
    .and_then(|l| l.target.into_action_hash());
    let Some(latest) = latest else {
        return Ok(Some(original));
    };
    Ok(match get(latest, GetOptions::default())? {
        Some(r) if r.action().author() == &owner => Some(r),
        _ => Some(original),
    })
}

#[hdk_extern]
pub fn get_original_product(original_product_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(details) = get_details(original_product_hash, GetOptions::default())? else {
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
pub fn get_all_revisions_for_product(
    original_product_hash: ActionHash,
) -> ExternResult<Vec<Record>> {
    let Some(original_record) = get_original_product(original_product_hash.clone())? else {
        return Ok(vec![]);
    };
    let owner = original_record.action().author().clone();
    let links = get_links(
        LinkQuery::try_new(original_product_hash.clone(), LinkTypes::ProductUpdates)?,
        GetStrategy::default(),
    )?;
    let get_input: Vec<GetInput> = links
        .into_iter()
        .filter(|l| l.author == owner)
        .map(|link| {
            Ok(GetInput::new(
                link.target
                    .into_action_hash()
                    .ok_or(wasm_error!(WasmErrorInner::Guest(
                        "No action hash associated with link".to_string()
                    )))?
                    .into(),
                GetOptions::default(),
            ))
        })
        .collect::<ExternResult<Vec<GetInput>>>()?;
    let records = HDK.with(|hdk| hdk.borrow().get(get_input))?;
    let mut records: Vec<Record> = records.into_iter().flatten().filter(|r| r.action().author() == &owner).collect();
    records.insert(0, original_record);
    Ok(records)
}

#[derive(Serialize, Deserialize, Debug)]
pub struct UpdateProductInput {
    pub original_product_hash: ActionHash,
    pub previous_product_hash: ActionHash,
    pub updated_product: Product,
}

#[hdk_extern]
pub fn update_product(input: UpdateProductInput) -> ExternResult<Record> {
    let updated_product_hash =
        update_entry(input.previous_product_hash.clone(), &input.updated_product)?;
    create_link(
        input.original_product_hash.clone(),
        updated_product_hash.clone(),
        LinkTypes::ProductUpdates,
        (),
    )?;
    let record = get(updated_product_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly updated Product".to_string())
    ))?;
    Ok(record)
}

#[hdk_extern]
pub fn delete_product(original_product_hash: ActionHash) -> ExternResult<ActionHash> {
    let details = get_details(original_product_hash.clone(), GetOptions::default())?.ok_or(
        wasm_error!(WasmErrorInner::Guest("Product not found".to_string())),
    )?;
    let record = match details {
        Details::Record(details) => Ok(details.record),
        _ => Err(wasm_error!(WasmErrorInner::Guest(
            "Malformed get details response".to_string()
        ))),
    }?;
    let entry = record
        .entry()
        .as_option()
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "Product record has no entry".to_string()
        )))?;
    let product = <Product>::try_from(entry)?;
    let links = get_links(
        LinkQuery::try_new(product.store_hash.clone(), LinkTypes::StoreToProducts)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(action_hash) = link.target.into_action_hash() {
            if action_hash == original_product_hash {
                delete_link(link.create_link_hash, GetOptions::default())?;
            }
        }
    }
    let path = Path::from("all_products");
    let links = get_links(
        LinkQuery::try_new(path.path_entry_hash()?, LinkTypes::AllProducts)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(hash) = link.target.into_action_hash() {
            if hash == original_product_hash {
                delete_link(link.create_link_hash, GetOptions::default())?;
            }
        }
    }
    delete_entry(original_product_hash)
}

#[hdk_extern]
pub fn get_all_deletes_for_product(
    original_product_hash: ActionHash,
) -> ExternResult<Option<Vec<SignedActionHashed>>> {
    let Some(details) = get_details(original_product_hash, GetOptions::default())? else {
        return Ok(None);
    };
    match details {
        Details::Entry(_) => Err(wasm_error!(WasmErrorInner::Guest(
            "Malformed details".into()
        ))),
        Details::Record(record_details) => Ok(Some(record_details.deletes)),
    }
}

#[hdk_extern]
pub fn get_oldest_delete_for_product(
    original_product_hash: ActionHash,
) -> ExternResult<Option<SignedActionHashed>> {
    let Some(mut deletes) = get_all_deletes_for_product(original_product_hash)? else {
        return Ok(None);
    };
    deletes.sort_by(|delete_a, delete_b| {
        delete_a
            .action()
            .timestamp()
            .cmp(&delete_b.action().timestamp())
    });
    Ok(deletes.first().cloned())
}

#[hdk_extern]
pub fn get_products_for_store(store_hash: ActionHash) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(store_hash, LinkTypes::StoreToProducts)?,
        GetStrategy::default(),
    )
}

#[hdk_extern]
pub fn get_deleted_products_for_store(
    store_hash: ActionHash,
) -> ExternResult<Vec<(SignedActionHashed, Vec<SignedActionHashed>)>> {
    let details = get_links_details(
        LinkQuery::try_new(store_hash, LinkTypes::StoreToProducts)?,
        GetStrategy::default(),
    )?;
    Ok(details
        .into_inner()
        .into_iter()
        .filter(|(_link, deletes)| !deletes.is_empty())
        .collect())
}

/// Seller: store a photo or video (data: URL); the product then names it by the returned hash.
#[hdk_extern]
pub fn add_media(data: String) -> ExternResult<ActionHash> {
    create_entry(&EntryTypes::Media(Media { data }))
}

/// A photo or video by hash; None while it is still on its way to this computer.
#[hdk_extern]
pub fn get_media(hash: ActionHash) -> ExternResult<Option<String>> {
    Ok(get(hash, GetOptions::default())?
        .and_then(|r| r.entry().to_app_option::<Media>().ok().flatten())
        .map(|m| m.data))
}
