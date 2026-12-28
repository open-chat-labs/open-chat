use base64::Engine;
use canister_agent_utils::get_icp_cli_identity;
use clap::Parser;
use ic_agent::agent::AgentBuilder;
use ic_utils::interfaces::ManagementCanister;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::Path;
use std::str::FromStr;
use types::CanisterId;
use url::Url;

#[tokio::main]
async fn main() {
    let args = Args::parse();
    let identity = get_icp_cli_identity(&args.controller);
    let ic_agent = AgentBuilder::default()
        .with_boxed_identity(identity)
        .with_url(args.ic_url)
        .build()
        .unwrap();

    let effective_canister_id = default_effective_canister_id(&args.pocket_ic_url).await;

    ic_agent.fetch_root_key().await.unwrap();

    let management_canister = ManagementCanister::create(&ic_agent);

    let mut futures = Vec::new();
    for canister in args.canisters {
        futures.push(create_canister(
            &management_canister,
            canister,
            args.cycles,
            effective_canister_id,
        ));
    }

    // Canister ids by name, as ICP CLI keeps them for an environment
    let map: BTreeMap<String, CanisterId> = futures::future::try_join_all(futures).await.unwrap().into_iter().collect();

    let json = serde_json::to_string_pretty(&map).unwrap();

    let file_path = Path::new(&args.canister_ids_file);
    if let Some(dir) = file_path.parent() {
        std::fs::create_dir_all(dir).unwrap();
    }
    std::fs::write(file_path, json).unwrap();
}

// Reads just the field we need from the PocketIC instance's topology rather than going through the
// `pocket-ic` crate, whose `Topology` has to match the PocketIC server's version
async fn default_effective_canister_id(pocket_ic_url: &str) -> CanisterId {
    #[derive(Deserialize)]
    struct Topology {
        default_effective_canister_id: RawCanisterId,
    }

    #[derive(Deserialize)]
    struct RawCanisterId {
        // The principal's bytes, base64 encoded
        canister_id: String,
    }

    let url = Url::parse(pocket_ic_url).unwrap().join("instances/0/read/topology").unwrap();
    let body = reqwest::get(url).await.unwrap().text().await.unwrap();
    let topology: Topology = serde_json::from_str(&body).unwrap();
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(topology.default_effective_canister_id.canister_id)
        .unwrap();
    CanisterId::from_slice(&bytes)
}

async fn create_canister(
    management_canister: &ManagementCanister<'_>,
    canister: CanisterToCreate,
    cycles: u128,
    effective_canister_id: CanisterId,
) -> Result<(String, CanisterId), String> {
    // A canister with a fixed id is still there when the network is deployed to a second time. Its
    // controller can read its status, so that says it exists and is ours to install again
    if let Some(id) = canister.specified_id
        && management_canister.canister_status(&id).call().await.is_ok()
    {
        return Ok((canister.name, id));
    }

    let builder = management_canister
        .create_canister()
        .as_provisional_create_with_amount(Some(cycles));
    // A specified id names its own subnet
    let builder = match canister.specified_id {
        Some(id) => builder.as_provisional_create_with_specified_id(id),
        None => builder.with_effective_canister_id(effective_canister_id),
    };
    match builder.call_and_wait().await {
        Ok((canister_id,)) => Ok((canister.name, canister_id)),
        Err(err) => Err(format!("Failed to create {}: {err}", canister.name)),
    }
}

/// `name`, or `name=canister id` for a canister that has to have the id it has on mainnet
#[derive(Clone)]
struct CanisterToCreate {
    name: String,
    specified_id: Option<CanisterId>,
}

impl FromStr for CanisterToCreate {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.split_once('=') {
            Some((name, id)) => Ok(CanisterToCreate {
                name: name.to_string(),
                specified_id: Some(CanisterId::from_text(id).map_err(|e| format!("{id}: {e}"))?),
            }),
            None => Ok(CanisterToCreate {
                name: s.to_string(),
                specified_id: None,
            }),
        }
    }
}

#[derive(Parser)]
struct Args {
    #[arg(long)]
    ic_url: String,

    #[arg(long)]
    pocket_ic_url: String,

    /// The ICP CLI identity which creates, and so controls, the canisters
    #[arg(long)]
    controller: String,

    /// Where the ids are written, as `{ name: id }`
    #[arg(long)]
    canister_ids_file: String,

    #[arg(long)]
    cycles: u128,

    #[arg(long = "canister")]
    canisters: Vec<CanisterToCreate>,
}
