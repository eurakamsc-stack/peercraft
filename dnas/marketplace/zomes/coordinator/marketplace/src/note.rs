//! Room for later features: see `note.rs` in the integrity zome.
use hdk::prelude::*;
use marketplace_integrity::*;

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct NoteView {
    pub hash: ActionHash,
    pub author: AgentPubKey,
    /// Microseconds since 1970.
    pub created_at: i64,
    pub kind: String,
    pub body: String,
}

#[derive(Serialize, Deserialize, Debug)]
pub struct NotesQuery {
    /// What the notes are about, or...
    #[serde(default)]
    pub about: Option<ActionHash>,
    /// ...the person who wrote them about themself (None for both = me).
    #[serde(default)]
    pub agent: Option<AgentPubKey>,
    /// Only this kind ("" = every kind).
    #[serde(default)]
    pub kind: String,
}

/// At most this many notes are returned, newest first.
const MAX_NOTES: usize = 200;

#[hdk_extern]
pub fn add_note(note: Note) -> ExternResult<ActionHash> {
    let base: AnyLinkableHash = match &note.about {
        Some(about) => about.clone().into(),
        None => agent_info()?.agent_initial_pubkey.into(),
    };
    let tag = note.kind.clone();
    let hash = create_entry(&EntryTypes::Note(note))?;
    create_link(base, hash.clone(), LinkTypes::Notes, tag.into_bytes())?;
    Ok(hash)
}

fn notes_under(base: AnyLinkableHash, kind: &str) -> ExternResult<Vec<NoteView>> {
    let mut links = get_links(LinkQuery::try_new(base, LinkTypes::Notes)?, GetStrategy::default())?;
    links.sort_by(|a, b| b.timestamp.cmp(&a.timestamp));
    let mut out = Vec::new();
    for link in links {
        if out.len() >= MAX_NOTES {
            break;
        }
        // The tag is only a hint that saves work: the note itself says what kind it is.
        if !kind.is_empty() && link.tag.0 != kind.as_bytes() {
            continue;
        }
        let Some(hash) = link.target.into_action_hash() else { continue };
        let Some(record) = get(hash.clone(), GetOptions::default())? else { continue };
        let Some(note) = record.entry().to_app_option::<Note>().ok().flatten() else { continue };
        if !kind.is_empty() && note.kind != kind {
            continue;
        }
        out.push(NoteView {
            hash,
            author: record.action().author().clone(),
            created_at: record.action().timestamp().as_micros(),
            kind: note.kind,
            body: note.body,
        });
    }
    Ok(out)
}

#[hdk_extern]
pub fn get_notes(query: NotesQuery) -> ExternResult<Vec<NoteView>> {
    let base: AnyLinkableHash = match (query.about, query.agent) {
        (Some(about), _) => about.into(),
        (None, Some(agent)) => agent.into(),
        (None, None) => agent_info()?.agent_initial_pubkey.into(),
    };
    notes_under(base, &query.kind)
}

/// Take one of my own notes away.
#[hdk_extern]
pub fn delete_note(hash: ActionHash) -> ExternResult<()> {
    let Some(record) = get(hash.clone(), GetOptions::default())? else {
        return Ok(());
    };
    let note: Note = record.entry().to_app_option().map_err(|e| wasm_error!(e))?
        .ok_or(wasm_error!(WasmErrorInner::Guest("This is not a note".to_string())))?;
    let base: AnyLinkableHash = match note.about {
        Some(about) => about.into(),
        None => record.action().author().clone().into(),
    };
    for link in get_links(LinkQuery::try_new(base, LinkTypes::Notes)?, GetStrategy::default())? {
        if link.target.clone().into_action_hash().as_ref() == Some(&hash) {
            delete_link(link.create_link_hash, GetOptions::default())?;
        }
    }
    delete_entry(hash)?;
    Ok(())
}

#[derive(Serialize, Deserialize, Debug)]
pub struct WebNotesInput {
    /// A shop, listing or review id.
    pub id: String,
    #[serde(default)]
    pub kind: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct WebNote {
    pub author: String,
    pub created_at: i64,
    pub kind: String,
    pub body: String,
}

/// Notes about something, for the website.
#[hdk_extern]
pub fn web_notes(input: WebNotesInput) -> ExternResult<Vec<WebNote>> {
    let base = ActionHash::try_from(input.id)
        .map_err(|_| wasm_error!(WasmErrorInner::Guest("Unknown id".to_string())))?;
    Ok(notes_under(base.into(), &input.kind)?
        .into_iter()
        .map(|n| WebNote { author: n.author.to_string(), created_at: n.created_at, kind: n.kind, body: n.body })
        .collect())
}
