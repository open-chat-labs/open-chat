use crate::client::{create_canister, create_canister_with_id, install_canister};
use crate::env::VIDEO_CALL_OPERATOR;
use crate::utils::tick_many;
use crate::{CanisterIds, T, TestEnv, client, wasms};
use candid::{CandidType, Empty, Nat, Principal};
use constants::{CHAT_LEDGER_CANISTER_ID, CHAT_SYMBOL, CHAT_TRANSFER_FEE, SNS_GOVERNANCE_CANISTER_ID};
use ic_ledger_types::{AccountIdentifier, DEFAULT_SUBACCOUNT, Tokens};
use icrc_ledger_types::icrc::generic_metadata_value::MetadataValue;
use icrc_ledger_types::icrc1::account::Account;
use identity_canister::WEBAUTHN_ORIGINATING_CANISTER;
use pocket_ic::common::rest::{IcpConfig, IcpConfigFlag, IcpFeatures, IcpFeaturesConfig};
use pocket_ic::{PocketIc, PocketIcBuilder, PocketIcState, StartServerParams, start_server};
use reqwest::Url;
use sha256::sha256;
use std::collections::{HashMap, HashSet};
use std::env;
use std::io::Write;
use std::path::Path;
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime};
use storage_index_canister::init::CyclesDispenserConfig;
use testing::NNS_INTERNET_IDENTITY_CANISTER_ID;
use types::{BuildVersion, CanisterId, CanisterWasm};

pub static POCKET_IC_BIN: &str = "./pocket-ic";

// The PocketIC server stops once it has been idle for a minute, but a call which never completes
// (eg. an `await_call` on a stuck update) keeps it busy even after the test has given up on the
// call and the run has ended, so the server would otherwise run forever. A full run takes around
// 25 minutes on CI.
const POCKET_IC_SERVER_HARD_TTL: Duration = Duration::from_secs(2 * 60 * 60);

static POCKET_IC_SERVER_URL: OnceLock<Url> = OnceLock::new();

// This base state is set at the end of the initialization process, so each thread (other than
// the one doing the initialization) waits until the state is available at which point they
// create their own PocketIC instance which is initialized with this state.
static BASE_STATE: OnceLock<(PocketIcState, CanisterIds, Principal)> = OnceLock::new();

pub fn setup_new_env() -> TestEnv {
    verify_pocket_ic_exists();

    let controller = Principal::from_text("xuxyr-xopen-chatx-xxxbu-cai").unwrap();

    let (state, canister_ids, platform_operator) = BASE_STATE.get_or_init(|| initialize_base_state_or_exit(controller));

    let env = PocketIcBuilder::new()
        .with_server_url(pocket_ic_server_url())
        .with_read_only_state(state)
        .with_icp_config(icp_config())
        .build();

    TestEnv {
        env,
        canister_ids: canister_ids.clone(),
        controller,
        platform_operator: *platform_operator,
    }
}

// If initializing the base state fails, every other test would fail the same way trying it again,
// so end the test run
fn initialize_base_state_or_exit(controller: Principal) -> (PocketIcState, CanisterIds, Principal) {
    std::panic::catch_unwind(|| initialize_base_state(controller)).unwrap_or_else(|payload| {
        let message = payload
            .downcast_ref::<String>()
            .map(String::as_str)
            .or_else(|| payload.downcast_ref::<&str>().copied())
            .unwrap_or("unknown panic");
        // Written to stderr directly, since the test's captured output is lost on exit
        let _ = writeln!(
            std::io::stderr(),
            "Initializing the base state failed, ending the test run: {message}"
        );
        std::process::exit(1);
    })
}

