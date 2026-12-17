use hdk::prelude::*;
use marketplace_integrity::*;

#[hdk_extern]
pub fn get_my_orders(author: AgentPubKey) -> ExternResult<Vec<Link>> {
    get_links(
        LinkQuery::try_new(author, LinkTypes::MyOrders)?,
        GetStrategy::default(),
    )
}
