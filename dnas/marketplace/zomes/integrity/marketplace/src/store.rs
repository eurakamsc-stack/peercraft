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
    /// Percent off the item price (not shipping), 1 to 90.
    pub percent: u8,
}

impl Store {
    /// Percent off a code gives in this shop (discount codes and automatic offers).
    pub fn code_percent(&self, code: &str) -> Option<u8> {
        self.discounts.iter().find(|d| d.code == code).map(|d| d.percent)
            .or_else(|| self.offers.iter().find(|o| o.code == code).map(|o| o.percent))
    }
    /// Best "buy more, save more" percent for a basket of this size and total (cents).
    pub fn bundle_for(&self, items: u32, total_cents: u64) -> u8 {
        self.bundles.iter()
            .filter(|b| (b.min_items > 0 && items >= b.min_items) || (!b.min_amount.is_empty() && cents(&b.min_amount).map_or(false, |m| total_cents >= m)))
            .map(|b| b.percent).max().unwrap_or(0)
    }
    /// Sale percent in force at this time (microseconds since 1970).
    pub fn sale_at(&self, micros: i64) -> u8 {
        if self.sale_percent == 0 || (self.sale_until > 0 && micros / 1000 > self.sale_until) { 0 } else { self.sale_percent }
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
        if d.percent == 0 || d.percent > MAX_DISCOUNT_PERCENT {
            return invalid("A discount must be between 1 and 90 percent");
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
        if (b.min_items == 0) == by_amount || b.min_items > 1000 || (by_amount && !is_fiat_price(&b.min_amount)) {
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
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_store(
    _action: TypedAction<EntryCreationData>,
    store: Store,
) -> ExternResult<ValidateCallbackResult> {
    validate_store_fields(&store)
}

fn validate_store_fields(store: &Store) -> ExternResult<ValidateCallbackResult> {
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
    if char_len(&store.announcement) > 2000 || char_len(&store.policies) > 5000 {
        return invalid("Shop announcement or policies are too long");
    }
    if store.sale_percent > MAX_SALE_PERCENT || store.sale_until < 0 {
        return invalid("A sale must be between 1 and 90 percent");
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
    let _: (Record, crate::Store) = get_entry(hash)?;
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
