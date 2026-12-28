//! Reviews carried over from an earlier network: see the integrity zome's carry.rs for the
//! checks. The seller's app reads its history file and calls `carry_review` once per review.
use hdk::prelude::*;
use marketplace_integrity::*;

/// Publishes an old review on one of my listings (first version). Done once per review:
/// calling again with the same review returns the earlier copy.
#[hdk_extern]
pub fn carry_review(carried: CarriedReview) -> ExternResult<ActionHash> {
    let old = carried.review.action_address().clone();
    for link in get_links(LinkQuery::try_new(carried.product_hash.clone(), LinkTypes::ProductToCarriedReviews)?, GetStrategy::default())? {
        let Some(hash) = link.target.into_action_hash() else { continue };
        if let Some(r) = get(hash.clone(), GetOptions::default())? {
            if r.entry().to_app_option::<CarriedReview>().ok().flatten().map(|c| c.review.action_address().clone()) == Some(old.clone()) {
                return Ok(hash);
            }
        }
    }
    let product = carried.product_hash.clone();
    let hash = create_entry(&EntryTypes::CarriedReview(carried))?;
    create_link(product, hash.clone(), LinkTypes::ProductToCarriedReviews, ())?;
    Ok(hash)
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct CarriedView {
    /// The carried entry on this network.
    pub hash: ActionHash,
    /// The review as written on the old network.
    pub review: Review,
    /// When the buyer wrote it (microseconds since 1970).
    pub written_at: i64,
    /// The buyer's key on the old network.
    pub buyer: AgentPubKey,
}

/// The carried reviews of a listing (first version), oldest review first, one per old review.
#[hdk_extern]
pub fn get_carried_reviews(product_hash: ActionHash) -> ExternResult<Vec<CarriedView>> {
    let hidden = crate::catalogue::moderated()?;
    let mut seen = std::collections::HashSet::new();
    let mut out = vec![];
    for link in get_links(LinkQuery::try_new(product_hash, LinkTypes::ProductToCarriedReviews)?, GetStrategy::default())? {
        let Some(hash) = link.target.into_action_hash() else { continue };
        if hidden.contains(&hash) {
            continue;
        }
        let Some(record) = get(hash.clone(), GetOptions::default())? else { continue };
        let Some(c) = record.entry().to_app_option::<CarriedReview>().ok().flatten() else { continue };
        // One per old review, and one per old order.
        if !seen.insert(c.review.action_address().clone()) || !seen.insert(c.order.action_address().clone()) {
            continue;
        }
        let Some(review) = c.review.entry().to_app_option::<Review>().ok().flatten() else { continue };
        out.push(CarriedView {
            hash,
            review,
            written_at: c.review.action().timestamp().as_micros(),
            buyer: c.review.action().author().clone(),
        });
    }
    out.sort_by_key(|v| v.written_at);
    Ok(out)
}
