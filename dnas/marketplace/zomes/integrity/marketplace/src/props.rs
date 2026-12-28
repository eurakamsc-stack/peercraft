//! Settings fixed when a network starts (the DNA's properties in dnas/marketplace/workdir/dna.yaml).
//! Changing them makes a new network, so they are chosen once per big release.
//!
//! - `moderators`: Ed25519 public keys (32 bytes, base64) that may sign a HIDE of a shop, listing,
//!   review or note for everyone (never delete, never touch orders, money or messages); see
//!   moderation.rs. Usually two: the owner's everyday key and a backup kept on paper. Empty means
//!   nobody can: the network has no moderator.
//! - `nodes`: keys of PeerCraft's always-on website nodes. When set, only they may place website
//!   orders (orders with a `web_ref`), and the "one person, too many orders" rule leaves them out,
//!   because a node places the orders of every website buyer.
use hdi::prelude::*;

#[derive(Serialize, Deserialize, SerializedBytes, Debug, Default, Clone)]
pub struct NetworkProps {
    /// Moderator signing keys, base64 (not agent keys: no computer on the network holds them).
    #[serde(default)]
    pub moderators: Vec<String>,
    /// Agent keys written as text ("uhCAk...").
    #[serde(default)]
    pub nodes: Vec<String>,
    /// Merkle root (base64, 32 bytes) of every review on the earlier network, made by the node at
    /// release (carry.rs). Empty: no reviews can be carried onto this network.
    #[serde(default)]
    pub carried_reviews: String,
}

pub fn network_props() -> ExternResult<NetworkProps> {
    let bytes = dna_info()?.modifiers.properties;
    if bytes.bytes().is_empty() {
        return Ok(NetworkProps::default());
    }
    // A network without settings (properties: null) reads as no moderators and no nodes. Settings
    // that don't read are an error, never "no rules": every check then fails, which shows at once.
    if let Ok(()) = <()>::try_from(bytes.clone()) {
        return Ok(NetworkProps::default());
    }
    NetworkProps::try_from(bytes).map_err(|e| wasm_error!(WasmErrorInner::Guest(format!("The network settings don't read: {e}"))))
}

/// An agent key written as text: "u" and the 39 bytes in URL-safe base64.
pub fn agent_text(agent: &AgentPubKey) -> String {
    format!("u{}", encode_base64_url(agent.get_raw_39()))
}

fn in_list(list: &[String], agent: &AgentPubKey) -> bool {
    !list.is_empty() && list.iter().any(|k| k.trim() == agent_text(agent))
}

pub fn is_node(agent: &AgentPubKey) -> ExternResult<bool> {
    Ok(in_list(&network_props()?.nodes, agent))
}

pub fn nodes_named() -> ExternResult<bool> {
    Ok(!network_props()?.nodes.is_empty())
}

const STD: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const URL: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

pub fn encode_base64_url(data: &[u8]) -> String {
    let mut out = String::with_capacity(data.len() * 4 / 3 + 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = ((b[0] as u32) << 16) | ((b[1] as u32) << 8) | b[2] as u32;
        for i in 0..=chunk.len() {
            out.push(URL[((n >> (18 - 6 * i)) & 63) as usize] as char);
        }
    }
    out
}

/// Base64 text (standard or URL-safe, with or without "=") to bytes.
pub fn decode_base64(text: &str) -> Option<Vec<u8>> {
    let val = |c: u8| STD.iter().position(|&x| x == c).or_else(|| URL.iter().position(|&x| x == c));
    let clean: Vec<u8> = text.trim().trim_end_matches('=').bytes().collect();
    if clean.len() % 4 == 1 {
        return None;
    }
    let mut out = Vec::with_capacity(clean.len() * 3 / 4);
    for chunk in clean.chunks(4) {
        let mut n: u32 = 0;
        for (i, c) in chunk.iter().enumerate() {
            n |= (val(*c)? as u32) << (18 - 6 * i);
        }
        let bytes = [(n >> 16) as u8, (n >> 8) as u8, n as u8];
        out.extend_from_slice(&bytes[..chunk.len() - 1]);
    }
    Some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn base64() {
        assert_eq!(decode_base64("aGVsbG8=").unwrap(), b"hello");
        assert_eq!(decode_base64("aGVsbG8").unwrap(), b"hello");
        assert_eq!(encode_base64_url(b"hello"), "aGVsbG8");
        assert_eq!(decode_base64(&encode_base64_url(&[251, 255, 254])).unwrap(), vec![251, 255, 254]);
        assert!(decode_base64("a").is_none());
        assert!(decode_base64("a*b=").is_none());
    }
}
