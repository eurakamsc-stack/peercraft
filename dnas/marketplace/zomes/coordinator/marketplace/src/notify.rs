//! Live notices between apps (1.0): when an order, message or review arrives, the other
//! person's app is told at once if it is open, instead of finding out at its next refresh.
//! A notice only names what happened and its hash: the app reads the item itself (so the
//! usual checks apply, and app-to-app team messages still stay out of the inbox).
use hdk::prelude::*;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Notice {
    /// "order", "message" or "review".
    pub kind: String,
    pub about: ActionHash,
}

/// Lets any PeerCraft app send me notices (they carry no private data).
pub fn grant_notices() -> ExternResult<()> {
    let mut functions = std::collections::HashSet::new();
    functions.insert((zome_info()?.name, FunctionName::from("recv_remote_signal")));
    create_cap_grant(CapGrantEntry::new_zome_call_grant(
        "notices".into(),
        GrantConstraint::Unrestricted,
        GrantedFunctions::Listed(functions),
    ))?;
    create_cap_grant(CapGrantEntry::new_direct_signal_grant("notices-direct".into(), GrantConstraint::Unrestricted))?;
    Ok(())
}

/// Best effort: a closed app simply misses the notice and sees the item later.
pub fn notify(to: AgentPubKey, kind: &str, about: ActionHash) {
    let notice = Notice { kind: kind.to_string(), about };
    if let Err(e) = send_remote_signal(notice, vec![to]) {
        debug!("notice not sent: {:?}", e);
    }
}

/// A notice from another app: passed to my own app as a signal.
#[hdk_extern]
pub fn recv_remote_signal(notice: Notice) -> ExternResult<()> {
    if !["order", "message", "review"].contains(&notice.kind.as_str()) {
        return Ok(());
    }
    let from = call_info()?.provenance;
    emit_signal(crate::Signal::Notice { kind: notice.kind, about: notice.about, from })
}
