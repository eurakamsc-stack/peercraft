pub mod agent_to_orders;
pub use agent_to_orders::*;
pub mod delivery;
pub use delivery::*;
pub mod product_file;
pub use product_file::*;
pub mod review;
pub use review::*;
pub mod order;
pub use order::*;
pub mod product;
pub use product::*;
pub mod store;
pub mod report;
pub use report::*;
pub mod message;
pub use message::*;
pub mod order_event;
pub use order_event::*;
pub mod media;
pub use media::*;
pub mod note;
pub use note::*;
pub mod rules;
pub mod banned;
pub mod props;
pub mod spam;
pub mod moderation;
pub use moderation::*;
pub mod carry;
pub use carry::*;
use hdi::prelude::*;

pub use store::*;

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
    Store(Store),
    Product(Product),
    Order(Order),
    Review(Review),
    #[entry_type(visibility = "private")]
    ProductFile(ProductFile),
    Delivery(Delivery),
    Report(Report),
    Message(Message),
    Media(Media),
    OrderFile(OrderFile),
    OrderEvent(OrderEvent),
    Note(Note),
    CarriedReview(CarriedReview),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
    StoreUpdates,
    StoreToProducts,
    ProductUpdates,
    ProductToOrders,
    ProductToReviews,
    OrderToReviews,
    AllProducts,
    AllStores,
    MyOrders,
    OrderToDeliveries,
    AgentToOrders,
    OrderToReports,
    AgentToReports,
    AllReports,
    HiddenStores,
    AgentToMessages,
    ReviewReplies,
    OrderToEvents,
    Notes,
    /// Hides made by a moderator named in the network settings (1.0).
    Moderation,
    /// Listing -> reviews carried from an earlier network (1.0).
    ProductToCarriedReviews,
}

// Validation you perform during the genesis process. Nobody else on the network performs it, only you.
// There *is no* access to network calls in this callback
#[hdk_extern]
pub fn genesis_self_check(_data: GenesisSelfCheckData) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Valid)
}

// Validation the network performs when you try to join, you can't perform this validation yourself as you are not a member yet.
// There *is* access to network calls in this function
pub fn validate_agent_joining(
    _agent_pub_key: AgentPubKey,
    _membrane_proof: &Option<MembraneProof>,
) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Valid)
}

