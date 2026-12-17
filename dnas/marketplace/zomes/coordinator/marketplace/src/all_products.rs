use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn get_all_products() -> ExternResult<Vec<Link>> {
    let path = Path::from("all_products");
    get_links(
        LinkQuery::try_new(path.path_entry_hash()?, LinkTypes::AllProducts)?,
        GetStrategy::default(),
    )
}
