use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct ProductFile {
    pub product_hash: ActionHash,
    pub file_name: String,
    pub mime: String,
    #[serde(with = "serde_bytes")]
    pub data: Vec<u8>,
}

pub fn validate_create_product_file(
    _action: TypedAction<EntryCreationData>,
    file: ProductFile,
) -> ExternResult<ValidateCallbackResult> {
    if file.data.is_empty() || file.data.len() > MAX_FILE_BYTES {
        return invalid("File must be between 1 byte and 3 MB");
    }
    if file.file_name.trim().is_empty() || char_len(&file.file_name) > 200 {
        return invalid("File name is missing or too long");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_product_file(
    _action: TypedAction<UpdateData>,
    _product_file: ProductFile,
    _original_action: TypedAction<EntryCreationData>,
    _original_product_file: ProductFile,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "Product Files cannot be updated".to_string(),
    ))
}

pub fn validate_delete_product_file(
    action: TypedAction<DeleteData>,
    original_action: TypedAction<EntryCreationData>,
    _original_product_file: ProductFile,
) -> ExternResult<ValidateCallbackResult> {
    if action.author() != original_action.author() {
        return invalid("Only the seller can delete a product file");
    }
    Ok(ValidateCallbackResult::Valid)
}