fn initialize_base_state(controller: Principal) -> (PocketIcState, CanisterIds, Principal) {
    let started = Instant::now();

    // This thread is first, so it is the only one which will run the full initialization
    println!("Initialization starting");

    let icp_features = IcpFeatures {
        cycles_minting: Some(IcpFeaturesConfig::DefaultConfig),
        ..Default::default()
    };
    let mut env = PocketIcBuilder::new()
        .with_server_url(pocket_ic_server_url())
        .with_nns_subnet()
        .with_sns_subnet()
        .with_application_subnet()
        .with_application_subnet()
        .with_state(PocketIcState::new())
        .with_icp_features(icp_features)
        .with_icp_config(icp_config())
        // Start from the current time rather than PocketIC's default of May 2021. Tests which need a
        // recent time would otherwise jump the clock forward by years, which drains canisters of
        // their cycles now that the IC charges every canister a base fee.
        .with_initial_time(SystemTime::now().into())
        .build();

    println!("PocketIC instance ready. Installing canisters...");

    let canister_ids = install_canisters(&mut env, controller);

    // Registered here rather than by each test needing one, since registering a user can create a
    // MultiUser canister, which would throw off tests counting them
    let platform_operator = client::register_user(&mut env, &canister_ids);
    client::user_index::happy_path::add_platform_operator(
        &mut env,
        controller,
        canister_ids.user_index,
        platform_operator.user_id,
    );
    tick_many(&mut env, 5);

    let duration = Instant::now().duration_since(started);

    println!("Initialization complete. Took: {}s", duration.as_secs());

    let state = env.drop_and_take_state().unwrap();

    (state, canister_ids, platform_operator.principal)
}

// PocketIC's beta features consist of the `flexible_http_requests` flag, which lets HTTPS outcalls
// use pay-as-you-go pricing. The flag is enabled on every mainnet subnet, so enable it here too.
fn icp_config() -> IcpConfig {
    IcpConfig {
        beta_features: Some(IcpConfigFlag::Enabled),
        ..Default::default()
    }
}

