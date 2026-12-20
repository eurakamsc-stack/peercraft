use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Product {
    pub store_hash: ActionHash,
    pub title: String,
    pub description: String,
    pub price_hot: String,
    pub category: String,
    pub cover_image: String,
    /// "digital" (default when empty) or "physical".
    #[serde(default)]
    pub kind: String,
    /// Shipping price in HOT for physical products; empty or "0" means free shipping.
    #[serde(default)]
    pub shipping_hot: String,
    /// Items left; `None` means the seller doesn't track stock.
    #[serde(default)]
    pub stock: Option<u32>,
    /// Countries the seller ships to (ISO codes like "TR"); empty means worldwide.
    #[serde(default)]
    pub ships_to: Vec<String>,
    /// Days the seller needs before shipping.
    #[serde(default)]
    pub processing_days: u8,
    /// Price in the store's currency for card and PayPal; empty means HOT only.
    #[serde(default)]
    pub price_fiat: String,
    /// Shipping in the store's currency (physical products); empty or "0" is free.
    #[serde(default)]
    pub shipping_fiat: String,
    /// More photos after the cover (JPEG data URLs).
    #[serde(default)]
    pub images: Vec<String>,
    /// Choices the buyer makes, e.g. Size: S, M, L. Same price for every choice.
    #[serde(default)]
    pub options: Vec<ProductOption>,
    /// One of the store's sections, or "".
    #[serde(default)]
    pub section: String,
    /// Shown under "Featured" on the shop page.
    #[serde(default)]
    pub featured: bool,
    /// Search words, like "boho", "amethyst".
    #[serde(default)]
    pub tags: Vec<String>,
    /// What the seller asks the buyer to write, like "Name to engrave". Empty means none.
    #[serde(default)]
    pub personalization: String,
    #[serde(default)]
    pub personalization_required: bool,
    /// Price for each choice of the first option (card/PayPal), same order as its values.
    /// Empty means every choice costs `price_fiat`.
    #[serde(default)]
    pub option_prices: Vec<String>,
    /// Items left for each choice of the first option. Empty means not tracked per choice.
    #[serde(default)]
    pub option_stock: Vec<u32>,
    /// Card/PayPal shipping for each additional item (default rate); empty or "0" is free.
    #[serde(default)]
    pub shipping_extra_fiat: String,
    /// Shipping prices for single countries; other countries use the default rate.
    #[serde(default)]
    pub ship_rates: Vec<ShipRate>,
    /// More personalization boxes after the first one.
    #[serde(default)]
    pub extra_personalization: Vec<PersonalizationField>,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct ShipRate {
    /// Two-letter country code, like "US".
    pub country: String,
    /// First item, in the shop currency ("0" = free).
    pub price: String,
    /// Each additional item ("0" or "" = free).
    #[serde(default)]
    pub extra: String,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct PersonalizationField {
    pub prompt: String,
    #[serde(default)]
    pub required: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
pub struct ProductOption {
    pub name: String,
    pub values: Vec<String>,
}

impl Product {
    pub fn is_physical(&self) -> bool {
        self.kind == KIND_PHYSICAL
    }
    /// Index of the buyer's choice for the first option.
    pub fn first_choice(&self, choices: &[String]) -> Option<usize> {
        let o = self.options.first()?;
        o.values.iter().position(|v| Some(v) == choices.first())
    }
    /// Card/PayPal price for these choices.
    pub fn fiat_price_for(&self, choices: &[String]) -> String {
        match self.first_choice(choices) {
            Some(i) if !self.option_prices.is_empty() => self.option_prices[i].clone(),
            _ => self.price_fiat.clone(),
        }
    }
    /// Card/PayPal shipping in cents for this many items sent to this country.
    pub fn shipping_cents(&self, country: &str, units: u32) -> Option<u64> {
        let (first, extra) = match self.ship_rates.iter().find(|r| r.country == country) {
            Some(r) => (cents(&r.price)?, cents(&r.extra)?),
            None => (cents(&self.shipping_fiat)?, cents(&self.shipping_extra_fiat)?),
        };
        first.checked_add(extra.checked_mul(units.max(1) as u64 - 1)?)
    }
    /// Items left for these choices, if tracked.
    pub fn stock_for(&self, choices: &[String]) -> Option<u32> {
        match self.first_choice(choices) {
            Some(i) if !self.option_stock.is_empty() => Some(self.option_stock[i]),
            _ => self.stock,
        }
    }
}

pub fn validate_create_product(
    action: TypedAction<EntryCreationData>,
    product: Product,
) -> ExternResult<ValidateCallbackResult> {
    let (store_record, store): (Record, crate::Store) = get_entry(product.store_hash.clone())?;
    if store_record.action().author() != action.author() {
        return invalid("Products can only be added to your own store");
    }
    if !product.section.is_empty() && !store.sections.contains(&product.section) {
        return invalid("Pick one of your shop's sections");
    }
    validate_product_fields(&product)
}

/// Checks shared by create and update.
fn validate_product_fields(product: &Product) -> ExternResult<ValidateCallbackResult> {
    let n = char_len(product.title.trim());
    if n == 0 || n > 120 {
        return invalid("Product title must be 1 to 120 characters");
    }
    if char_len(&product.description) > 5000 {
        return invalid("Product description is too long");
    }
    if let r @ ValidateCallbackResult::Invalid(_) = validate_product_price(product)? {
        return Ok(r);
    }
    if !CATEGORIES.contains(&product.category.as_str()) {
        return invalid("Unknown product category");
    }
    if product.cover_image.len() > MAX_IMAGE_CHARS {
        return invalid("Cover image is too large");
    }
    if char_len(&product.section) > 40 {
        return invalid("Section names must be 1 to 40 characters");
    }
    if product.images.len() > MAX_EXTRA_IMAGES {
        return invalid("A product can have at most 5 photos");
    }
    if product.images.iter().any(|i| i.len() > MAX_IMAGE_CHARS || !i.starts_with("data:image/")) {
        return invalid("Each photo must be an image of at most 400 KB");
    }
    if let r @ ValidateCallbackResult::Invalid(_) = validate_options(&product.options)? {
        return Ok(r);
    }
    if let r @ ValidateCallbackResult::Invalid(_) = validate_extras(product)? {
        return Ok(r);
    }
    validate_product_shipping(product)
}

fn validate_extras(product: &Product) -> ExternResult<ValidateCallbackResult> {
    if product.tags.len() > MAX_TAGS {
        return invalid("A product can have at most 13 tags");
    }
    for (i, t) in product.tags.iter().enumerate() {
        let n = char_len(t);
        if n == 0 || n > MAX_TAG_CHARS || t.trim() != t || t.to_lowercase() != *t {
            return invalid("Tags must be 1 to 20 lowercase characters");
        }
        if product.tags[..i].contains(t) {
            return invalid("Tags must be different");
        }
    }
    if char_len(&product.personalization) > MAX_PERSONALIZATION_PROMPT || product.personalization.trim() != product.personalization {
        return invalid("Personalization instructions must be at most 200 characters");
    }
    if product.personalization_required && product.personalization.is_empty() {
        return invalid("Write what the buyer should personalize");
    }
    if product.extra_personalization.len() > MAX_EXTRA_PERSONALIZATION {
        return invalid("A product can have at most 5 personalization boxes");
    }
    if !product.extra_personalization.is_empty() && product.personalization.is_empty() {
        return invalid("Fill in the first personalization box first");
    }
    for f in &product.extra_personalization {
        let n = char_len(&f.prompt);
        if n == 0 || n > MAX_PERSONALIZATION_PROMPT || f.prompt.trim() != f.prompt {
            return invalid("Personalization instructions must be 1 to 200 characters");
        }
    }
    let first = product.options.first().map_or(0, |o| o.values.len());
    if !product.option_prices.is_empty() {
        if product.option_prices.len() != first {
            return invalid("Give a price for each choice of the first option");
        }
        if product.price_fiat.is_empty() || !product.option_prices.iter().all(|p| is_fiat_price(p)) {
            return invalid("Choice prices must be amounts with at most 2 decimals");
        }
    }
    if !product.option_stock.is_empty() {
        if product.option_stock.len() != first || !product.is_physical() {
            return invalid("Give a stock number for each choice of the first option");
        }
        if product.option_stock.iter().any(|n| *n > 1_000_000) {
            return invalid("Stock is too large");
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_options(options: &[ProductOption]) -> ExternResult<ValidateCallbackResult> {
    if options.len() > MAX_OPTIONS {
        return invalid("A product can have at most 2 options");
    }
    let ok_text = |s: &str| { let n = char_len(s.trim()); n > 0 && n <= MAX_OPTION_CHARS && s.trim() == s };
    for (i, o) in options.iter().enumerate() {
        if !ok_text(&o.name) {
            return invalid("Option names must be 1 to 40 characters");
        }
        if options[..i].iter().any(|p| p.name.to_lowercase() == o.name.to_lowercase()) {
            return invalid("Option names must be different");
        }
        if o.values.is_empty() || o.values.len() > MAX_OPTION_VALUES {
            return invalid("Each option needs 1 to 30 choices");
        }
        for (j, v) in o.values.iter().enumerate() {
            if !ok_text(v) {
                return invalid("Option choices must be 1 to 40 characters");
            }
            if o.values[..j].contains(v) {
                return invalid("Option choices must be different");
            }
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_product_price(product: &Product) -> ExternResult<ValidateCallbackResult> {
    if !product.price_hot.is_empty() && !is_price(&product.price_hot) {
        return invalid("HOT price must be a positive number");
    }
    if !product.price_fiat.is_empty() && !is_fiat_price(&product.price_fiat) {
        return invalid("Card price must be a positive amount with at most 2 decimals");
    }
    if product.price_hot.is_empty() && product.price_fiat.is_empty() {
        return invalid("Set a price in HOT, in money, or both");
    }
    if !product.shipping_fiat.is_empty() && product.shipping_fiat != "0" && !is_fiat_price(&product.shipping_fiat) {
        return invalid("Card shipping price must be zero or an amount with at most 2 decimals");
    }
    Ok(ValidateCallbackResult::Valid)
}

fn validate_product_shipping(product: &Product) -> ExternResult<ValidateCallbackResult> {
    if !(product.kind.is_empty() || product.kind == KIND_DIGITAL || product.kind == KIND_PHYSICAL) {
        return invalid("Product kind must be digital or physical");
    }
    if !product.is_physical() {
        if !product.shipping_hot.is_empty() || !product.shipping_fiat.is_empty() || !product.ships_to.is_empty()
            || !product.shipping_extra_fiat.is_empty() || !product.ship_rates.is_empty()
        {
            return invalid("Only physical products have shipping");
        }
        return Ok(ValidateCallbackResult::Valid);
    }
    if !is_amount(&product.shipping_hot) {
        return invalid("Shipping price must be zero or a positive number of HOT");
    }
    if product.ships_to.len() > 250 || !product.ships_to.iter().all(|c| is_country(c)) {
        return invalid("Ship-to countries must be two-letter codes like TR or US");
    }
    if product.processing_days > 90 {
        return invalid("Processing time can be at most 90 days");
    }
    if product.stock.map_or(false, |n| n > 1_000_000) {
        return invalid("Stock is too large");
    }
    if !product.shipping_extra_fiat.is_empty() && cents(&product.shipping_extra_fiat).is_none() {
        return invalid("Additional item shipping must be zero or an amount with at most 2 decimals");
    }
    if product.ship_rates.len() > MAX_SHIP_RATES {
        return invalid("A product can have at most 60 country shipping prices");
    }
    for (i, r) in product.ship_rates.iter().enumerate() {
        if !is_country(&r.country) || product.ship_rates[..i].iter().any(|o| o.country == r.country) {
            return invalid("Each country shipping price needs a different two-letter country code");
        }
        if !product.ships_to.is_empty() && !product.ships_to.contains(&r.country) {
            return invalid("You don't ship to one of the countries that has its own price");
        }
        if r.price.is_empty() || cents(&r.price).is_none() || cents(&r.extra).is_none() {
            return invalid("Country shipping prices must be zero or amounts with at most 2 decimals");
        }
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_product(
    action: TypedAction<UpdateData>,
    product: Product,
    original_action: TypedAction<EntryCreationData>,
    original_product: Product,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the seller can update a product");
    }
    if product.store_hash != original_product.store_hash {
        return invalid("A product cannot move to another store");
    }
    if product.is_physical() != original_product.is_physical() {
        return invalid("A product cannot switch between digital and physical");
    }
    validate_product_fields(&product)
}

pub fn validate_delete_product(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
    _original_product: Product,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the seller can delete a product");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_link_store_to_products(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let Some(store_hash) = action.data.base_address.clone().into_action_hash() else {
        return invalid("Link base must be a store");
    };
    let product_hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, product): (Record, crate::Product) = get_entry(product_hash)?;
    if product.store_hash != store_hash {
        return invalid("Product belongs to another store");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_store_to_products(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return Ok(ValidateCallbackResult::Invalid("Only the link's author can remove it".into()));
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_create_link_product_updates(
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
    let _product: crate::Product = record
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
    let _product: crate::Product = record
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

pub fn validate_delete_link_product_updates(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "ProductUpdates links cannot be deleted".to_string(),
    ))
}

pub fn validate_create_link_all_products(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let _: (Record, crate::Product) = get_entry(hash)?;
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_all_products(
    action: TypedAction<DeleteLinkData>,
    original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return Ok(ValidateCallbackResult::Invalid("Only the link's author can remove it".into()));
    }
    Ok(ValidateCallbackResult::Valid)
}
