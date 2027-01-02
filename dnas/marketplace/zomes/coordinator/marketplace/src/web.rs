//! Read-only functions for the public web shop window (peer-craft.com).
//!
//! They are called through the Holochain HTTP Gateway, which turns a URL into a
//! zome call and the answer into JSON. Every value here is plain text or numbers
//! so the browser page can use it directly. These functions never write and
//! never return private data (product files, orders, deliveries).

use hdk::prelude::*;
use marketplace_integrity::*;

use crate::product::get_latest_product;
use crate::store::get_latest_store;

/// Most products web_list_products returns, to keep gateway calls fast. The website reads longer
/// lists in parts: web_list_state, then web_products for what is new or changed (web/src/nodelist.js).
const MAX_LIST: usize = 200;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebStore {
    pub id: String,
    /// Who made the shop (the author of its first version): the website checks the shop's
    /// "shop-key" note against this key.
    #[serde(default)]
    pub owner: String,
    pub name: String,
    pub description: String,
    pub logo: String,
    /// Currency for card and PayPal prices ("" when the shop takes HOT only).
    pub currency: String,
    /// Payment methods the shop takes: "hot", "card", "paypal", "cash" (pickup).
    pub methods: Vec<String>,
    /// The seller's own card payment link (https), or "".
    pub card_link: String,
    /// The seller's PayPal.me name, or "".
    pub paypal_me: String,
    /// True when the shop has a cover photo (fetch it with web_store_banner).
    #[serde(default)]
    pub has_banner: bool,
    #[serde(default)]
    pub tagline: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub announcement: String,
    #[serde(default)]
    pub policies: String,
    #[serde(default)]
    pub sections: Vec<String>,
    /// Where buyers can pick items up and pay in person ("" when no pickup).
    #[serde(default)]
    pub pickup: String,
    /// True when the shop has discount codes (check one with web_discount).
    #[serde(default)]
    pub has_discounts: bool,
    /// Shop-wide sale percent (0 = no sale, or it is over) and when it ends (ms, 0 = open).
    #[serde(default)]
    pub sale_percent: u8,
    #[serde(default)]
    pub sale_until: i64,
    /// True when the shop takes no orders right now.
    #[serde(default)]
    pub vacation: bool,
    #[serde(default)]
    pub vacation_note: String,
    /// Buyers can ask for a custom item by message.
    #[serde(default)]
    pub custom_orders: bool,
    /// Smallest items total for an order from this shop ("" = none).
    #[serde(default)]
    pub min_order: String,
    #[serde(default)]
    pub bundles: Vec<Bundle>,
    /// Automatic offers ("cart", "favorite", "thanks") with their codes.
    #[serde(default)]
    pub offers: Vec<Offer>,
    /// When the sale starts (ms, 0 = started) and where it counts (empty = everywhere).
    #[serde(default)]
    pub sale_from: i64,
    #[serde(default)]
    pub sale_countries: Vec<String>,
    /// "Buy these together" sets; the product ids are the ones used in links.
    #[serde(default)]
    pub sets: Vec<WebSet>,
    #[serde(default)]
    pub free_ship_over: String,
    #[serde(default)]
    pub free_ship_countries: Vec<String>,
    #[serde(default)]
    pub ship_upgrades: Vec<ShipUpgrade>,
    #[serde(default)]
    pub gift_wrap_price: String,
    /// Room for later features, as written by the seller's app.
    #[serde(default)]
    pub more: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebSet {
    pub name: String,
    pub products: Vec<String>,
    pub percent: u8,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebProduct {
    /// Hash of the original product action: stable id used in links.
    pub id: String,
    pub title: String,
    pub description: String,
    pub price_hot: String,
    pub category: String,
    pub store: WebStore,
    /// Microseconds since 1970 of the latest edit.
    pub updated_at: i64,
    pub rating_avg: f32,
    pub rating_count: u32,
    /// "physical" or "digital".
    pub kind: String,
    /// Shipping price in HOT ("0" when free; empty for digital products).
    pub shipping_hot: String,
    /// False when the seller tracks stock and none is left.
    pub in_stock: bool,
    /// Countries the seller ships to; empty means worldwide.
    pub ships_to: Vec<String>,
    /// Price in the shop currency for card and PayPal ("" when HOT only).
    pub price_fiat: String,
    /// Shipping in the shop currency ("0" when free; empty when not applicable).
    pub shipping_fiat: String,
    /// Number of photos (cover + extras); fetch photo n with web_product_photo.
    #[serde(default)]
    pub photos: u32,
    /// Choices the buyer makes (e.g. Size), same price for every choice.
    #[serde(default)]
    pub options: Vec<ProductOption>,
    #[serde(default)]
    pub section: String,
    #[serde(default)]
    pub featured: bool,
    #[serde(default)]
    pub tags: Vec<String>,
    /// What the seller asks the buyer to write ("" = no personalization).
    #[serde(default)]
    pub personalization: String,
    #[serde(default)]
    pub personalization_required: bool,
    /// Card/PayPal price per combination of the `price_on` options (empty = same price;
    /// "" inside = that combination is not sold).
    #[serde(default)]
    pub option_prices: Vec<String>,
    /// Work days the seller needs before sending (0 for digital products).
    #[serde(default)]
    pub processing_days: u8,
    /// Items left per combination of the `stock_on` options (empty = not tracked per choice).
    #[serde(default)]
    pub option_stock: Vec<u32>,
    /// Shipping for each additional item (default rate) and per-country prices.
    #[serde(default)]
    pub shipping_extra_fiat: String,
    #[serde(default)]
    pub ship_rates: Vec<ShipRate>,
    #[serde(default)]
    pub extra_personalization: Vec<PersonalizationField>,
    /// Which options the prices and stock follow (empty = the first one).
    #[serde(default)]
    pub price_on: Vec<u8>,
    #[serde(default)]
    pub stock_on: Vec<u8>,
    /// Extra price when the first personalization box is filled in ("" = free).
    #[serde(default)]
    pub personalization_price: String,
    /// Number of videos; fetch video n with web_product_video.
    #[serde(default)]
    pub videos: u32,
    /// Room for later features, as written by the seller's app.
    #[serde(default)]
    pub more: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebReview {
    pub rating: u32,
    pub comment: String,
    pub created_at: i64,
    /// The seller's public answer, or "".
    #[serde(default)]
    pub reply: String,
    /// Written on an earlier PeerCraft network and carried over (1.0).
    #[serde(default)]
    pub carried: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebProductPage {
    pub product: WebProduct,
    pub cover_image: String,
    pub reviews: Vec<WebReview>,
}

fn parse_hash(id: &str) -> ExternResult<ActionHash> {
    ActionHash::try_from(id.to_string())
        .map_err(|_| wasm_error!(WasmErrorInner::Guest("Unknown id".to_string())))
}

fn web_store(store_hash: &ActionHash) -> ExternResult<Option<WebStore>> {
    let Some(record) = get_latest_store(store_hash.clone())? else {
        return Ok(None);
    };
    // The first version's author, never a later one's.
    let owner = get(store_hash.clone(), GetOptions::default())?
        .map(|r| r.action().author().to_string())
        .unwrap_or_default();
    let Some(store) = record.entry().to_app_option::<Store>().ok().flatten() else {
        return Ok(None);
    };
    let methods: Vec<String> = ["hot", "card", "paypal", "cash"].iter().filter(|m| store.accepts(m)).map(|m| m.to_string()).collect();
    let over = store.sale_until > 0 && sys_time()?.as_micros() / 1000 > store.sale_until;
    let sale_percent = if over { 0 } else { store.sale_percent };
    Ok(Some(WebStore {
        id: store_hash.to_string(),
        owner,
        name: store.name,
        description: store.description,
        methods,
        currency: store.currency,
        card_link: store.card_link,
        paypal_me: store.paypal_me,
        logo: store.logo,
        has_banner: !store.banner.is_empty(),
        tagline: store.tagline,
        location: store.location,
        announcement: store.announcement,
        policies: store.policies,
        sections: store.sections,
        pickup: store.pickup,
        has_discounts: !store.discounts.is_empty(),
        sale_percent,
        sale_until: store.sale_until,
        vacation: store.vacation,
        vacation_note: store.vacation_note,
        custom_orders: store.custom_orders,
        min_order: store.min_order,
        bundles: store.bundles,
        offers: store.offers,
        sale_from: store.sale_from,
        sale_countries: store.sale_countries,
        sets: store.sets.into_iter().map(|s| WebSet { name: s.name, percent: s.percent, products: s.products.iter().map(|p| p.to_string()).collect() }).collect(),
        free_ship_over: store.free_ship_over,
        free_ship_countries: store.free_ship_countries,
        ship_upgrades: store.ship_upgrades,
        gift_wrap_price: store.gift_wrap_price,
        more: store.more,
    }))
}

fn reviews(original: &ActionHash, hidden: &std::collections::HashSet<ActionHash>) -> ExternResult<Vec<WebReview>> {
    let links = get_links(
        LinkQuery::try_new(original.clone(), LinkTypes::ProductToReviews)?,
        GetStrategy::default(),
    )?;
    let mut out = Vec::new();
    for link in links {
        let Some(hash) = link.target.into_action_hash() else { continue };
        if hidden.contains(&hash) {
            continue;
        }
        let Some(record) = get(hash, GetOptions::default())? else { continue };
        let Some(review) = record.entry().to_app_option::<Review>().ok().flatten() else {
            continue;
        };
        out.push(WebReview {
            rating: review.rating,
            comment: review.comment,
            created_at: record.action().timestamp().as_micros(),
            reply: crate::review::review_reply(record.action_address())?.unwrap_or_default(),
            carried: false,
        });
    }
    // Reviews from earlier networks, checked by every computer when they were carried over.
    for c in crate::carry::get_carried_reviews(original.clone())? {
        out.push(WebReview {
            rating: c.review.rating,
            comment: c.review.comment,
            created_at: c.written_at,
            reply: String::new(),
            carried: true,
        });
    }
    out.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(out)
}

type Stores = std::collections::HashMap<ActionHash, Option<WebStore>>;

/// Builds the public view of one product, or None if it is gone or hidden.
fn web_product(original: &ActionHash, hidden: &std::collections::HashSet<ActionHash>) -> ExternResult<Option<(WebProduct, String, Vec<WebReview>)>> {
    web_product_of(original, hidden, &mut Stores::new())
}

/// `stores`: shops already read in this call (a list has many products of one shop).
fn web_product_of(original: &ActionHash, hidden: &std::collections::HashSet<ActionHash>, stores: &mut Stores) -> ExternResult<Option<(WebProduct, String, Vec<WebReview>)>> {
    if hidden.contains(original) {
        return Ok(None);
    }
    let Some(record) = get_latest_product(original.clone())? else {
        return Ok(None);
    };
    let Some(product) = record.entry().to_app_option::<Product>().ok().flatten() else {
        return Ok(None);
    };
    if hidden.contains(&product.store_hash) {
        return Ok(None);
    }
    if !stores.contains_key(&product.store_hash) {
        stores.insert(product.store_hash.clone(), web_store(&product.store_hash)?);
    }
    let Some(Some(store)) = stores.get(&product.store_hash).cloned() else {
        return Ok(None);
    };
    let reviews = reviews(original, hidden)?;
    let rating_count = reviews.len() as u32;
    let rating_avg = if rating_count == 0 {
        0.0
    } else {
        reviews.iter().map(|r| r.rating as f32).sum::<f32>() / rating_count as f32
    };
    let physical = product.is_physical();
    let kind = if physical { "physical" } else { "digital" }.to_string();
    let shipping_hot = match (physical, product.shipping_hot.is_empty()) {
        (false, _) => String::new(),
        (true, true) => "0".to_string(),
        (true, false) => product.shipping_hot.clone(),
    };
    let in_stock = product.stock.map_or(true, |n| n > 0) && (product.option_stock.is_empty() || product.option_stock.iter().any(|n| *n > 0));
    let ships_to = product.ships_to.clone();
    let shipping_fiat = match (physical, product.price_fiat.is_empty(), product.shipping_fiat.is_empty()) {
        (true, false, true) => "0".to_string(),
        (true, false, false) => product.shipping_fiat.clone(),
        _ => String::new(),
    };
    Ok(Some((
        WebProduct {
            id: original.to_string(),
            title: product.title,
            description: product.description,
            price_hot: product.price_hot,
            category: product.category,
            store,
            updated_at: record.action().timestamp().as_micros(),
            rating_avg,
            rating_count,
            kind,
            shipping_hot,
            in_stock,
            ships_to,
            price_fiat: product.price_fiat,
            shipping_fiat,
            photos: (!product.cover_image.is_empty()) as u32 + product.images.len() as u32 + product.more_photos.len() as u32,
            videos: product.videos.len() as u32,
            options: product.options,
            section: product.section,
            featured: product.featured,
            tags: product.tags,
            personalization: product.personalization,
            personalization_required: product.personalization_required,
            option_prices: product.option_prices,
            processing_days: product.processing_days,
            option_stock: product.option_stock,
            shipping_extra_fiat: product.shipping_extra_fiat,
            ship_rates: product.ship_rates,
            extra_personalization: product.extra_personalization,
            price_on: product.price_on,
            stock_on: product.stock_on,
            personalization_price: product.personalization_price,
            more: product.more,
        },
        product.cover_image,
        reviews,
    )))
}

/// Products listed in the shared catalogue (only ones with a file attached),
/// newest first, without cover images.
#[hdk_extern]
pub fn web_list_products(_: ()) -> ExternResult<Vec<WebProduct>> {
    let mut links = crate::catalogue::list_links(crate::catalogue::ALL_PRODUCTS, LinkTypes::AllProducts)?;
    links.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    let hidden = crate::report::blocked()?;
    let mut stores = Stores::new();
    for link in links {
        if out.len() >= MAX_LIST {
            break;
        }
        let Some(hash) = link.target.into_action_hash() else { continue };
        if !seen.insert(hash.clone()) {
            continue;
        }
        if let Some((product, _, _)) = web_product_of(&hash, &hidden, &mut stores)? {
            out.push(product);
        }
    }
    Ok(out)
}

/// Every listing and shop with a mark that changes when it changes (new version, review, hide).
#[derive(Serialize, Deserialize, Debug)]
pub struct WebListState {
    /// (id, mark), newest listing first.
    pub products: Vec<(String, String)>,
    pub stores: Vec<(String, String)>,
}

fn marks(list: &str, list_type: LinkTypes, of: Vec<LinkTypes>, hidden: &std::collections::HashSet<ActionHash>) -> ExternResult<Vec<(String, String)>> {
    let mut links = crate::catalogue::list_links(list, list_type)?;
    links.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    let mut seen = std::collections::HashSet::new();
    let ids: Vec<ActionHash> = links
        .into_iter()
        .filter_map(|l| l.target.into_action_hash())
        .filter(|h| !hidden.contains(h) && seen.insert(h.clone()))
        .collect();
    let filter = of.try_into_filter()?;
    let mut out = Vec::with_capacity(ids.len());
    for id in ids {
        let changes = get_links(LinkQuery::new(id.clone(), filter.clone()), GetStrategy::default())?;
        let last = changes.iter().map(|l| l.timestamp.as_micros()).max().unwrap_or(0);
        out.push((id.to_string(), format!("{last}.{}.{}", changes.len(), hidden.len())));
    }
    Ok(out)
}

/// What is listed now, without the listings themselves: quick, however long the list is.
#[hdk_extern]
pub fn web_list_state(_: ()) -> ExternResult<WebListState> {
    use crate::catalogue::{ALL_PRODUCTS, ALL_STORES};
    let hidden = crate::report::blocked()?;
    Ok(WebListState {
        products: marks(ALL_PRODUCTS, LinkTypes::AllProducts, vec![LinkTypes::ProductUpdates, LinkTypes::ProductToReviews, LinkTypes::ProductToCarriedReviews], &hidden)?,
        stores: marks(ALL_STORES, LinkTypes::AllStores, vec![LinkTypes::StoreUpdates], &hidden)?,
    })
}

/// The listings with these ids, as web_list_products gives them (at most 40; gone or hidden ones are left out).
#[hdk_extern]
pub fn web_products(ids: Vec<String>) -> ExternResult<Vec<WebProduct>> {
    let hidden = crate::report::blocked()?;
    let mut stores = Stores::new();
    let mut out = Vec::new();
    for id in ids.iter().take(40) {
        if let Some((product, _, _)) = web_product_of(&parse_hash(id)?, &hidden, &mut stores)? {
            out.push(product);
        }
    }
    Ok(out)
}

/// One product with its cover image and reviews, for the product page.
#[hdk_extern]
pub fn web_get_product(id: String) -> ExternResult<Option<WebProductPage>> {
    let original = parse_hash(&id)?;
    let listed = crate::catalogue::is_listed(crate::catalogue::ALL_PRODUCTS, &original, LinkTypes::AllProducts)?;
    if !listed {
        return Ok(None);
    }
    Ok(web_product(&original, &crate::report::blocked()?)?.map(|(product, cover_image, reviews)| WebProductPage {
        product,
        cover_image,
        reviews,
    }))
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebPhotoInput {
    pub id: String,
    /// 0 is the cover, 1.. the extra photos.
    pub n: u32,
}

fn listed_product(id: &str) -> ExternResult<Option<Product>> {
    let original = parse_hash(id)?;
    let product = get_latest_product(original.clone())?.and_then(|r| r.entry().to_app_option::<Product>().ok().flatten());
    let hidden = crate::report::blocked()?;
    match product {
        Some(p) if !hidden.contains(&p.store_hash) && !hidden.contains(&original) => Ok(Some(p)),
        _ => Ok(None),
    }
}

/// Photo n (a data: URL) of a listed product; "" when there is none.
#[hdk_extern]
pub fn web_product_photo(input: WebPhotoInput) -> ExternResult<String> {
    let Some(p) = listed_product(&input.id)? else {
        return Ok(String::new());
    };
    let inside: Vec<String> = std::iter::once(p.cover_image).filter(|c| !c.is_empty()).chain(p.images).collect();
    let n = input.n as usize;
    if let Some(photo) = inside.get(n) {
        return Ok(photo.clone());
    }
    match p.more_photos.get(n - inside.len()) {
        Some(hash) => Ok(crate::product::get_media(hash.clone())?.filter(|d| d.starts_with("data:image/")).unwrap_or_default()),
        None => Ok(String::new()),
    }
}

/// Video n (a data: URL) of a listed product; "" when there is none.
#[hdk_extern]
pub fn web_product_video(input: WebPhotoInput) -> ExternResult<String> {
    let Some(p) = listed_product(&input.id)? else {
        return Ok(String::new());
    };
    match p.videos.get(input.n as usize) {
        Some(hash) => Ok(crate::product::get_media(hash.clone())?.filter(|d| is_video(d)).unwrap_or_default()),
        None => Ok(String::new()),
    }
}

/// One shop by id, so its page shows even before it has listings; None when unknown or hidden.
#[hdk_extern]
pub fn web_get_store(id: String) -> ExternResult<Option<WebStore>> {
    let hash = parse_hash(&id)?;
    if crate::report::blocked()?.contains(&hash) {
        return Ok(None);
    }
    web_store(&hash)
}

/// Shop cover photo (a data: URL); "" when there is none or the shop is hidden.
#[hdk_extern]
pub fn web_store_banner(id: String) -> ExternResult<String> {
    let hash = parse_hash(&id)?;
    if crate::report::blocked()?.contains(&hash) {
        return Ok(String::new());
    }
    let latest = crate::store::get_latest_store(hash)?;
    Ok(latest
        .and_then(|r| r.entry().to_app_option::<Store>().ok().flatten())
        .map(|s| s.banner)
        .unwrap_or_default())
}

/// Cover image (a data: URL) of a listed product, for product cards.
#[hdk_extern]
pub fn web_product_image(id: String) -> ExternResult<String> {
    let original = parse_hash(&id)?;
    let Some(record) = get_latest_product(original)? else {
        return Ok(String::new());
    };
    Ok(record
        .entry()
        .to_app_option::<Product>()
        .ok()
        .flatten()
        .map(|p| p.cover_image)
        .unwrap_or_default())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebDiscountInput {
    pub product_id: String,
    pub code: String,
}

/// What a discount code gives: percent off, an amount off the basket, or free shipping.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebCode {
    pub code: String,
    pub percent: u8,
    pub amount: String,
    pub free_shipping: bool,
    /// Smallest basket total (items before discounts), "" = none.
    pub min_total: String,
    /// Why it can't be used now: "" (it can), "early", "ended" or "used" (used up).
    pub problem: String,
    /// When it starts (ms), for "early".
    pub starts: i64,
}

/// Percent off a discount code gives on this product's shop (0 when unknown).
#[hdk_extern]
pub fn web_discount(input: WebDiscountInput) -> ExternResult<u8> {
    Ok(web_code(input)?.filter(|c| c.problem.is_empty()).map_or(0, |c| c.percent))
}

/// Look up a discount code on this product's shop. None when there is no such code.
#[hdk_extern]
pub fn web_code(input: WebDiscountInput) -> ExternResult<Option<WebCode>> {
    let Some(latest) = get_latest_product(parse_hash(&input.product_id)?)? else {
        return Ok(None);
    };
    let Some(product) = latest.entry().to_app_option::<Product>().ok().flatten() else {
        return Ok(None);
    };
    let Some(store) = get_latest_store(product.store_hash)?
        .and_then(|r| r.entry().to_app_option::<Store>().ok().flatten())
    else {
        return Ok(None);
    };
    let Some(d) = store.code(&input.code.trim().to_uppercase()) else {
        return Ok(None);
    };
    let problem = crate::order::code_problem(&d, latest.action().author(), "", None)?;
    Ok(Some(WebCode {
        code: d.code,
        percent: d.percent,
        amount: d.amount,
        free_shipping: d.free_shipping,
        min_total: d.min_total,
        problem: problem.into(),
        starts: d.starts,
    }))
}

/// Most sales one shop's count looks at, to keep a gateway call bounded.
const MAX_SALES_SCAN: usize = 3000;

/// What the shop page shows next to the logo: since when the shop is here, and how many sales.
#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebStoreStats {
    /// When the shop was opened on this network (ms). The site keeps the earlier day of a shop
    /// that moved here from an older network.
    pub opened_at: i64,
    /// Items sold: orders the seller sent or shipped, not cancelled or paid back,
    /// and not placed by the shop's own owner. 0 when there are none.
    pub sales: u32,
    /// True when the shop has more orders than were counted (MAX_SALES_SCAN).
    pub more: bool,
}

/// Since when a shop is here and how many items it sold. None when unknown or hidden.
#[hdk_extern]
pub fn web_store_stats(id: String) -> ExternResult<Option<WebStoreStats>> {
    let store_hash = parse_hash(&id)?;
    if crate::report::hidden_stores()?.contains(&store_hash) {
        return Ok(None);
    }
    let Some(first) = get(store_hash.clone(), GetOptions::default())? else {
        return Ok(None);
    };
    if first.entry().to_app_option::<Store>().ok().flatten().is_none() {
        return Ok(None);
    }
    let owner = first.action().author().clone();
    let opened_at = (first.action().timestamp().as_micros() / 1000) as i64;
    let links = get_links(
        LinkQuery::try_new(owner.clone(), LinkTypes::AgentToOrders)?,
        GetStrategy::default(),
    )?;
    let more = links.len() > MAX_SALES_SCAN;
    // Which shop each listing belongs to (the owner may also run another shop).
    let mut shop_of: std::collections::HashMap<ActionHash, bool> = std::collections::HashMap::new();
    let mut seen = std::collections::HashSet::new();
    let mut sales: u32 = 0;
    for hash in links.into_iter().take(MAX_SALES_SCAN).filter_map(|l| l.target.into_action_hash()) {
        if !seen.insert(hash.clone()) {
            continue;
        }
        let Some(record) = get(hash.clone(), GetOptions::default())? else { continue };
        let Some(order) = record.entry().to_app_option::<Order>().ok().flatten() else { continue };
        // A seller buying from their own shop is not a sale.
        if order.seller != owner || record.action().author() == &owner {
            continue;
        }
        let here = match shop_of.get(&order.product_hash) {
            Some(h) => *h,
            None => {
                let h = get(order.product_hash.clone(), GetOptions::default())?
                    .and_then(|r| r.entry().to_app_option::<Product>().ok().flatten())
                    .map(|p| p.store_hash == store_hash)
                    .unwrap_or(false);
                shop_of.insert(order.product_hash.clone(), h);
                h
            }
        };
        if !here || crate::sales::delivery_for_order(&hash)?.is_none() {
            continue;
        }
        if crate::order::events_of(&hash)?.iter().any(|(_, e)| e.kind == EVENT_CANCELLED || e.kind == EVENT_REFUNDED) {
            continue;
        }
        sales = sales.saturating_add(order.quantity.max(1));
    }
    Ok(Some(WebStoreStats { opened_at, sales, more }))
}
