use hdi::prelude::*;
use crate::rules::*;

#[derive(Clone, PartialEq)]
#[hdk_entry_helper]
pub struct Delivery {
    pub order_hash: ActionHash,
    pub buyer: AgentPubKey,
    pub file_name: String,
    pub mime: String,
    /// One-use file key, boxed for the buyer's agent key (small enough for the keystore).
    pub wrapped_key: XSalsa20Poly1305EncryptedData,
    /// XChaCha20-Poly1305 nonce for the file.
    #[serde(with = "serde_bytes")]
    pub nonce: Vec<u8>,
    /// The file, encrypted in the zome with the one-use key.
    #[serde(with = "serde_bytes")]
    pub ciphertext: Vec<u8>,
    /// Which file this is (0, 1, ...) and how many the order gets. 0 of 0 for a parcel.
    #[serde(default)]
    pub place: u8,
    #[serde(default)]
    pub of: u8,
}

pub fn validate_create_delivery(
    action: TypedAction<EntryCreationData>,
    delivery: Delivery,
) -> ExternResult<ValidateCallbackResult> {
    let (order_record, order): (Record, crate::Order) = get_entry(delivery.order_hash.clone())?;
    if action.author() != &order.seller {
        return invalid("Only the seller can deliver an order");
    }
    if order_record.action().author() != &delivery.buyer {
        return invalid("Delivery must go to the buyer of the order");
    }
    if delivery.of as usize > MAX_PRODUCT_FILES || (delivery.of > 0 && delivery.place >= delivery.of) {
        return invalid("An order can get at most 5 files");
    }
    if delivery.nonce.len() != 24 || delivery.ciphertext.len() > MAX_FILE_BYTES + 16 {
        return invalid("Delivery is malformed or too large");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_update_delivery(
    _action: TypedAction<UpdateData>,
    _delivery: Delivery,
    _original_action: TypedAction<EntryCreationData>,
    _original_delivery: Delivery,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "Deliveries cannot be updated".to_string(),
    ))
}

pub fn validate_delete_delivery(
    _action: TypedAction<DeleteData>,
    _original_action: TypedAction<EntryCreationData>,
    _original_delivery: Delivery,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "Deliveries cannot be deleted".to_string(),
    ))
}

pub fn validate_create_link_order_to_deliveries(
    action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    if let Some(e) = link_target_by_link_author(&action)? {
        return invalid(&e);
    }
    let hash = action.data.target_address.clone().into_action_hash().unwrap();
    let (_, delivery): (Record, crate::Delivery) = get_entry(hash)?;
    if action.data.base_address.clone().into_action_hash() != Some(delivery.order_hash) {
        return invalid("Delivery is for another order");
    }
    Ok(ValidateCallbackResult::Valid)
}

pub fn validate_delete_link_order_to_deliveries(
    _action: TypedAction<DeleteLinkData>,
    _original_action: TypedAction<CreateLinkData>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(
        "OrderToDeliveries links cannot be deleted".to_string(),
    ))
}
