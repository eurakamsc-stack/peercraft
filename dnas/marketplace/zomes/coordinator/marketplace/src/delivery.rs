use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn get_delivery(delivery_hash: ActionHash) -> ExternResult<Option<Record>> {
    let Some(details) = get_details(delivery_hash, GetOptions::default())? else {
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
pub fn get_deliveries_for_order(order_hash: ActionHash) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(order_hash, LinkTypes::OrderToDeliveries)?,
        GetStrategy::default(),
    )
}