// This is the unified validation callback for all entries and link types in this integrity zome
// Below is a match template for all of the variants of `DHT Ops` and entry and link types
// Holochain has already performed the following validation for you:
// - The action signature matches on the hash of its content and is signed by its author
// - The previous action exists, has a lower timestamp than the new action, and incremented sequence number
// - The previous action author is the same as the new action author
// - The timestamp of each action is after the DNA's origin time
// - AgentActivity authorities check that the agent hasn't forked their chain
// - The entry hash in the action matches the entry content
// - The entry type in the action matches the entry content
// - The entry size doesn't exceed the maximum entry size (currently 4MB)
// - Private entry types are not included in the Op content, and public entry types are
// - If the `Op` is an update or a delete, the original action exists and is a `Create` or `Update` action
// - If the `Op` is an update, the original entry exists and is of the same type as the new one
// - If the `Op` is a delete link, the original action exists and is a `CreateLink` action
// - Link tags don't exceed the maximum tag size (currently 1KB)
// - Countersigned entries include an action from each required signer
// You can read more about validation here: https://docs.rs/hdi/latest/hdi/index.html#data-validation
#[hdk_extern]
pub fn validate(op: Op) -> ExternResult<ValidateCallbackResult> {
    match op.flattened::<EntryTypes, LinkTypes>()? {
        FlatOp::CreateEntry(create_entry) => match create_entry {
            OpEntry::CreateEntry { app_entry, action } => {
                let create_action: TypedAction<EntryCreationData> = action.into();
                match app_entry {
                    EntryTypes::Store(store) => validate_create_store(create_action, store),
                    EntryTypes::Product(product) => validate_create_product(create_action, product),
                    EntryTypes::Order(order) => validate_create_order(create_action, order),
                    EntryTypes::Review(review) => validate_create_review(create_action, review),
                    EntryTypes::Report(report) => validate_create_report(create_action, report),
                    EntryTypes::Message(message) => validate_create_message(create_action, message),
                    EntryTypes::Media(m) => validate_create_media(m),
                    EntryTypes::OrderFile(f) => validate_create_order_file(f),
                    EntryTypes::OrderEvent(e) => validate_create_order_event(create_action, e),
                    EntryTypes::Note(n) => validate_create_note(n),
                    EntryTypes::CarriedReview(c) => validate_create_carried_review(create_action, c),
                    EntryTypes::ProductFile(product_file) => {
                        validate_create_product_file(create_action, product_file)
                    }
                    EntryTypes::Delivery(delivery) => {
                        validate_create_delivery(create_action, delivery)
                    }
                }
            }
            OpEntry::UpdateEntry {
                app_entry, action, ..
            } => {
                let create_action: TypedAction<EntryCreationData> = action.into();
                match app_entry {
                    EntryTypes::Store(store) => validate_create_store(create_action, store),
                    EntryTypes::Product(product) => validate_create_product(create_action, product),
                    EntryTypes::Order(order) => validate_create_order(create_action, order),
                    EntryTypes::Review(review) => validate_create_review(create_action, review),
                    EntryTypes::Report(report) => validate_create_report(create_action, report),
                    EntryTypes::Message(message) => validate_create_message(create_action, message),
                    EntryTypes::Media(m) => validate_create_media(m),
                    EntryTypes::OrderFile(f) => validate_create_order_file(f),
                    EntryTypes::OrderEvent(e) => validate_create_order_event(create_action, e),
                    EntryTypes::Note(n) => validate_create_note(n),
                    EntryTypes::CarriedReview(c) => validate_create_carried_review(create_action, c),
                    EntryTypes::ProductFile(product_file) => {
                        validate_create_product_file(create_action, product_file)
                    }
                    EntryTypes::Delivery(delivery) => {
                        validate_create_delivery(create_action, delivery)
                    }
                }
            }
            _ => Ok(ValidateCallbackResult::Valid),
        },
        FlatOp::Update(update_entry) => match update_entry {
            OpUpdate::Entry { app_entry, action } => {
                let original_record =
                    must_get_valid_record(action.original_action_address.clone())?;
                let original_action = TypedAction::<EntryCreationData>::try_from_action(
                    original_record.action().clone(),
                )?;
                match app_entry {
                    EntryTypes::Delivery(delivery) => {
                        let original_delivery = match Delivery::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get Delivery from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_delivery(
                            action,
                            delivery,
                            original_action,
                            original_delivery,
                        )
                    }
                    EntryTypes::ProductFile(product_file) => {
                        let original_product_file = match ProductFile::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get ProductFile from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_product_file(
                            action,
                            product_file,
                            original_action,
                            original_product_file,
                        )
                    }
                    EntryTypes::Report(_) => Ok(ValidateCallbackResult::Invalid("Reports cannot be updated".to_string())),
                    EntryTypes::Message(_) => Ok(ValidateCallbackResult::Invalid("Messages cannot be updated".to_string())),
                    EntryTypes::Media(_) | EntryTypes::OrderFile(_) | EntryTypes::OrderEvent(_) | EntryTypes::Note(_) | EntryTypes::CarriedReview(_) => Ok(ValidateCallbackResult::Invalid("Photos, videos, files, order events, notes and carried reviews cannot be updated".to_string())),
                    EntryTypes::Review(review) => {
                        let original_review = match Review::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get Review from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_review(action, review, original_action, original_review)
                    }
                    EntryTypes::Order(order) => {
                        let original_order = match Order::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get Order from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_order(action, order, original_action, original_order)
                    }
                    EntryTypes::Product(product) => {
                        let original_product = match Product::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get Product from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_product(action, product, original_action, original_product)
                    }
                    EntryTypes::Store(store) => {
                        let original_store = match Store::try_from(original_record) {
                            Ok(entry) => entry,
                            Err(e) => {
                                return Ok(ValidateCallbackResult::Invalid(format!(
                                    "Expected to get Store from Record: {e:?}"
                                )));
                            }
                        };
                        validate_update_store(action, store, original_action, original_store)
                    }
                }
            }
            _ => Ok(ValidateCallbackResult::Valid),
        },
        FlatOp::Delete(OpDelete { action }) => {
            let original_record = must_get_valid_record(action.deletes_address.clone())?;
            let original_action = TypedAction::<EntryCreationData>::try_from_action(
                original_record.action().clone(),
            )?;
            let app_entry_type = match original_action.entry_type() {
                EntryType::App(app_entry_type) => app_entry_type,
                _ => {
                    return Ok(ValidateCallbackResult::Valid);
                }
            };
            // Other computers never see a private entry (a product's file): only its author can take it away.
            if *app_entry_type.visibility() == EntryVisibility::Private {
                return validate_delete_own(action, original_action.clone());
            }
            let entry = match original_record.entry().as_option() {
                Some(entry) => entry,
                None => {
                    return Ok(ValidateCallbackResult::Invalid(
                        "Original record for a delete must contain an entry".to_string(),
                    ));
                }
            };
            let original_app_entry = match EntryTypes::deserialize_from_type(
                app_entry_type.zome_index,
                app_entry_type.entry_index,
                entry,
            )? {
                Some(app_entry) => app_entry,
                None => {
                    return Ok(ValidateCallbackResult::Invalid(
                        "Original app entry must be one of the defined entry types for this zome"
                            .to_string(),
                    ));
                }
            };
            match original_app_entry {
                EntryTypes::Delivery(original_delivery) => {
                    validate_delete_delivery(action, original_action, original_delivery)
                }
                EntryTypes::ProductFile(original_product_file) => {
                    validate_delete_product_file(action, original_action, original_product_file)
                }
                EntryTypes::Report(_) => Ok(ValidateCallbackResult::Invalid("Reports cannot be deleted".to_string())),
                EntryTypes::Message(_) => Ok(ValidateCallbackResult::Invalid("Messages cannot be deleted".to_string())),
                EntryTypes::Media(_) | EntryTypes::OrderFile(_) | EntryTypes::OrderEvent(_) | EntryTypes::Note(_) | EntryTypes::CarriedReview(_) => validate_delete_own(action, original_action),
                EntryTypes::Review(original_review) => {
                    validate_delete_review(action, original_action, original_review)
                }
                EntryTypes::Order(original_order) => {
                    validate_delete_order(action, original_action, original_order)
                }
                EntryTypes::Product(original_product) => {
                    validate_delete_product(action, original_action, original_product)
                }
                EntryTypes::Store(original_store) => {
                    validate_delete_store(action, original_action, original_store)
                }
            }
        }
        FlatOp::Link(OpLink::CreateLink { link_type, action }) => match link_type {
            LinkTypes::StoreUpdates => validate_create_link_store_updates(action),
            LinkTypes::StoreToProducts => validate_create_link_store_to_products(action),
            LinkTypes::ProductUpdates => validate_create_link_product_updates(action),
            LinkTypes::ProductToOrders => validate_create_link_product_to_orders(action),
            LinkTypes::ProductToReviews => validate_create_link_product_to_reviews(action),
            LinkTypes::OrderToReviews => validate_create_link_order_to_reviews(action),
            LinkTypes::AllProducts => validate_create_link_all_products(action),
            LinkTypes::AllStores => validate_create_link_all_stores(action),
            LinkTypes::MyOrders => validate_create_link_my_orders(action),
            LinkTypes::OrderToDeliveries => validate_create_link_order_to_deliveries(action),
            LinkTypes::AgentToOrders => validate_create_link_agent_to_orders(action),
            LinkTypes::OrderToEvents => validate_create_link_order_to_events(action),
            LinkTypes::Notes => validate_create_link_notes(action),
            LinkTypes::OrderToReports | LinkTypes::AgentToReports | LinkTypes::AllReports | LinkTypes::HiddenStores => validate_create_link_reports(action),
            LinkTypes::AgentToMessages => validate_create_link_message(action),
            LinkTypes::ReviewReplies => validate_create_link_review_replies(action),
            LinkTypes::Moderation => validate_create_link_moderation(action),
            LinkTypes::ProductToCarriedReviews => validate_create_link_carried_reviews(action),
        },
        FlatOp::Link(OpLink::DeleteLink {
            link_type,
            original_action,
            action,
        }) => match link_type {
            LinkTypes::StoreUpdates => validate_delete_link_store_updates(action, original_action),
            LinkTypes::StoreToProducts => {
                validate_delete_link_store_to_products(action, original_action)
            }
            LinkTypes::ProductUpdates => {
                validate_delete_link_product_updates(action, original_action)
            }
            LinkTypes::ProductToOrders => {
                validate_delete_link_product_to_orders(action, original_action)
            }
            LinkTypes::ProductToReviews => {
                validate_delete_link_product_to_reviews(action, original_action)
            }
            LinkTypes::OrderToReviews => {
                validate_delete_link_order_to_reviews(action, original_action)
            }
            LinkTypes::AllProducts => validate_delete_link_all_products(action, original_action),
            LinkTypes::AllStores => validate_delete_link_all_stores(action, original_action),
            LinkTypes::MyOrders => validate_delete_link_my_orders(action, original_action),
            LinkTypes::OrderToDeliveries => {
                validate_delete_link_order_to_deliveries(action, original_action)
            }
            LinkTypes::AgentToOrders => {
                validate_delete_link_agent_to_orders(action, original_action)
            }
            LinkTypes::OrderToReports | LinkTypes::AgentToReports | LinkTypes::AllReports | LinkTypes::HiddenStores | LinkTypes::AgentToMessages | LinkTypes::ReviewReplies | LinkTypes::OrderToEvents | LinkTypes::Notes | LinkTypes::ProductToCarriedReviews => validate_delete_link_own(action, original_action),
            LinkTypes::Moderation => validate_delete_link_moderation(action, original_action),
        },
        FlatOp::CreateRecord(store_record) => {
            match store_record {
                // Complementary validation to the `CreateEntry` Op, in which the record itself is validated
                // If you want to optimize performance, you can remove the validation for an entry type here and keep it in `CreateEntry`
                // Notice that doing so will cause `must_get_valid_record` for this record to return a valid record even if the `CreateEntry` validation failed
                OpRecord::CreateEntry { app_entry, action } => {
                    let action: TypedAction<EntryCreationData> = action.into();
                    match app_entry {
                        EntryTypes::Store(store) => validate_create_store(action, store),
                        EntryTypes::Product(product) => validate_create_product(action, product),
                        EntryTypes::Order(order) => validate_create_order(action, order),
                        EntryTypes::Review(review) => validate_create_review(action, review),
                        EntryTypes::Report(report) => validate_create_report(action, report),
                        EntryTypes::Message(message) => validate_create_message(action, message),
                        EntryTypes::Media(m) => validate_create_media(m),
                        EntryTypes::OrderFile(f) => validate_create_order_file(f),
                        EntryTypes::OrderEvent(e) => validate_create_order_event(action, e),
                        EntryTypes::Note(n) => validate_create_note(n),
                    EntryTypes::CarriedReview(c) => validate_create_carried_review(action, c),
                        EntryTypes::ProductFile(product_file) => {
                            validate_create_product_file(action, product_file)
                        }
                        EntryTypes::Delivery(delivery) => {
                            validate_create_delivery(action, delivery)
                        }
                    }
                }
                // Complementary validation to the `Update` Op, in which the record itself is validated
                // If you want to optimize performance, you can remove the validation for an entry type here and keep it in `CreateEntry` and in `Update`
                // Notice that doing so will cause `must_get_valid_record` for this record to return a valid record even if the other validations failed
                OpRecord::UpdateEntry {
                    app_entry, action, ..
                } => {
                    let original_record =
                        must_get_valid_record(action.original_action_address.clone())?;
                    let original_action = TypedAction::<EntryCreationData>::try_from_action(
                        original_record.action().clone(),
                    )?;
                    let creation_action: TypedAction<EntryCreationData> = action.clone().into();
                    match app_entry {
                        EntryTypes::Store(store) => {
                            let result = validate_create_store(creation_action, store.clone())?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_store: Option<Store> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_store = match original_store {
                                    Some(store) => store,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_store(
                                    action,
                                    store,
                                    original_action,
                                    original_store,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                        EntryTypes::Product(product) => {
                            let result = validate_create_product(creation_action, product.clone())?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_product: Option<Product> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_product = match original_product {
                                    Some(product) => product,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_product(
                                    action,
                                    product,
                                    original_action,
                                    original_product,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                        EntryTypes::Order(order) => {
                            let result = validate_create_order(creation_action, order.clone())?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_order: Option<Order> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_order = match original_order {
                                    Some(order) => order,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_order(
                                    action,
                                    order,
                                    original_action,
                                    original_order,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                        EntryTypes::Report(_) => Ok(ValidateCallbackResult::Invalid("Reports cannot be updated".to_string())),
                    EntryTypes::Message(_) => Ok(ValidateCallbackResult::Invalid("Messages cannot be updated".to_string())),
                    EntryTypes::Media(_) | EntryTypes::OrderFile(_) | EntryTypes::OrderEvent(_) | EntryTypes::Note(_) | EntryTypes::CarriedReview(_) => Ok(ValidateCallbackResult::Invalid("Photos, videos, files, order events, notes and carried reviews cannot be updated".to_string())),
                        EntryTypes::Review(review) => {
                            let result = validate_create_review(creation_action, review.clone())?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_review: Option<Review> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_review = match original_review {
                                    Some(review) => review,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_review(
                                    action,
                                    review,
                                    original_action,
                                    original_review,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                        EntryTypes::ProductFile(product_file) => {
                            let result = validate_create_product_file(
                                creation_action,
                                product_file.clone(),
                            )?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_product_file: Option<ProductFile> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_product_file = match original_product_file {
                                    Some(product_file) => product_file,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_product_file(
                                    action,
                                    product_file,
                                    original_action,
                                    original_product_file,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                        EntryTypes::Delivery(delivery) => {
                            let result =
                                validate_create_delivery(creation_action, delivery.clone())?;
                            if let ValidateCallbackResult::Valid = result {
                                let original_delivery: Option<Delivery> = original_record
                                    .entry()
                                    .to_app_option()
                                    .map_err(|e| wasm_error!(e))?;
                                let original_delivery = match original_delivery {
                                    Some(delivery) => delivery,
                                    None => {
                                        return Ok(
                                            ValidateCallbackResult::Invalid(
                                                "The updated entry type must be the same as the original entry type"
                                                    .to_string(),
                                            ),
                                        );
                                    }
                                };
                                validate_update_delivery(
                                    action,
                                    delivery,
                                    original_action,
                                    original_delivery,
                                )
                            } else {
                                Ok(result)
                            }
                        }
                    }
                }
                // Complementary validation to the `Delete` Op, in which the record itself is validated
                // If you want to optimize performance, you can remove the validation for an entry type here and keep it in `Delete`
                // Notice that doing so will cause `must_get_valid_record` for this record to return a valid record even if the `Delete` validation failed
                OpRecord::DeleteEntry { action, .. } => {
                    let original_record = must_get_valid_record(action.deletes_address.clone())?;
                    let original_action = TypedAction::<EntryCreationData>::try_from_action(
                        original_record.action().clone(),
                    )?;
                    let app_entry_type = match original_action.entry_type() {
                        EntryType::App(app_entry_type) => app_entry_type,
                        _ => {
                            return Ok(ValidateCallbackResult::Valid);
                        }
                    };
                    if *app_entry_type.visibility() == EntryVisibility::Private {
                        return validate_delete_own(action, original_action.clone());
                    }
                    let entry = match original_record.entry().as_option() {
                        Some(entry) => entry,
                        None => {
                            return Ok(ValidateCallbackResult::Invalid(
                                "Original record for a delete must contain an entry".to_string(),
                            ));
                        }
                    };
                    let original_app_entry = match EntryTypes::deserialize_from_type(
                        app_entry_type.zome_index,
                        app_entry_type.entry_index,
                        entry,
                    )? {
                        Some(app_entry) => app_entry,
                        None => {
                            return Ok(
                                ValidateCallbackResult::Invalid(
                                    "Original app entry must be one of the defined entry types for this zome"
                                        .to_string(),
                                ),
                            );
                        }
                    };
                    match original_app_entry {
                        EntryTypes::Store(original_store) => {
                            validate_delete_store(action, original_action, original_store)
                        }
                        EntryTypes::Product(original_product) => {
                            validate_delete_product(action, original_action, original_product)
                        }
                        EntryTypes::Order(original_order) => {
                            validate_delete_order(action, original_action, original_order)
                        }
                        EntryTypes::Report(_) => Ok(ValidateCallbackResult::Invalid("Reports cannot be deleted".to_string())),
                EntryTypes::Message(_) => Ok(ValidateCallbackResult::Invalid("Messages cannot be deleted".to_string())),
                EntryTypes::Media(_) | EntryTypes::OrderFile(_) | EntryTypes::OrderEvent(_) | EntryTypes::Note(_) | EntryTypes::CarriedReview(_) => validate_delete_own(action, original_action),
                        EntryTypes::Review(original_review) => {
                            validate_delete_review(action, original_action, original_review)
                        }
                        EntryTypes::ProductFile(original_product_file) => {
                            validate_delete_product_file(
                                action,
                                original_action,
                                original_product_file,
                            )
                        }
                        EntryTypes::Delivery(original_delivery) => {
                            validate_delete_delivery(action, original_action, original_delivery)
                        }
                    }
                }
                // Complementary validation to the `Link(OpLink::CreateLink { .. })` Op, in which the record itself is validated
                // If you want to optimize performance, you can remove the validation for a link type here and keep it in `Link`
                // Notice that doing so will cause `must_get_valid_record` for this record to return a valid record even if the `Link` validation failed
                OpRecord::CreateLink { link_type, action } => match link_type {
                    LinkTypes::StoreUpdates => validate_create_link_store_updates(action),
                    LinkTypes::StoreToProducts => validate_create_link_store_to_products(action),
                    LinkTypes::ProductUpdates => validate_create_link_product_updates(action),
                    LinkTypes::ProductToOrders => validate_create_link_product_to_orders(action),
                    LinkTypes::ProductToReviews => validate_create_link_product_to_reviews(action),
                    LinkTypes::OrderToReviews => validate_create_link_order_to_reviews(action),
                    LinkTypes::AllProducts => validate_create_link_all_products(action),
                    LinkTypes::AllStores => validate_create_link_all_stores(action),
                    LinkTypes::MyOrders => validate_create_link_my_orders(action),
                    LinkTypes::OrderToDeliveries => {
                        validate_create_link_order_to_deliveries(action)
                    }
                    LinkTypes::AgentToOrders => validate_create_link_agent_to_orders(action),
                    LinkTypes::OrderToEvents => validate_create_link_order_to_events(action),
            LinkTypes::Notes => validate_create_link_notes(action),
                    LinkTypes::OrderToReports | LinkTypes::AgentToReports | LinkTypes::AllReports | LinkTypes::HiddenStores => validate_create_link_reports(action),
            LinkTypes::AgentToMessages => validate_create_link_message(action),
            LinkTypes::ReviewReplies => validate_create_link_review_replies(action),
            LinkTypes::Moderation => validate_create_link_moderation(action),
            LinkTypes::ProductToCarriedReviews => validate_create_link_carried_reviews(action),
                },
                // Complementary validation to the `Link(OpLink::DeleteLink { .. })` Op, in which the record itself is validated
                // If you want to optimize performance, you can remove the validation for a link type here and keep it in `Link`
                // Notice that doing so will cause `must_get_valid_record` for this record to return a valid record even if the `Link` validation failed
                OpRecord::DeleteLink { action } => {
                    let record = must_get_valid_record(action.link_add_address.clone())?;
                    let create_link =
                        TypedAction::<CreateLinkData>::try_from_action(record.action().clone())?;
                    let link_type = match LinkTypes::from_type(
                        create_link.zome_index,
                        create_link.link_type,
                    )? {
                        Some(lt) => lt,
                        None => {
                            return Ok(ValidateCallbackResult::Valid);
                        }
                    };
                    match link_type {
                        LinkTypes::StoreUpdates => {
                            validate_delete_link_store_updates(action, create_link)
                        }
                        LinkTypes::StoreToProducts => {
                            validate_delete_link_store_to_products(action, create_link)
                        }
                        LinkTypes::ProductUpdates => {
                            validate_delete_link_product_updates(action, create_link)
                        }
                        LinkTypes::ProductToOrders => {
                            validate_delete_link_product_to_orders(action, create_link)
                        }
                        LinkTypes::ProductToReviews => {
                            validate_delete_link_product_to_reviews(action, create_link)
                        }
                        LinkTypes::OrderToReviews => {
                            validate_delete_link_order_to_reviews(action, create_link)
                        }
                        LinkTypes::AllProducts => {
                            validate_delete_link_all_products(action, create_link)
                        }
                        LinkTypes::AllStores => {
                            validate_delete_link_all_stores(action, create_link)
                        }
                        LinkTypes::MyOrders => validate_delete_link_my_orders(action, create_link),
                        LinkTypes::OrderToDeliveries => {
                            validate_delete_link_order_to_deliveries(action, create_link)
                        }
                        LinkTypes::AgentToOrders => {
                            validate_delete_link_agent_to_orders(action, create_link)
                        }
                        LinkTypes::OrderToReports | LinkTypes::AgentToReports | LinkTypes::AllReports | LinkTypes::HiddenStores | LinkTypes::AgentToMessages | LinkTypes::ReviewReplies | LinkTypes::OrderToEvents | LinkTypes::Notes | LinkTypes::ProductToCarriedReviews => validate_delete_link_own(action, create_link),
                        LinkTypes::Moderation => validate_delete_link_moderation(action, create_link),
                    }
                }
                OpRecord::CreatePrivateEntry { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::UpdatePrivateEntry { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::CreateCapClaim { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::CreateCapGrant { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::UpdateCapClaim { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::UpdateCapGrant { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::Dna { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::OpenChain { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::CloseChain { .. } => Ok(ValidateCallbackResult::Valid),
                OpRecord::InitZomesComplete { .. } => Ok(ValidateCallbackResult::Valid),
                _ => Ok(ValidateCallbackResult::Valid),
            }
        }
        FlatOp::AgentActivity(agent_activity) => match agent_activity {
            OpActivity::CreateAgent { agent, action } => {
                let prev = action
                    .prev_action()
                    .ok_or_else(|| {
                        wasm_error!(WasmErrorInner::Guest("expected a prior action".into()))
                    })?
                    .clone();
                let previous_action = must_get_action(prev)?;
                match &previous_action.action().data {
                        ActionData::AgentValidationPkg(
                            AgentValidationPkgData { membrane_proof, .. },
                        ) => validate_agent_joining(agent, membrane_proof),
                        _ => {
                            Ok(
                                ValidateCallbackResult::Invalid(
                                    "The previous action for a `CreateAgent` action must be an `AgentValidationPkg`"
                                        .to_string(),
                                ),
                            )
                        }
                    }
            }
            _ => Ok(ValidateCallbackResult::Valid),
        },
    }
}
