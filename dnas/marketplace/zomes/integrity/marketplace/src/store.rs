use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Store {
    pub name: String,
    pub description: String,
    pub wallet_address: String,
    pub logo: String,
}

pub fn validate_create_store(
    _action: TypedAction<EntryCreationData>,
    store: Store,
) -> ExternResult<ValidateCallbackResult> {
    let n = char_len(store.name.trim());
    if n == 0 || n > 80 {
        return invalid("Store name must be 1 to 80 characters");
    }
    if char_len(&store.description) > 2000 {
        return invalid("Store description is too long");
    }
    if !is_eth_address(&store.wallet_address) {
        return invalid("Wallet address must look like 0x followed by 40 hex characters");
    }
    if store.logo.len() > MAX_IMAGE_CHARS {
        return invalid("Store logo is too large");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_store(
    action: TypedAction<UpdateData>,
    _store: Store,
    original_action: TypedAction<EntryCreationData>,
    _original_store: Store,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the store owner can update a store");
    }
    Ok(ValidateCallbackResult::Valid)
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
