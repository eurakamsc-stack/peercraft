use hdi::prelude::*;

/// Product categories the marketplace understands.
/// The first six are digital; the rest are for handmade, physical goods.
/// A category name like "handmade_art". The app and website know the list; the rule only
/// checks the form, so that new categories don't need a new network.
pub fn is_category(s: &str) -> bool {
    (1..=40).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

/// What a product is: a file delivered in the app, or an item shipped by post.
pub const KIND_DIGITAL: &str = "digital";
pub const KIND_PHYSICAL: &str = "physical";

pub const MAX_QUANTITY: u32 = 99;
pub const MAX_ADDRESS_BYTES: usize = 4_000;

pub const MAX_FILE_BYTES: usize = 3_000_000;
pub const MAX_IMAGE_CHARS: usize = 400_000;

/// Picture formats a photo may have (1.0): never SVG or anything a browser could run.
pub const IMAGE_TYPES: [&str; 6] = ["jpeg", "jpg", "png", "webp", "gif", "avif"];

/// A photo as a data URL of an allowed picture format ("data:image/jpeg;base64,...").
pub fn is_image(data: &str) -> bool {
    IMAGE_TYPES.iter().any(|t| {
        data.strip_prefix("data:image/")
            .and_then(|r| r.strip_prefix(t))
            .is_some_and(|r| r.starts_with(";base64,"))
    })
}

/// Empty, or an allowed photo.
pub fn no_image_or_image(data: &str) -> bool {
    data.is_empty() || is_image(data)
}
/// Extra photos kept inside the product besides the cover (each at most MAX_IMAGE_CHARS).
/// Further photos are separate `Media` entries, so a product stays under the entry size limit.
pub const MAX_EXTRA_IMAGES: usize = 4;
/// Photos 6 to 20.
pub const MAX_MORE_PHOTOS: usize = 15;
pub const MAX_VIDEOS: usize = 2;
/// Product options such as "Size" or "Colour": at most 3, each with up to 70 choices.
pub const MAX_OPTIONS: usize = 3;
pub const MAX_OPTION_VALUES: usize = 70;
/// Most combinations (size x colour x fabric) that can have their own price or stock.
pub const MAX_COMBINATIONS: usize = 1_500;
pub const MAX_OPTION_CHARS: usize = 40;
/// Search tags per product, like on most marketplaces.
pub const MAX_TAGS: usize = 13;
pub const MAX_TAG_CHARS: usize = 20;
/// Files a digital product can deliver (each at most MAX_FILE_BYTES).
pub const MAX_PRODUCT_FILES: usize = 5;
/// Longest personalization request and buyer answer.
pub const MAX_PERSONALIZATION_PROMPT: usize = 500;
pub const MAX_PERSONALIZATION_CHARS: usize = 1_024;
/// The buyer's answers and file list, sealed for the seller (see `Order::details`).
pub const MAX_DETAILS_BYTES: usize = 40_000;
/// Shop-wide sale: at most 90 percent off.
pub const MAX_SALE_PERCENT: u8 = 90;
/// Seller reply to a review (kept in the link tag, so it stays small).
pub const MAX_REPLY_BYTES: usize = 900;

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

/// A price that may also be zero (for free shipping). Empty counts as zero.
pub fn is_amount(s: &str) -> bool {
    s.is_empty() || s == "0" || is_price(s)
}

/// Empty shipping means free shipping.
pub fn normalize_amount(s: &str) -> &str {
    if s.is_empty() { "0" } else { s }
}

/// Three uppercase letters, like "USD" or "EUR".
pub fn is_currency(s: &str) -> bool {
    s.len() == 3 && s.chars().all(|c| c.is_ascii_uppercase())
}

/// An https link without spaces, at most 300 bytes.
pub fn is_https_link(s: &str) -> bool {
    s.len() > 8 && s.len() <= 300 && s.starts_with("https://") && !s.chars().any(|c| c.is_whitespace() || c == '"' || c == '<' || c == '>')
}

/// A PayPal.me name: 1 to 20 letters or digits.
pub fn is_paypal_name(s: &str) -> bool {
    !s.is_empty() && s.len() <= 20 && s.chars().all(|c| c.is_ascii_alphanumeric())
}

/// A money amount with at most 2 decimals (card and PayPal prices).
pub fn is_fiat_price(s: &str) -> bool {
    is_price(s) && s.split('.').nth(1).map_or(true, |f| f.len() <= 2)
}

/// 64 lowercase hex characters (a 32-byte hash).
pub fn is_web_ref(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

pub const METHOD_HOT: &str = "hot";
pub const METHOD_CARD: &str = "card";
pub const METHOD_PAYPAL: &str = "paypal";
/// Cash (or any payment) when the buyer picks the item up from the seller.
pub const METHOD_CASH: &str = "cash";

/// Photos a buyer can add to a review.
pub const MAX_REVIEW_PHOTOS: usize = 3;
/// Discount codes a shop can have at once.
pub const MAX_DISCOUNTS: usize = 10;
/// Largest discount a code can give, in percent.
pub const MAX_DISCOUNT_PERCENT: u8 = 90;

/// A discount code: 3 to 20 uppercase letters or digits, like "WELCOME10".
pub fn is_discount_code(s: &str) -> bool {
    (3..=20).contains(&s.len()) && s.chars().all(|c| c.is_ascii_uppercase() || c.is_ascii_digit())
}

/// Two uppercase letters, like "TR" or "US".
pub fn is_country(s: &str) -> bool {
    s.len() == 2 && s.chars().all(|c| c.is_ascii_uppercase())
}

/// Countries with their own shipping price on one product.
pub const MAX_SHIP_RATES: usize = 60;
/// Personalization boxes after the first one.
pub const MAX_EXTRA_PERSONALIZATION: usize = 4;
/// "Buy more, save more" offers per shop.
pub const MAX_BUNDLES: usize = 5;
/// "Buy these together" sets per shop, and items in one set.
pub const MAX_SETS: usize = 10;
pub const MAX_SET_ITEMS: usize = 5;
/// Faster shipping choices the buyer can pay for.
pub const MAX_UPGRADES: usize = 5;
/// Items of a basket that an order can name (for "buy these together" sets).
pub const MAX_BASKET_ITEMS: usize = 50;
/// Largest `more` text of a shop, listing or order, and largest note, in bytes.
pub const MAX_MORE_BYTES: usize = 20_000;
pub const MAX_NOTE_BYTES: usize = 100_000;
/// Listing video: a data URL of at most this many characters (about 2.2 MB of video).
pub const MAX_VIDEO_CHARS: usize = 3_000_000;
/// Automatic offers: sent to buyers who left items in their basket, favourited
/// an item, or just bought something (a thank-you code for next time).
pub const OFFER_KINDS: [&str; 3] = ["cart", "favorite", "thanks"];

/// A money amount ("0", "" or at most 2 decimals) in cents.
pub fn cents(s: &str) -> Option<u64> {
    let s = normalize_amount(s);
    if s != "0" && !is_fiat_price(s) {
        return None;
    }
    let mut parts = s.split('.');
    let whole: u64 = parts.next()?.parse().ok()?;
    let frac = parts.next().unwrap_or("");
    let frac: u64 = format!("{:0<2}", frac).parse().ok()?;
    whole.checked_mul(100)?.checked_add(frac)
}

/// `percent` off an amount, rounded to the nearest cent (halves up, like the web shop).
pub fn percent_off(c: u64, percent: u8) -> u64 {
    (c * (100 - percent.min(100) as u64) + 50) / 100
}

/// Two-letter codes, no repeats.
pub fn are_countries(list: &[String]) -> bool {
    list.len() <= 250 && list.iter().enumerate().all(|(i, c)| is_country(c) && !list[..i].contains(c))
}

/// Cents as a money amount: "0", "12.50".
pub fn format_cents(c: u64) -> String {
    if c == 0 { "0".into() } else { format!("{}.{:02}", c / 100, c % 100) }
}

pub fn char_len(s: &str) -> usize {
    s.chars().count()
}

/// The shop and listing lists are cut into this many parts (1.0), so no single computer
/// holds the links of every listing on the network.
pub const CATALOGUE_SHARDS: u8 = 16;
pub const ALL_PRODUCTS: &str = "all_products";
pub const ALL_STORES: &str = "all_stores";

/// Which part of a list an item belongs to (from its first hash byte).
pub fn catalogue_shard(hash: &ActionHash) -> u8 {
    hash.get_raw_32()[0] % CATALOGUE_SHARDS
}

/// The anchor of one part of a list: "all_products.3".
pub fn catalogue_part(list: &str, shard: u8) -> ExternResult<EntryHash> {
    Path::from(format!("{list}.{shard:x}")).path_entry_hash()
}

/// The anchor of the part an item belongs to.
pub fn catalogue_anchor(list: &str, hash: &ActionHash) -> ExternResult<EntryHash> {
    catalogue_part(list, catalogue_shard(hash))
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

/// "Newest version" links (StoreUpdates, ProductUpdates): only the owner links, from their own
/// first version to a later version they made of it.
pub fn update_link_by_owner(action: &TypedAction<CreateLinkData>) -> ExternResult<Option<String>> {
    let (Some(base), Some(target)) = (
        action.data.base_address.clone().into_action_hash(),
        action.data.target_address.clone().into_action_hash(),
    ) else {
        return Ok(Some("Version links go from an action to an action".into()));
    };
    let first = must_get_valid_record(base.clone())?;
    if first.action().author() != action.author() {
        return Ok(Some("Only the owner can add a new version".into()));
    }
    if !matches!(first.action().data, ActionData::Create(_)) {
        return Ok(Some("Versions hang on the first version".into()));
    }
    // Walk back from the new version to the first one (each step is an update by the same owner).
    let mut at = target;
    for _ in 0..10_000 {
        let rec = must_get_valid_record(at)?;
        if rec.action().author() != action.author() {
            return Ok(Some("Only the owner can add a new version".into()));
        }
        match &rec.action().data {
            ActionData::Update(u) if u.original_action_address == base => return Ok(None),
            ActionData::Update(u) => at = u.original_action_address.clone(),
            _ => return Ok(Some("The new version is not an update of this one".into())),
        }
    }
    Ok(Some("Too many versions".into()))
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
        assert!(is_fiat_price("12.50"));
        assert!(!is_fiat_price("12.505"));
        assert!(is_https_link("https://buy.stripe.com/abc"));
        assert!(!is_https_link("http://x.com"));
        assert!(!is_https_link("https://a b"));
        assert!(is_paypal_name("Bohemilla"));
        assert!(!is_paypal_name("a.b"));
        assert!(is_currency("CAD"));
        assert!(is_amount("0"));
        assert!(is_amount(""));
        assert!(is_amount("12.5"));
        assert!(!is_amount("-1"));
        assert!(is_country("TR"));
        assert!(!is_country("tr"));
        assert!(is_discount_code("WELCOME10"));
        assert!(!is_discount_code("welcome"));
        assert!(!is_discount_code("AB"));
        assert_eq!(cents("12.5"), Some(1250));
        assert_eq!(cents(""), Some(0));
        assert_eq!(cents("3"), Some(300));
        assert_eq!(cents("1.05"), Some(105));
        assert_eq!(cents("1.005"), None);
        assert_eq!(percent_off(1050, 10), 945);
        assert_eq!(percent_off(1005, 50), 503);
        assert!(are_countries(&["CA".into(), "US".into()]));
        assert!(!are_countries(&["CA".into(), "CA".into()]));
    }
    #[test]
    fn addresses() {
        assert!(is_eth_address("0x6c6EE5e31d828De241282B9606C8e98Ea48526E2"));
        assert!(!is_eth_address("0x6c6EE5e31d828De241282B9606C8e98Ea48526E"));
        assert!(is_tx_hash(&format!("0x{}", "a".repeat(64))));
        assert!(!is_tx_hash("0x12"));
    }
}
