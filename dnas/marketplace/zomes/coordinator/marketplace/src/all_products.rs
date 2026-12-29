use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn get_all_products() -> ExternResult<Vec<Link>> {
    crate::catalogue::list_links(crate::catalogue::ALL_PRODUCTS, LinkTypes::AllProducts)
}
