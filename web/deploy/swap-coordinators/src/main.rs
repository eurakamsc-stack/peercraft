//! swap-coordinators <admin port> <app id> <coordinator zome name> <integrity zome name> <wasm file>
//!
//! Replaces the coordinator zome (the functions) of every cell of an installed app with the given
//! wasm, through the conductor's admin `UpdateCoordinators` request. The integrity zome (the data
//! rules) stays as it is, so the DNA hash and the network stay the same: nobody moves to a new
//! network and the node keeps its key and its chain.
use holochain_conductor_api::{AdminRequest, AdminResponse, AppInfo, CellInfo};
use holochain_types::prelude::*;
use holochain_websocket::{connect, ConnectRequest, WebsocketConfig};
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;

#[tokio::main]
async fn main() {
    if let Err(e) = run().await {
        eprintln!("[swap-coordinators] {e}");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), String> {
    let args: Vec<String> = std::env::args().collect();
    let [_, port, app_id, zome, integrity, wasm] = &args[..] else {
        return Err("usage: swap-coordinators <admin port> <app id> <coordinator zome> <integrity zome> <wasm file>".into());
    };
    let port: u16 = port.parse().map_err(|_| "admin port must be a number")?;
    let wasm = std::fs::read(wasm).map_err(|e| format!("cannot read {wasm}: {e}"))?;

    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let request = ConnectRequest::from(addr)
        .try_set_header("Origin", "peercraft-node")
        .map_err(|e| e.to_string())?;
    let (tx, mut rx) = connect(Arc::new(WebsocketConfig::CLIENT_DEFAULT), request)
        .await
        .map_err(|e| format!("cannot reach the conductor: {e}"))?;
    tokio::spawn(async move { while rx.recv::<AdminResponse>().await.is_ok() {} });
    let send = |msg: AdminRequest| {
        let tx = tx.clone();
        async move {
            match tx.request::<_, AdminResponse>(msg).await.map_err(|e| e.to_string())? {
                AdminResponse::Error(e) => Err(format!("{e:?}")),
                r => Ok(r),
            }
        }
    };

    let AdminResponse::AppsListed(apps) = send(AdminRequest::ListApps { status_filter: None }).await? else {
        return Err("unexpected answer to ListApps".into());
    };
    let app: &AppInfo = apps
        .iter()
        .find(|a| &a.installed_app_id == app_id)
        .ok_or(format!("app {app_id} is not installed"))?;
    let cells: Vec<CellId> = app
        .cell_info
        .values()
        .flatten()
        .filter_map(|c| match c {
            CellInfo::Provisioned(c) => Some(c.cell_id.clone()),
            CellInfo::Cloned(c) => Some(c.cell_id.clone()),
            _ => None,
        })
        .collect();
    if cells.is_empty() {
        return Err(format!("app {app_id} has no cells"));
    }

    let path = format!("{zome}.wasm");
    let manifest = CoordinatorManifest {
        zomes: vec![ZomeManifest {
            name: zome.clone().into(),
            hash: None,
            path: path.clone(),
            dependencies: Some(vec![ZomeDependency { name: integrity.clone().into() }]),
        }],
    };
    let bundle = mr_bundle::Bundle::new(manifest, vec![(path, wasm.into())])
        .map_err(|e| format!("cannot bundle the wasm: {e}"))?;
    for cell_id in cells {
        send(AdminRequest::UpdateCoordinators(Box::new(UpdateCoordinatorsPayload {
            cell_id: cell_id.clone(),
            source: CoordinatorSource::Bundle(Box::new(bundle.clone().into())),
        })))
        .await?;
        println!("[swap-coordinators] {zome} updated in cell of DNA {}", cell_id.dna_hash());
    }
    Ok(())
}
