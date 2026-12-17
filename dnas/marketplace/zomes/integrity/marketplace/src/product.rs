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
}

pub fn validate_create_product(
    action: TypedAction<EntryCreationData>,
    product: Product,
) -> ExternResult<ValidateCallbackResult> {
    let (store_record, _store): (Record, crate::Store) = get_entry(product.store_hash.clone())?;
    if store_record.action().author() != action.author() {
        return invalid("Products can only be added to your own store");
    }
    let n = char_len(product.title.trim());
    if n == 0 || n > 120 {
        return invalid("Product title must be 1 to 120 characters");
    }
    if char_len(&product.description) > 5000 {
        return invalid("Product description is too long");
    }
    if !is_price(&product.price_hot) {
        return invalid("Price must be a positive number of HOT");
    }
    if !CATEGORIES.contains(&product.category.as_str()) {
        return invalid("Unknown product category");
    }
    if product.cover_image.len() > MAX_IMAGE_CHARS {
        return invalid("Cover image is too large");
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
    Ok(ValidateCallbackResult::Valid)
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
