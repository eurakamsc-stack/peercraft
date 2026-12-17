use hdi::prelude::*;

/// Product categories the marketplace understands.
pub const CATEGORIES: [&str; 6] = ["templates", "ebooks", "music", "fonts", "art", "courses"];

pub const MAX_FILE_BYTES: usize = 3_000_000;
pub const MAX_IMAGE_CHARS: usize = 400_000;

pub fn invalid(msg: &str) -> ExternResult<ValidateCallbackResult> {
    Ok(ValidateCallbackResult::Invalid(msg.to_string()))
}

fn is_hex(s: &str) -> bool {
    s.chars().all(|c| c.is_ascii_hexdigit())
}

/// `0x` followed by 40 hex characters.
pub fn is_eth_address(s: &str) -> bool {
    s.len() == 42 && s.starts_with("0x") && is_hex(&s[2..])
}

/// `0x` followed by 64 hex characters.
pub fn is_tx_hash(s: &str) -> bool {
    s.len() == 66 && s.starts_with("0x") && is_hex(&s[2..])
}

/// A positive decimal amount with at most 18 decimals, e.g. "1200" or "0.5".
pub fn is_price(s: &str) -> bool {
    let mut parts = s.split('.');
    let whole = parts.next().unwrap_or("");
    let frac = parts.next();
    if parts.next().is_some() || whole.is_empty() || whole.len() > 15 {
        return false;
    }
    if !whole.chars().all(|c| c.is_ascii_digit()) {
        return false;
    }
    if let Some(f) = frac {
        if f.is_empty() || f.len() > 18 || !f.chars().all(|c| c.is_ascii_digit()) {
            return false;
        }
    }
    s.chars().any(|c| ('1'..='9').contains(&c))
}

pub fn char_len(s: &str) -> usize {
    s.chars().count()
}

/// Reads the entry of a record that must exist and be valid.
pub fn get_entry<T>(hash: ActionHash) -> ExternResult<(Record, T)>
where
    T: TryFrom<SerializedBytes, Error = SerializedBytesError>,
{
    let record = must_get_valid_record(hash)?;
    let entry: T = record
        .entry()
        .to_app_option()
        .map_err(|e| wasm_error!(e))?
        .ok_or(wasm_error!(WasmErrorInner::Guest(
            "Referenced action must carry an entry".to_string()
        )))?;
    Ok((record, entry))
}

/// The author of the record a link points to must be the link's author.
pub fn link_target_by_link_author(
    action: &TypedAction<CreateLinkData>,
) -> ExternResult<Option<String>> {
    let Some(hash) = action.data.target_address.clone().into_action_hash() else {
        return Ok(Some("Link target must be an action".into()));
    };
    let record = must_get_valid_record(hash)?;
    if record.action().author() != action.author() {
        return Ok(Some("Only the author of an entry can link to it".into()));
    }
    Ok(None)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn prices() {
        assert!(is_price("1200"));
        assert!(is_price("0.5"));
        assert!(!is_price("0"));
        assert!(!is_price("0.000"));
        assert!(!is_price("-1"));
        assert!(!is_price("1."));
        assert!(!is_price("1.2.3"));
        assert!(!is_price(""));
    }
    #[test]
    fn addresses() {
        assert!(is_eth_address("0x6c6EE5e31d828De241282B9606C8e98Ea48526E2"));
        assert!(!is_eth_address("0x6c6EE5e31d828De241282B9606C8e98Ea48526E"));
        assert!(is_tx_hash(&format!("0x{}", "a".repeat(64))));
        assert!(!is_tx_hash("0x12"));
    }
}