fn install_canisters(env: &mut PocketIc, controller: Principal) -> CanisterIds {
    let nns_governance_canister_id = create_canister_with_id(env, controller, "rrkah-fqaaa-aaaaa-aaaaq-cai");
    let nns_ledger_canister_id = create_canister_with_id(env, controller, "ryjl3-tyaaa-aaaaa-aaaba-cai");
    let nns_root_canister_id = create_canister_with_id(env, controller, "r7inp-6aaaa-aaaaa-aaabq-cai");
    // Cycles Minting Canister is deployed during PocketIC instance creation using a built-in PocketIC feature.
    let cycles_minting_canister_id = Principal::from_text("rkp4c-7iaaa-aaaaa-aaaca-cai").unwrap();
    let sns_wasm_canister_id = create_canister_with_id(env, controller, "qaa6y-5yaaa-aaaaa-aaafa-cai");
    let nns_index_canister_id = create_canister_with_id(env, controller, "qhbym-qaaaa-aaaaa-aaafq-cai");
    let chat_ledger_canister_id = install_icrc_ledger(
        env,
        controller,
        "OpenChat".to_string(),
        CHAT_SYMBOL.to_string(),
        CHAT_TRANSFER_FEE as u64,
        Some(CHAT_LEDGER_CANISTER_ID.to_text().as_str()),
        Vec::new(),
    );
    let chat_governance_canister_id = SNS_GOVERNANCE_CANISTER_ID;

    let openchat_installer_canister_id = create_canister(env, controller);
    let user_index_canister_id = create_canister(env, openchat_installer_canister_id);
    let group_index_canister_id = create_canister(env, openchat_installer_canister_id);
    let notifications_index_canister_id = create_canister(env, openchat_installer_canister_id);
    let identity_canister_id = create_canister(env, openchat_installer_canister_id);
    let online_users_canister_id = create_canister(env, controller);
    let proposals_bot_canister_id = create_canister(env, controller);
    let storage_index_canister_id = create_canister(env, controller);
    let cycles_dispenser_canister_id = create_canister(env, controller);
    let daily_puzzle_canister_id = create_canister(env, controller);
    let registry_canister_id = create_canister(env, controller);
    let escrow_canister_id = create_canister(env, controller);
    let translations_canister_id = create_canister(env, controller);
    let event_relay_canister_id = create_canister(env, controller);
    let event_store_canister_id = create_canister(env, controller);
    let sign_in_with_email_canister_id = create_canister(env, controller);
    let website_canister_id = create_canister(env, controller);

    let community_canister_wasm = wasms::COMMUNITY.clone();
    let cycles_dispenser_canister_wasm = wasms::CYCLES_DISPENSER.clone();
    let daily_puzzle_canister_wasm = wasms::DAILY_PUZZLE.clone();
    let escrow_canister_wasm = wasms::ESCROW.clone();
    let event_relay_canister_wasm = wasms::EVENT_RELAY.clone();
    let event_store_canister_wasm = wasms::EVENT_STORE.clone();
    let group_canister_wasm = wasms::GROUP.clone();
    let group_index_canister_wasm = wasms::GROUP_INDEX.clone();
    let icp_ledger_canister_wasm = wasms::ICP_LEDGER.clone();
    let identity_canister_wasm = wasms::IDENTITY.clone();
    let local_user_index_canister_wasm = wasms::LOCAL_USER_INDEX.clone();
    let notifications_index_canister_wasm = wasms::NOTIFICATIONS_INDEX.clone();
    let online_users_canister_wasm = wasms::ONLINE_USERS.clone();
    let multi_user_canister_wasm = wasms::MULTI_USER.clone();
    let openchat_installer_canister_wasm = wasms::OPENCHAT_INSTALLER.clone();
    let proposals_bot_canister_wasm = wasms::PROPOSALS_BOT.clone();
    let registry_canister_wasm = wasms::REGISTRY.clone();
    let sign_in_with_email_canister_wasm = wasms::SIGN_IN_WITH_EMAIL.clone();
    let sns_wasm_canister_wasm = wasms::SNS_WASM.clone();
    let storage_bucket_canister_wasm = wasms::STORAGE_BUCKET.clone();
    let storage_index_canister_wasm = wasms::STORAGE_INDEX.clone();
    let translations_canister_wasm = wasms::TRANSLATIONS.clone();
    let user_index_canister_wasm = wasms::USER_INDEX.clone();

    let wasm_version = BuildVersion::min();
    let test_mode = true;

    let openchat_installer_init_args = openchat_installer_canister::init::Args {
        governance_principals: vec![controller],
        upload_wasm_chunks_whitelist: Vec::new(),
        user_index_canister_id,
        group_index_canister_id,
        notifications_index_canister_id,
        identity_canister_id,
        proposals_bot_canister_id,
        online_users_canister_id,
        cycles_dispenser_canister_id,
        storage_index_canister_id,
        escrow_canister_id,
        event_relay_canister_id,
        registry_canister_id,
        translations_canister_id,
        website_canister_id,
        sign_in_with_email_canister_id,
        nns_governance_canister_id,
        internet_identity_canister_id: NNS_INTERNET_IDENTITY_CANISTER_ID,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        openchat_installer_canister_id,
        openchat_installer_canister_wasm,
        openchat_installer_init_args,
    );

    client::openchat_installer::happy_path::upload_wasm_in_chunks(
        env,
        controller,
        openchat_installer_canister_id,
        &user_index_canister_wasm.module,
        openchat_installer_canister::CanisterType::UserIndex,
    );

    client::openchat_installer::happy_path::upload_wasm_in_chunks(
        env,
        controller,
        openchat_installer_canister_id,
        &group_index_canister_wasm.module,
        openchat_installer_canister::CanisterType::GroupIndex,
    );

    client::openchat_installer::happy_path::upload_wasm_in_chunks(
        env,
        controller,
        openchat_installer_canister_id,
        &notifications_index_canister_wasm.module,
        openchat_installer_canister::CanisterType::NotificationsIndex,
    );

    client::openchat_installer::happy_path::upload_wasm_in_chunks(
        env,
        controller,
        openchat_installer_canister_id,
        &identity_canister_wasm.module,
        openchat_installer_canister::CanisterType::Identity,
    );

    client::openchat_installer::happy_path::install_canisters(
        env,
        controller,
        openchat_installer_canister_id,
        sha256(&user_index_canister_wasm.module),
        sha256(&group_index_canister_wasm.module),
        sha256(&notifications_index_canister_wasm.module),
        sha256(&identity_canister_wasm.module),
        vec![VIDEO_CALL_OPERATOR],
        vec![controller],
        vec![
            NNS_INTERNET_IDENTITY_CANISTER_ID,
            sign_in_with_email_canister_id,
            WEBAUTHN_ORIGINATING_CANISTER,
        ],
        wasm_version,
    );

    let translations_init_args = translations_canister::init::Args {
        user_index_canister_id,
        deployment_operators: vec![controller],
        cycles_dispenser_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        translations_canister_id,
        translations_canister_wasm,
        translations_init_args,
    );

    let online_users_init_args = online_users_canister::init::Args {
        user_index_canister_id,
        event_relay_canister_id,
        cycles_dispenser_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        online_users_canister_id,
        online_users_canister_wasm,
        online_users_init_args,
    );

    let proposals_bot_init_args = proposals_bot_canister::init::Args {
        service_owner_principals: vec![controller],
        user_index_canister_id,
        group_index_canister_id,
        registry_canister_id,
        nns_governance_canister_id,
        sns_wasm_canister_id,
        cycles_dispenser_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        proposals_bot_canister_id,
        proposals_bot_canister_wasm,
        proposals_bot_init_args,
    );

    let storage_index_init_args = storage_index_canister::init::Args {
        governance_principals: vec![controller],
        user_controllers: vec![user_index_canister_id, group_index_canister_id],
        bucket_canister_wasm: CanisterWasm::default(),
        cycles_dispenser_config: CyclesDispenserConfig {
            canister_id: cycles_dispenser_canister_id,
            min_cycles_balance: 200 * T,
        },
        cmc_canister_id: cycles_minting_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        storage_index_canister_id,
        storage_index_canister_wasm,
        storage_index_init_args,
    );

    let cycles_dispenser_init_args = cycles_dispenser_canister::init::Args {
        governance_principals: vec![controller],
        canisters: vec![
            user_index_canister_id,
            group_index_canister_id,
            notifications_index_canister_id,
            online_users_canister_id,
            proposals_bot_canister_id,
            storage_index_canister_id,
        ],
        registry_canister_id,
        max_top_up_amount: 20 * T,
        min_interval: 5 * 60 * 1000, // 5 minutes
        min_cycles_balance: 200 * T,
        icp_burn_amount_e8s: 1_000_000_000, // 10 ICP
        ledger_canister: nns_ledger_canister_id,
        cycles_minting_canister: cycles_minting_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        cycles_dispenser_canister_id,
        cycles_dispenser_canister_wasm,
        cycles_dispenser_init_args,
    );

    let registry_init_args = registry_canister::init::Args {
        user_index_canister_id,
        group_index_canister_id,
        notifications_index_canister_id,
        event_relay_canister_id,
        governance_principals: vec![controller],
        proposals_bot_canister_id,
        nns_ledger_canister_id,
        nns_root_canister_id,
        nns_governance_canister_id,
        nns_index_canister_id,
        sns_wasm_canister_id,
        escrow_canister_id,
        cycles_dispenser_canister_id,
        cycles_minting_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        registry_canister_id,
        registry_canister_wasm,
        registry_init_args,
    );

    let escrow_init_args = escrow_canister::init::Args {
        registry_canister_id,
        cycles_dispenser_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(env, controller, escrow_canister_id, escrow_canister_wasm, escrow_init_args);

    let daily_puzzle_init_args = daily_puzzle_canister::init::Args {
        registry_canister_id,
        user_index_canister_id,
        cycles_dispenser_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        daily_puzzle_canister_id,
        daily_puzzle_canister_wasm,
        daily_puzzle_init_args,
    );

    let event_relay_init_args = event_relay_canister::init::Args {
        push_events_whitelist: vec![user_index_canister_id, online_users_canister_id],
        event_store_canister_id,
        cycles_dispenser_canister_id,
        registry_canister_id,
        chat_ledger_canister_id,
        chat_governance_canister_id,
        wasm_version,
        test_mode,
    };
    install_canister(
        env,
        controller,
        event_relay_canister_id,
        event_relay_canister_wasm,
        event_relay_init_args,
    );

    let event_store_init_args = event_store_canister::InitArgs {
        push_events_whitelist: vec![event_relay_canister_id],
        read_events_whitelist: vec![controller],
        time_granularity: None,
    };
    install_canister(
        env,
        controller,
        event_store_canister_id,
        event_store_canister_wasm,
        event_store_init_args,
    );

    // the identity canister is whitelisted, as it is in production
    let mut sign_in_with_email_init_args = sign_in_with_email_test_utils::default_init_args();
    if let sign_in_with_email_canister::InitOrUpgradeArgs::Init(args) = &mut sign_in_with_email_init_args {
        args.whitelisted_principals = vec![identity_canister_id];
    }
    install_canister(
        env,
        controller,
        sign_in_with_email_canister_id,
        sign_in_with_email_canister_wasm,
        sign_in_with_email_init_args,
    );

    client::user_index::happy_path::upgrade_local_user_index_canister_wasm(
        env,
        controller,
        user_index_canister_id,
        local_user_index_canister_wasm,
    );
    client::user_index::happy_path::upgrade_multi_user_canister_wasm(
        env,
        controller,
        user_index_canister_id,
        multi_user_canister_wasm,
    );

    client::group_index::happy_path::upgrade_group_canister_wasm(env, controller, group_index_canister_id, group_canister_wasm);
    client::group_index::happy_path::upgrade_community_canister_wasm(
        env,
        controller,
        group_index_canister_id,
        community_canister_wasm,
    );

    client::storage_index::happy_path::upgrade_bucket_canister_wasm(
        env,
        controller,
        storage_index_canister_id,
        storage_bucket_canister_wasm,
    );

    let minting_account = AccountIdentifier::new(&controller, &DEFAULT_SUBACCOUNT);

    let icp_ledger_init_args = NnsLedgerCanisterInitPayload {
        minting_account: minting_account.to_string(),
        initial_values: [(cycles_dispenser_canister_id, 10_000)]
            .into_iter()
            .map(|(p, t)| {
                (
                    AccountIdentifier::new(&p, &DEFAULT_SUBACCOUNT).to_string(),
                    Tokens::from_e8s(t * Tokens::SUBDIVIDABLE_BY),
                )
            })
            .collect(),
        send_whitelist: HashSet::new(),
        transfer_fee: Some(Tokens::from_e8s(10_000)),
    };
    install_canister(
        env,
        controller,
        nns_ledger_canister_id,
        icp_ledger_canister_wasm,
        icp_ledger_init_args,
    );

    let application_subnets = env.topology().get_app_subnets();
    let subnets: Vec<_> = application_subnets
        .into_iter()
        .map(|s| client::registry::happy_path::expand_onto_subnet(env, controller, registry_canister_id, s, None))
        .collect();

    let sns_wasm_canister_init_args = SnsWasmCanisterInitPayload::default();
    install_canister(
        env,
        controller,
        sns_wasm_canister_id,
        sns_wasm_canister_wasm,
        sns_wasm_canister_init_args,
    );

    client::storage_index::happy_path::add_bucket_canister(
        env,
        controller,
        storage_index_canister_id,
        subnets.first().unwrap().subnet_id,
    );

    // Tick a load of times so that all the child canisters have time to get installed
    tick_many(env, 10);

    let canister_ids = CanisterIds {
        openchat_installer: openchat_installer_canister_id,
        user_index: user_index_canister_id,
        group_index: group_index_canister_id,
        notifications_index: notifications_index_canister_id,
        identity: identity_canister_id,
        online_users: online_users_canister_id,
        proposals_bot: proposals_bot_canister_id,
        storage_index: storage_index_canister_id,
        cycles_dispenser: cycles_dispenser_canister_id,
        daily_puzzle: daily_puzzle_canister_id,
        registry: registry_canister_id,
        escrow: escrow_canister_id,
        translations: translations_canister_id,
        event_relay: event_relay_canister_id,
        event_store: event_store_canister_id,
        sign_in_with_email: sign_in_with_email_canister_id,
        icp_ledger: nns_ledger_canister_id,
        chat_ledger: chat_ledger_canister_id,
        cycles_minting_canister: cycles_minting_canister_id,
        subnets,
    };

    println!("Test env setup complete. {canister_ids:?}");

    canister_ids
}

pub fn install_icrc_ledger(
    env: &mut PocketIc,
    controller: Principal,
    token_name: String,
    token_symbol: String,
    transfer_fee: u64,
    canister_id: Option<&str>,
    initial_balances: Vec<(Account, u64)>,
) -> CanisterId {
    let canister_id = if let Some(id) = canister_id {
        create_canister_with_id(env, controller, id)
    } else {
        create_canister(env, controller)
    };
    install_icrc_ledger_wasm(
        env,
        controller,
        canister_id,
        token_name,
        token_symbol,
        transfer_fee,
        initial_balances,
    );

    canister_id
}

pub fn install_icrc_ledger_wasm(
    env: &mut PocketIc,
    controller: Principal,
    canister_id: CanisterId,
    token_name: String,
    token_symbol: String,
    transfer_fee: u64,
    initial_balances: Vec<(Account, u64)>,
) {
    #[derive(CandidType)]
    pub struct InitArgs {
        pub minting_account: Account,
        pub initial_balances: Vec<(Account, Nat)>,
        pub transfer_fee: Nat,
        pub token_name: String,
        pub token_symbol: String,
        pub metadata: Vec<(String, MetadataValue)>,
        pub archive_options: ArchiveOptions,
    }

    #[derive(CandidType)]
    pub enum LedgerArgument {
        Init(InitArgs),
    }

    #[derive(CandidType)]
    pub struct ArchiveOptions {
        pub trigger_threshold: usize,
        pub num_blocks_to_archive: usize,
        pub controller_id: Principal,
    }

    let args = LedgerArgument::Init(InitArgs {
        minting_account: Account::from(controller),
        initial_balances: initial_balances.into_iter().map(|(k, v)| (k, v.into())).collect(),
        transfer_fee: transfer_fee.into(),
        token_name,
        token_symbol,
        metadata: vec![("icrc1:logo".to_string(), MetadataValue::Text("logo".to_string()))],
        archive_options: ArchiveOptions {
            trigger_threshold: 1000,
            num_blocks_to_archive: 1000,
            controller_id: controller,
        },
    });

    install_canister(env, controller, canister_id, wasms::ICRC_LEDGER.clone(), args);
}

// Installs an SNS governance canister with a neuron for each of `neurons`, given as the principals
// it lists as hotkeys and its stake, each with a dissolve delay of `dissolve_delay_seconds`
pub fn install_sns_governance(
    env: &mut PocketIc,
    controller: Principal,
    neurons: Vec<(Vec<Principal>, u64)>,
    dissolve_delay_seconds: u64,
) -> CanisterId {
    // Only the fields which aren't optional, plus those set below. Those left empty are typed with
    // `empty`, which is a subtype of every type, so a vector of `empty` (or of `record { key; empty }`
    // for a map) stands in for any vector (or map).
    #[derive(CandidType)]
    struct Governance {
        root_canister_id: Option<Principal>,
        ledger_canister_id: Option<Principal>,
        swap_canister_id: Option<Principal>,
        id_to_nervous_system_functions: Vec<(u64, Empty)>,
        mode: i32,
        parameters: Option<NervousSystemParameters>,
        sns_initialization_parameters: String,
        proposals: Vec<(u64, Empty)>,
        in_flight_commands: Vec<(String, Empty)>,
        sns_metadata: Option<SnsMetadata>,
        neurons: Vec<(String, Neuron)>,
        genesis_timestamp_seconds: u64,
    }

    #[derive(CandidType)]
    struct NervousSystemParameters {
        reject_cost_e8s: Option<u64>,
        neuron_minimum_stake_e8s: Option<u64>,
        transaction_fee_e8s: Option<u64>,
        max_proposals_to_keep_per_action: Option<u32>,
        initial_voting_period_seconds: Option<u64>,
        wait_for_quiet_deadline_increase_seconds: Option<u64>,
        default_followees: Option<DefaultFollowees>,
        max_number_of_neurons: Option<u64>,
        neuron_minimum_dissolve_delay_to_vote_seconds: Option<u64>,
        max_followees_per_function: Option<u64>,
        max_dissolve_delay_seconds: Option<u64>,
        max_neuron_age_for_age_bonus: Option<u64>,
        max_number_of_proposals_with_ballots: Option<u64>,
        neuron_claimer_permissions: Option<NeuronPermissionList>,
        neuron_grantable_permissions: Option<NeuronPermissionList>,
        max_number_of_principals_per_neuron: Option<u64>,
        voting_rewards_parameters: Option<VotingRewardsParameters>,
        max_dissolve_delay_bonus_percentage: Option<u64>,
        max_age_bonus_percentage: Option<u64>,
        maturity_modulation_disabled: Option<bool>,
    }

    #[derive(CandidType)]
    struct DefaultFollowees {
        followees: Vec<(u64, Empty)>,
    }

    #[derive(CandidType)]
    struct NeuronPermissionList {
        permissions: Vec<i32>,
    }

    #[derive(CandidType)]
    struct VotingRewardsParameters {
        round_duration_seconds: Option<u64>,
        reward_rate_transition_duration_seconds: Option<u64>,
        initial_reward_rate_basis_points: Option<u64>,
        final_reward_rate_basis_points: Option<u64>,
    }

    #[derive(CandidType)]
    struct SnsMetadata {
        url: Option<String>,
        name: Option<String>,
        description: Option<String>,
    }

    #[derive(CandidType)]
    struct Neuron {
        id: Option<NeuronId>,
        permissions: Vec<NeuronPermission>,
        maturity_e8s_equivalent: u64,
        cached_neuron_stake_e8s: u64,
        created_timestamp_seconds: u64,
        aging_since_timestamp_seconds: u64,
        dissolve_state: Option<DissolveState>,
        voting_power_percentage_multiplier: u64,
        disburse_maturity_in_progress: Vec<Empty>,
        followees: Vec<(u64, Empty)>,
        neuron_fees_e8s: u64,
    }

    #[derive(CandidType)]
    struct NeuronId {
        id: Vec<u8>,
    }

    #[derive(CandidType)]
    struct NeuronPermission {
        principal: Option<Principal>,
        permission_type: Vec<i32>,
    }

    #[derive(CandidType)]
    enum DissolveState {
        DissolveDelaySeconds(u64),
    }

    const MODE_NORMAL: i32 = 1;
    const PERMISSION_MANAGE_PRINCIPALS: i32 = 2;
    const PERMISSION_SUBMIT_PROPOSAL: i32 = 3;
    const PERMISSION_VOTE: i32 = 4;
    const DAY_IN_SECONDS: u64 = 24 * 60 * 60;
    const YEAR_IN_SECONDS: u64 = 365 * DAY_IN_SECONDS;

    let neurons = neurons
        .into_iter()
        .enumerate()
        .map(|(index, (hotkeys, stake_e8s))| {
            // A neuron's id is its subaccount, and it is keyed by the id in hex
            let id = vec![index as u8 + 1; 32];
            let key = id.iter().map(|b| format!("{b:02x}")).collect();
            let neuron = Neuron {
                id: Some(NeuronId { id }),
                // The permissions a hotkey has
                permissions: hotkeys
                    .into_iter()
                    .map(|hotkey| NeuronPermission {
                        principal: Some(hotkey),
                        permission_type: vec![PERMISSION_SUBMIT_PROPOSAL, PERMISSION_VOTE],
                    })
                    .collect(),
                maturity_e8s_equivalent: 0,
                cached_neuron_stake_e8s: stake_e8s,
                // Set to the genesis time when the canister is initialized
                created_timestamp_seconds: 0,
                aging_since_timestamp_seconds: 0,
                dissolve_state: Some(DissolveState::DissolveDelaySeconds(dissolve_delay_seconds)),
                voting_power_percentage_multiplier: 100,
                disburse_maturity_in_progress: Vec::new(),
                followees: Vec::new(),
                neuron_fees_e8s: 0,
            };
            (key, neuron)
        })
        .collect();

    // The default parameters, which the canister checks are all set
    let parameters = NervousSystemParameters {
        reject_cost_e8s: Some(100_000_000),
        neuron_minimum_stake_e8s: Some(100_000_000),
        transaction_fee_e8s: Some(CHAT_TRANSFER_FEE as u64),
        max_proposals_to_keep_per_action: Some(100),
        initial_voting_period_seconds: Some(4 * DAY_IN_SECONDS),
        wait_for_quiet_deadline_increase_seconds: Some(DAY_IN_SECONDS),
        default_followees: Some(DefaultFollowees { followees: Vec::new() }),
        max_number_of_neurons: Some(200_000),
        neuron_minimum_dissolve_delay_to_vote_seconds: Some(YEAR_IN_SECONDS / 2),
        max_followees_per_function: Some(15),
        max_dissolve_delay_seconds: Some(8 * YEAR_IN_SECONDS),
        max_neuron_age_for_age_bonus: Some(4 * YEAR_IN_SECONDS),
        max_number_of_proposals_with_ballots: Some(700),
        neuron_claimer_permissions: Some(NeuronPermissionList {
            permissions: vec![PERMISSION_MANAGE_PRINCIPALS, PERMISSION_VOTE, PERMISSION_SUBMIT_PROPOSAL],
        }),
        neuron_grantable_permissions: Some(NeuronPermissionList { permissions: Vec::new() }),
        max_number_of_principals_per_neuron: Some(5),
        voting_rewards_parameters: Some(VotingRewardsParameters {
            round_duration_seconds: Some(DAY_IN_SECONDS),
            reward_rate_transition_duration_seconds: Some(0),
            initial_reward_rate_basis_points: Some(0),
            final_reward_rate_basis_points: Some(0),
        }),
        max_dissolve_delay_bonus_percentage: Some(100),
        max_age_bonus_percentage: Some(25),
        maturity_modulation_disabled: Some(false),
    };

    // The SNS's root and swap canisters must be set, but aren't called while it is in normal mode
    // with no upgrade in progress
    let args = Governance {
        root_canister_id: Some(controller),
        ledger_canister_id: Some(CHAT_LEDGER_CANISTER_ID),
        swap_canister_id: Some(controller),
        id_to_nervous_system_functions: Vec::new(),
        mode: MODE_NORMAL,
        parameters: Some(parameters),
        sns_initialization_parameters: String::new(),
        proposals: Vec::new(),
        in_flight_commands: Vec::new(),
        sns_metadata: Some(SnsMetadata {
            url: Some("https://example.com".to_string()),
            name: Some("Test SNS".to_string()),
            description: Some("An SNS for testing".to_string()),
        }),
        neurons,
        genesis_timestamp_seconds: 0,
    };

    let canister_id = create_canister(env, controller);
    install_canister(env, controller, canister_id, wasms::SNS_GOVERNANCE.clone(), args);
    canister_id
}

// The instances in a test run all share this server. It is started here rather than by
// `PocketIcBuilder`, which has no way to set its hard TTL. It isn't reused, as reusing keys the
// server on the test process id, so a run whose id had been recycled could attach to a server left
// over from an earlier run.
fn pocket_ic_server_url() -> Url {
    POCKET_IC_SERVER_URL
        .get_or_init(|| {
            let runtime = tokio::runtime::Builder::new_current_thread().build().unwrap();
            let (_, url) = runtime.block_on(start_server(StartServerParams {
                reuse: false,
                hard_ttl: Some(POCKET_IC_SERVER_HARD_TTL),
                ..Default::default()
            }));
            url
        })
        .clone()
}

fn verify_pocket_ic_exists() {
    let path = match env::var_os("POCKET_IC_BIN") {
        None => {
            unsafe {
                env::set_var("POCKET_IC_BIN", POCKET_IC_BIN);
            }
            POCKET_IC_BIN.to_string()
        }
        Some(path) => path
            .clone()
            .into_string()
            .unwrap_or_else(|_| panic!("Invalid string path for {path:?}")),
    };

    if !Path::new(&path).exists() {
        panic!("Could not find the PocketIC binary to run canister integration tests.

I looked for it at {:?}. You can specify another path with the environment variable POCKET_IC_BIN (note that I run from {:?}).

Running the testing script will automatically place the PocketIC binary at the right place to be run without setting the POCKET_IC_BIN environment variable:
    ./scripts/run-integration-tests.sh", path, env::current_dir().map(|x| x.display().to_string()).unwrap_or_else(|_| "an unknown directory".to_string()));
    }
}

#[derive(CandidType)]
struct NnsLedgerCanisterInitPayload {
    minting_account: String,
    initial_values: HashMap<String, Tokens>,
    send_whitelist: HashSet<CanisterId>,
    transfer_fee: Option<Tokens>,
}

#[derive(CandidType, Default)]
struct SnsWasmCanisterInitPayload {
    allowed_principals: Vec<Principal>,
    access_controls_enabled: bool,
    sns_subnet_ids: Vec<Principal>,
}
