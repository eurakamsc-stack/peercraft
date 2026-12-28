use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn get_all_stores() -> ExternResult<Vec<Link>> {
    crate::catalogue::list_links(crate::catalogue::ALL_STORES, LinkTypes::AllStores)
}
