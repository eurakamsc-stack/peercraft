use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Store {
    pub name: String,
    pub description: String,
    pub wallet_address: String,
    pub logo: String,
    /// Currency for card and PayPal prices, like "USD". Needed when either is set.
    #[serde(default)]
    pub currency: String,
    /// The seller's own card payment link (Stripe Payment Link or similar).
    #[serde(default)]
    pub card_link: String,
    /// The seller's PayPal.me name.
    #[serde(default)]
    pub paypal_me: String,
    /// Wide cover photo at the top of the shop page.
    #[serde(default)]
    pub banner: String,
    /// Short line under the shop name, like "Handmade beaded jewellery".
    #[serde(default)]
    pub tagline: String,
    /// Where the shop is, like "Montreal, Canada".
    #[serde(default)]
    pub location: String,
    /// Shop announcement shown on the shop page (sales, holidays).
    #[serde(default)]
    pub announcement: String,
    /// Shop policies: shipping, returns and exchanges.
    #[serde(default)]
    pub policies: String,
    /// The seller's own sections, like "Custom necklaces" (products pick one).
    #[serde(default)]
    pub sections: Vec<String>,
    /// Where buyers can pick items up and pay in person, like "Kadıköy, Istanbul".
    /// Empty means no pickup.
    #[serde(default)]
    pub pickup: String,
    /// Discount codes buyers can enter at checkout.
    #[serde(default)]
    pub discounts: Vec<Discount>,
    /// Shop-wide sale: percent off every item (card, PayPal, pickup). 0 means no sale.
    #[serde(default)]
    pub sale_percent: u8,
    /// When the sale ends (milliseconds since 1970). 0 means until the seller stops it.
    #[serde(default)]
    pub sale_until: i64,
    /// When the sale starts (milliseconds since 1970). 0 means at once.
    #[serde(default)]
    pub sale_from: i64,
    /// The sale is only for orders shipped to these countries; empty means everyone.
    #[serde(default)]
    pub sale_countries: Vec<String>,
    /// Vacation mode: the shop stays visible but takes no orders.
    #[serde(default)]
    pub vacation: bool,
    #[serde(default)]
    pub vacation_note: String,
    /// Buyers may ask for a custom (made-to-order) item through a message.
    #[serde(default)]
    pub custom_orders: bool,
    /// Smallest basket total (items, before shipping) for card/PayPal/pickup orders; "" = none.
    #[serde(default)]
    pub min_order: String,
    /// "Buy more, save more": percent off when the basket from this shop is big enough.
    #[serde(default)]
    pub bundles: Vec<Bundle>,
    /// Automatic offers (codes the app and website show at the right moment).
    #[serde(default)]
    pub offers: Vec<Offer>,
    /// "Buy these together": percent off when the basket holds every item of the set.
    #[serde(default)]
    pub sets: Vec<ItemSet>,
    /// Standard shipping is free from this basket total (items before discounts); "" = never.
    #[serde(default)]
    pub free_ship_over: String,
    /// Free shipping from a basket total is only for these countries; empty means everywhere.
    #[serde(default)]
    pub free_ship_countries: Vec<String>,
    /// Faster shipping the buyer can choose and pay extra for.
    #[serde(default)]
    pub ship_upgrades: Vec<ShipUpgrade>,
    /// The buyer can ask for gift wrapping, at this price ("0" is free); "" = not offered.
    #[serde(default)]
    pub gift_wrap_price: String,
    /// Room for later features (JSON text the app and website agree on); no price rule reads it.
    #[serde(default)]
    pub more: String,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct ItemSet {
    /// Like "Necklace and earrings". May be empty.
    #[serde(default)]
    pub name: String,
    /// The first version of each product.
    pub products: Vec<ActionHash>,
    pub percent: u8,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct ShipUpgrade {
    /// Like "Express (2 days)".
    pub name: String,
    /// Added to the shipping price for the first item...
    pub price: String,
    /// ...and for each further item of the basket ("" is free).
    #[serde(default)]
    pub extra: String,
    /// Offered only for these countries; empty means everywhere.
    #[serde(default)]
    pub countries: Vec<String>,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Bundle {
    /// At least this many items from the shop (0 = not used)...
    #[serde(default)]
    pub min_items: u32,
    /// ...or at least this basket total in the shop currency ("" = not used).
    #[serde(default)]
    pub min_amount: String,
    pub percent: u8,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Offer {
    /// "cart" (left in the basket), "favorite" (favourited an item) or "thanks" (after buying).
    pub kind: String,
    pub code: String,
    pub percent: u8,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct Discount {
    /// Like "WELCOME10": uppercase letters and digits.
    pub code: String,
    /// Percent off the item price (not shipping), 1 to 90. 0 when the code gives an
    /// amount off or free shipping instead: a code gives exactly one of the three.
    #[serde(default)]
    pub percent: u8,
    /// Amount off the basket, in the shop currency, like "5.00".
    #[serde(default)]
    pub amount: String,
    /// Free standard shipping.
    #[serde(default)]
    pub free_shipping: bool,
    /// First and last moment the code works (milliseconds since 1970); 0 means no limit.
    #[serde(default)]
    pub starts: i64,
    #[serde(default)]
    pub ends: i64,
    /// Smallest basket total (items before discounts); "" = none.
    #[serde(default)]
    pub min_total: String,
    /// How many orders may use the code; 0 means no limit. The network can't count orders
    /// in one place, so this is checked when an order is placed, not in validation.
    #[serde(default)]
    pub max_uses: u32,
}

impl Discount {
    /// Does the code work at this time (microseconds since 1970)?
    pub fn is_on(&self, micros: i64) -> bool {
        let ms = micros / 1000;
        (self.starts == 0 || ms >= self.starts) && (self.ends == 0 || ms <= self.ends)
    }
    /// The part of an amount-off code that falls on one order of a basket, in cents:
    /// smallest and largest value allowed (they differ by a cent when it doesn't divide).
    pub fn share(&self, own: u64, total: u64) -> (u64, u64) {
        let amount = cents(&self.amount).unwrap_or(0);
        if amount == 0 || total == 0 {
            return (0, 0);
        }
        let part = amount.min(total) as u128 * own as u128;
        ((part / total as u128) as u64, part.div_ceil(total as u128) as u64)
    }
}

impl Store {
    /// What a code gives in this shop (discount codes and automatic offers).
    pub fn code(&self, code: &str) -> Option<Discount> {
        self.discounts.iter().find(|d| d.code == code).cloned().or_else(|| {
            self.offers.iter().find(|o| o.code == code).map(|o| Discount {
                code: o.code.clone(),
                percent: o.percent,
                amount: String::new(),
                free_shipping: false,
                starts: 0,
                ends: 0,
                min_total: String::new(),
                max_uses: 0,
            })
        })
    }
    /// Best "buy more, save more" percent for a basket of this size and total (cents).
    pub fn bundle_for(&self, items: u32, total_cents: u64) -> u8 {
        self.bundles.iter()
            .filter(|b| (b.min_items > 0 && items >= b.min_items) || (!b.min_amount.is_empty() && cents(&b.min_amount).map_or(false, |m| total_cents >= m)))
            .map(|b| b.percent).max().unwrap_or(0)
    }
    /// Best "buy these together" percent for this product in a basket with these products.
    pub fn set_for(&self, product: &ActionHash, basket: &[ActionHash]) -> u8 {
        self.sets.iter()
            .filter(|s| s.products.contains(product) && s.products.iter().all(|p| p == product || basket.contains(p)))
            .map(|s| s.percent).max().unwrap_or(0)
    }
    /// Sale percent in force at this time (microseconds since 1970), for this country
    /// ("" when nothing is shipped or the country isn't known).
    pub fn sale_at(&self, micros: i64, country: &str) -> u8 {
        let ms = micros / 1000;
        let on = ms >= self.sale_from && (self.sale_until == 0 || ms <= self.sale_until);
        let here = self.sale_countries.is_empty() || self.sale_countries.iter().any(|c| c == country);
        if on && here { self.sale_percent } else { 0 }
    }
    /// Is standard shipping free for this basket total (cents) and country?
    pub fn ships_free(&self, total: u64, country: &str) -> bool {
        !self.free_ship_over.is_empty()
            && cents(&self.free_ship_over).map_or(false, |over| total >= over)
            && (self.free_ship_countries.is_empty() || self.free_ship_countries.iter().any(|c| c == country))
    }
    /// A faster shipping choice, if the shop offers it for this country.
    pub fn upgrade(&self, name: &str, country: &str) -> Option<&ShipUpgrade> {
        self.ship_upgrades.iter().find(|u| u.name == name && (u.countries.is_empty() || u.countries.iter().any(|c| c == country)))
    }
    pub fn accepts(&self, method: &str) -> bool {
        match method {
            METHOD_CARD => !self.card_link.is_empty(),
            METHOD_PAYPAL => !self.paypal_me.is_empty(),
            METHOD_CASH => !self.pickup.is_empty(),
            _ => !self.wallet_address.is_empty(),
        }
    }
}

pub fn validate_store_payment(store: &Store) -> ExternResult<ValidateCallbackResult> {
    if !store.wallet_address.is_empty() && !is_eth_address(&store.wallet_address) {
        return invalid("Wallet address must look like 0x followed by 40 hex characters");
    }
    if !store.card_link.is_empty() && !is_https_link(&store.card_link) {
        return invalid("Card payment link must be an https link");
    }
    if !store.paypal_me.is_empty() && !is_paypal_name(&store.paypal_me) {
        return invalid("PayPal.me name can only have letters and digits");
    }
    if char_len(&store.pickup) > 200 || store.pickup.trim() != store.pickup {
        return invalid("Pickup place must be at most 200 characters");
    }
    // A shop may be saved before it has a way to get paid: it just can't take orders yet.
    if (!store.currency.is_empty() || !store.card_link.is_empty() || !store.paypal_me.is_empty() || !store.pickup.is_empty()) && !is_currency(&store.currency) {
        return invalid("Choose a currency for card, PayPal and pickup payments");
    }
    if store.discounts.len() > MAX_DISCOUNTS {
        return invalid("A shop can have at most 10 discount codes");
    }
    for (i, d) in store.discounts.iter().enumerate() {
        if !is_discount_code(&d.code) {
            return invalid("Discount codes are 3 to 20 capital letters or digits");
        }
        if d.percent > MAX_DISCOUNT_PERCENT {
            return invalid("A discount must be between 1 and 90 percent");
        }
        if !d.amount.is_empty() && !is_fiat_price(&d.amount) {
            return invalid("The amount off must have at most 2 decimals");
        }
        if (d.percent > 0) as u8 + (!d.amount.is_empty()) as u8 + d.free_shipping as u8 != 1 {
            return invalid("A code gives a percent off, an amount off or free shipping");
        }
        if d.starts < 0 || d.ends < 0 || (d.ends > 0 && d.ends <= d.starts) {
            return invalid("The end of a discount must be after its start");
        }
        if !d.min_total.is_empty() && !is_fiat_price(&d.min_total) {
            return invalid("Minimum order must be an amount with at most 2 decimals");
        }
        if d.max_uses > 1_000_000 {
            return invalid("The number of uses is too large");
        }
        if store.discounts[..i].iter().any(|o| o.code == d.code) {
            return invalid("Discount codes must be different");
        }
    }
    if !store.min_order.is_empty() && !is_fiat_price(&store.min_order) {
        return invalid("Minimum order must be an amount with at most 2 decimals");
    }
    if store.bundles.len() > MAX_BUNDLES {
        return invalid("A shop can have at most 5 buy-more offers");
    }
    for b in &store.bundles {
        let by_amount = !b.min_amount.is_empty();
        if (b.min_items != 0) == by_amount || b.min_items > 1000 || (by_amount && !is_fiat_price(&b.min_amount)) {
            return invalid("A buy-more offer needs a number of items or a basket amount");
        }
        if b.percent == 0 || b.percent > MAX_DISCOUNT_PERCENT {
            return invalid("A discount must be between 1 and 90 percent");
        }
    }
    if store.offers.len() > OFFER_KINDS.len() {
        return invalid("A shop has at most one automatic offer of each kind");
    }
    for (i, o) in store.offers.iter().enumerate() {
        if !OFFER_KINDS.contains(&o.kind.as_str()) || store.offers[..i].iter().any(|x| x.kind == o.kind) {
            return invalid("A shop has at most one automatic offer of each kind");
        }
        if !is_discount_code(&o.code) {
            return invalid("Discount codes are 3 to 20 capital letters or digits");
        }
        if o.percent == 0 || o.percent > MAX_DISCOUNT_PERCENT {
            return invalid("A discount must be between 1 and 90 percent");
        }
        if store.discounts.iter().any(|d| d.code == o.code) || store.offers[..i].iter().any(|x| x.code == o.code) {
            return invalid("Discount codes must be different");
        }
    }
    if store.sets.len() > MAX_SETS {
        return invalid("A shop can have at most 10 buy-together sets");
    }
    for s in &store.sets {
        if s.products.len() < 2 || s.products.len() > MAX_SET_ITEMS || (1..s.products.len()).any(|i| s.products[..i].contains(&s.products[i])) {
            return invalid("A buy-together set has 2 to 5 different items");
        }
        if s.percent == 0 || s.percent > MAX_DISCOUNT_PERCENT {
            return invalid("A discount must be between 1 and 90 percent");
        }
        if char_len(&s.name) > 80 {
            return invalid("The name of a set can have at most 80 characters");
        }
    }
    if !store.free_ship_over.is_empty() && !is_fiat_price(&store.free_ship_over) {
        return invalid("Free shipping needs an amount with at most 2 decimals");
    }
    if !are_countries(&store.free_ship_countries) || !are_countries(&store.sale_countries) {
        return invalid("Countries must be different two-letter codes like CA or US");
    }
    if store.ship_upgrades.len() > MAX_UPGRADES {
        return invalid("A shop can have at most 5 faster shipping choices");
    }
    for (i, u) in store.ship_upgrades.iter().enumerate() {
        let n = char_len(&u.name);
        if n == 0 || n > 60 || u.name.trim() != u.name || store.ship_upgrades[..i].iter().any(|x| x.name == u.name) {
            return invalid("Faster shipping choices need different names of 1 to 60 characters");
        }
        if !is_fiat_price(&u.price) || cents(&u.extra).is_none() || !are_countries(&u.countries) {
            return invalid("Faster shipping needs a price with at most 2 decimals");
        }
    }
    if cents(&store.gift_wrap_price).is_none() {
        return invalid("The gift wrap price must be zero or an amount with at most 2 decimals");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_store(
    _action: TypedAction<EntryCreationData>,
    store: Store,
) -> ExternResult<ValidateCallbackResult> {
    validate_store_fields(&store)
}

fn validate_store_fields(store: &Store) -> ExternResult<ValidateCallbackResult> {
    match validate_store_limits(store)? {
        ValidateCallbackResult::Valid => {}
        other => return Ok(other),
    }
    // Network rule (1.0): a shop's own words are checked like a listing's.
    let sections = store.sections.join(" ; ");
    let sets: Vec<&str> = store.sets.iter().map(|s| s.name.as_str()).collect();
    let upgrades: Vec<&str> = store.ship_upgrades.iter().map(|u| u.name.as_str()).collect();
    let (sets, upgrades) = (sets.join(" ; "), upgrades.join(" ; "));
    crate::banned::check_texts(&[
        &store.name, &store.description, &store.tagline, &store.location, &store.announcement, &store.policies,
        &store.vacation_note, &sections, &sets, &upgrades, &store.more,
    ])
}

fn validate_store_limits(store: &Store) -> ExternResult<ValidateCallbackResult> {
    let n = char_len(store.name.trim());
    if n == 0 || n > 80 {
        return invalid("Store name must be 1 to 80 characters");
    }
    if char_len(&store.description) > 2000 {
        return invalid("Store description is too long");
    }
    if store.logo.len() > MAX_IMAGE_CHARS {
        return invalid("Store logo is too large");
    }
    if store.banner.len() > MAX_IMAGE_CHARS {
        return invalid("Shop cover photo is too large");
    }
    if char_len(&store.tagline) > 120 || char_len(&store.location) > 80 {
        return invalid("Shop tagline or location is too long");
    }
    if store.more.len() > MAX_MORE_BYTES {
        return invalid("The shop holds too much extra information");
    }
    if char_len(&store.announcement) > 2000 || char_len(&store.policies) > 5000 {
        return invalid("Shop announcement or policies are too long");
    }
    if store.sale_percent > MAX_SALE_PERCENT || store.sale_until < 0 || store.sale_from < 0 {
        return invalid("A sale must be between 1 and 90 percent");
    }
    if store.sale_until > 0 && store.sale_until <= store.sale_from {
        return invalid("The end of a sale must be after its start");
    }
    if char_len(&store.vacation_note) > 300 {
        return invalid("Vacation message is too long");
    }
    if store.sections.len() > 20 {
        return invalid("A shop can have at most 20 sections");
    }
    for (i, sec) in store.sections.iter().enumerate() {
        let n = char_len(sec.trim());
        if n == 0 || n > 40 || sec.trim() != sec {
            return invalid("Section names must be 1 to 40 characters");
        }
        if store.sections[..i].contains(sec) {
            return invalid("Section names must be different");
        }
    }
    validate_store_payment(store)
}

pub fn validate_update_store(
    action: TypedAction<UpdateData>,
    store: Store,
    original_action: TypedAction<EntryCreationData>,
    _original_store: Store,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the store owner can update a store");
    }
    validate_store_fields(&store)
}

pub fn validate_delete_store(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
    _original_store: Store,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the store owner can delete a store");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_link_store_updates(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    let action_hash = action
        .data
        .base_address
        .clone()
        .into_action_hash()
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "No action hash associated with link".to_string()
        )))?;
    let record = must_get_valid_record(action_hash)?;
    let _store: crate::Store = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "Linked action must reference an entry".to_string()
        )))?;
    let action_hash = action
        .data
        .target_address
        .clone()
        .into_action_hash()
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "No action hash associated with link".to_string()
        )))?;
    let record = must_get_valid_record(action_hash)?;
    let _store: crate::Store = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "Linked action must reference an entry".to_string()
        )))?;
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_store_updates(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "StoreUpdates links cannot be deleted".to_string(),
    ))
}

pub fn validate_create_link_all_stores(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let _: (Record, crate::Store) = get_entry(hash.clone())?;
    if action.data.base_address != catalogue_anchor(ALL_STORES, &hash)?.into() {
        return invalid("Wrong part of the list");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_all_stores(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return Ok(ValidateCallbackResult::Invalid("Only the link's author can remove it".into()));
    }
    Ok(ValidateCallbackResult::Valid)
}
