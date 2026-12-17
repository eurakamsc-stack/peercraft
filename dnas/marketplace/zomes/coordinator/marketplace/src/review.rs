use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn create_review(review: Review) -> ExternResult<Record> {
    let review_hash = create_entry(&EntryTypes::Review(review.clone()))?;
    create_link(
        review.product_hash.clone(),
        review_hash.clone(),
        LinkTypes::ProductToReviews,
        (),
    )?;
    create_link(
        review.order_hash.clone(),
        review_hash.clone(),
        LinkTypes::OrderToReviews,
        (),
    )?;
    let record = get(review_hash.clone(), GetOptions::default())?.ok_or(wasm_error!(
        WasmErrorInner::Guest("Could not find the newly created Review".to_string())
    ))?;
    Ok(record)
}

#[hdk_extern]
pub fn get_review(review_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(details) = get_details(review_hash, GetOptions::default())? else {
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
pub fn delete_review(original_review_hash: ActionHash) -> ExternResult<ActionHash> {
    let details = get_details(original_review_hash.clone(), GetOptions::default())?.ok_or(
        wasm_error!(WasmErrorInner::Guest("Review not found".to_string())),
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
            "Review record has no entry".to_string()
        )))?;
    let review = <Review>::try_from(entry)?;
    let links = get_links(
        LinkQuery::try_new(review.product_hash.clone(), LinkTypes::ProductToReviews)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(action_hash) = link.target.into_action_hash() {
            if action_hash == original_review_hash {
                delete_link(link.create_link_hash, GetOptions::default())?;
            }
        }
    }
    let links = get_links(
        LinkQuery::try_new(review.order_hash.clone(), LinkTypes::OrderToReviews)?,
        GetStrategy::default(),
    )?;
    for link in links {
        if let Some(action_hash) = link.target.into_action_hash() {
            if action_hash == original_review_hash {
                delete_link(link.create_link_hash, GetOptions::default())?;
            }
        }
    }
    delete_entry(original_review_hash)
}

#[hdk_extern]
pub fn get_all_deletes_for_review(
    original_review_hash: ActionHash,
) -> ExternResult<Option<Vec<SignedActionHashed>>> {
    let Some(details) = get_details(original_review_hash, GetOptions::default())? else {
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
pub fn get_oldest_delete_for_review(
    original_review_hash: ActionHash,
) -> ExternResult<Option<SignedActionHashed>> {
    let Some(mut deletes) = get_all_deletes_for_review(original_review_hash)? else {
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
pub fn get_reviews_for_product(product_hash: ActionHash) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(product_hash, LinkTypes::ProductToReviews)?,
        GetStrategy::default(),
    )
}

#[hdk_extern]
pub fn get_deleted_reviews_for_product(
    product_hash: ActionHash,
) -> ExternResult<Vec<(SignedActionHashed, Vec<SignedActionHashed>)>> {
    let details = get_links_details(
        LinkQuery::try_new(product_hash, LinkTypes::ProductToReviews)?,
        GetStrategy::default(),
    )?;
    Ok(details
        .into_inner()
        .into_iter()
        .filter(|(_link, deletes)| !deletes.is_empty())
        .collect())
}

#[hdk_extern]
pub fn get_reviews_for_order(order_hash: ActionHash) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(order_hash, LinkTypes::OrderToReviews)?,
        GetStrategy::default(),
    )
}

#[hdk_extern]
pub fn get_deleted_reviews_for_order(
    order_hash: ActionHash,
) -> ExternResult<Vec<(SignedActionHashed, Vec<SignedActionHashed>)>> {
    let details = get_links_details(
        LinkQuery::try_new(order_hash, LinkTypes::OrderToReviews)?,
        GetStrategy::default(),
    )?;
    Ok(details
        .into_inner()
        .into_iter()
        .filter(|(_link, deletes)| !deletes.is_empty())
        .collect())
}
