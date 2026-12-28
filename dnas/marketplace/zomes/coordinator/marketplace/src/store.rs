use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn create_store(store: Store) -> ExternResult<Record> {
    let store_hash = create_entry(&EntryTypes::Store(store.clone()))?;
    let record = get(store_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly created Store".to_string())
    ))?;
    let path = Path::from("all_stores");
    create_link(
        path.path_entry_hash()?,
        store_hash.clone(),
        LinkTypes::AllStores,
        (),
    )?;
    Ok(record)
}

#[hdk_extern]
pub fn get_latest_store(original_store_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(original) = get(original_store_hash.clone(), GetOptions::default())? else {
        return Ok(None);
    };
    let owner = original.action().author().clone();
    // Only the owner's own "newest version" links count (the network also checks this).
    let latest = get_links(
        LinkQuery::try_new(original_store_hash, LinkTypes::StoreUpdates)?,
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
pub fn get_original_store(original_store_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(details) = get_details(original_store_hash, GetOptions::default())? else {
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
pub fn get_all_revisions_for_store(original_store_hash: ActionHash) -> ExternResult<Vec<Record>> {
    let Some(original_record) = get_original_store(original_store_hash.clone())? else {
        return Ok(vec![]);
    };
    let owner = original_record.action().author().clone();
    let links = get_links(
        LinkQuery::try_new(original_store_hash.clone(), LinkTypes::StoreUpdates)?,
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
pub struct UpdateStoreInput {
    pub original_store_hash: ActionHash,
    pub previous_store_hash: ActionHash,
    pub updated_store: Store,
}

#[hdk_extern]
pub fn update_store(input: UpdateStoreInput) -> ExternResult<Record> {
    let updated_store_hash = update_entry(input.previous_store_hash.clone(), &input.updated_store)?;
    create_link(
        input.original_store_hash.clone(),
        updated_store_hash.clone(),
        LinkTypes::StoreUpdates,
        (),
    )?;
    let record = get(updated_store_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly updated Store".to_string())
    ))?;
    Ok(record)
}

#[hdk_extern]
pub fn delete_store(original_store_hash: ActionHash) -> ExternResult<ActionHash> {
    let path = Path::from("all_stores");
    let links = get_links(
        LinkQuery::try_new(path.path_entry_hash()?, LinkTypes::AllStores)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(hash) = link.target.into_action_hash() {
            if hash == original_store_hash {
                delete_link(link.create_link_hash, GetOptions::default())?;
            }
        }
    }
    delete_entry(original_store_hash)
}

#[hdk_extern]
pub fn get_all_deletes_for_store(
    original_store_hash: ActionHash,
) -> ExternResult<Option<Vec<SignedActionHashed>>> {
    let Some(details) = get_details(original_store_hash, GetOptions::default())? else {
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
pub fn get_oldest_delete_for_store(
    original_store_hash: ActionHash,
) -> ExternResult<Option<SignedActionHashed>> {
    let Some(mut deletes) = get_all_deletes_for_store(original_store_hash)? else {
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
