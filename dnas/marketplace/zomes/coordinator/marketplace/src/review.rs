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
    if let Some(order) = get(review.order_hash.clone(), GetOptions::default())?.and_then(|r| r.entry().to_app_option::<Order>().ok().flatten()) {
        crate::notify::notify(order.seller, "review", review_hash);
    }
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


#[derive(Serialize, Deserialize, Debug)]
pub struct ReplyInput {
    pub review_hash: ActionHash,
    pub text: String,
}

/// Seller: answer a review publicly. A new reply replaces the old one.
#[hdk_extern]
pub fn reply_to_review(input: ReplyInput) -> ExternResult<()> {
    let text = input.text.trim().to_string();
    if text.is_empty() || text.len() > rules::MAX_REPLY_BYTES {
        return Err(wasm_error!(WasmErrorInner::Guest("Reply must be 1 to about 800 characters".to_string())));
    }
    let me = agent_info()?.agent_initial_pubkey;
    for link in get_links(LinkQuery::try_new(input.review_hash.clone(), LinkTypes::ReviewReplies)?, GetStrategy::default())? {
        if link.author == me {
            delete_link(link.create_link_hash, GetOptions::default())?;
        }
    }
    create_link(input.review_hash, me, LinkTypes::ReviewReplies, LinkTag::new(text.into_bytes()))?;
    Ok(())
}

/// Everyone: the seller's reply to a review, if any.
#[hdk_extern]
pub fn get_review_reply(review_hash: ActionHash) -> ExternResult<Option<String>> {
    Ok(review_reply(&review_hash)?)
}

pub fn review_reply(review_hash: &ActionHash) -> ExternResult<Option<String>> {
    let mut links = get_links(LinkQuery::try_new(review_hash.clone(), LinkTypes::ReviewReplies)?, GetStrategy::default())?;
    links.sort_by_key(|l| std::cmp::Reverse(l.timestamp));
    Ok(links.into_iter().find_map(|l| String::from_utf8(l.tag.0).ok()))
}
