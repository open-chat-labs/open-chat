use crate::updates::manage_nns_neuron::manage_nns_neuron_impl;
use crate::{Neurons, mutate_state, read_state};
use constants::{DAY_IN_MS, MINUTE_IN_MS, SNS_GOVERNANCE_CANISTER_ID};
use ic_ledger_types::{AccountIdentifier, DEFAULT_SUBACCOUNT};
use icrc_ledger_types::icrc1::account::Account;
use nns_governance_canister::types::manage_neuron::{Command, Disburse, Spawn};
use nns_governance_canister::types::neuron::DissolveState;
use nns_governance_canister::types::{ListNeurons, Neuron, NeuronId};
use std::time::Duration;
use tracing::info;
use types::{C2CError, CanisterId, Empty, Milliseconds, TimestampMillis};
use utils::canister_timers::run_now_then_interval;

// We add a minute because spawning takes 7 days, and if we wait exactly 7 days, there may still be a few seconds left
// before the neuron can be spawned
const REFRESH_NEURONS_INTERVAL: Milliseconds = DAY_IN_MS + MINUTE_IN_MS;
const E8S_PER_ICP: u64 = 100_000_000;

pub fn start_job() {
    run_now_then_interval(Duration::from_millis(REFRESH_NEURONS_INTERVAL), process_neurons);
}

pub(crate) fn process_neurons() {
    ic_cdk::futures::spawn_migratory(run_async());
}

async fn run_async() {
    let nns_governance_canister_id = read_state(|state| state.data.nns_governance_canister_id);

    if let Ok(response) = nns_governance_canister_c2c_client::list_neurons(
        nns_governance_canister_id,
        &ListNeurons {
            neuron_ids: Vec::new(),
            include_neurons_readable_by_caller: true,
        },
    )
    .await
    {
        let now = read_state(|state| state.env.now());

        let neurons_to_spawn = neurons_to_spawn(&response.full_neurons, now);
        let neurons_to_disburse = neurons_to_disburse(&response.full_neurons, now);
        let neurons_to_refresh_voting_power = neurons_to_refresh_voting_power(&response.full_neurons, now);

        mutate_state(|state| {
            let mut active_neurons = Vec::new();
            let mut spawning_neurons = Vec::new();
            let mut disbursed_neurons = Vec::new();
            for neuron in response.full_neurons.into_iter() {
                if neuron.maturity_e8s_equivalent == 0 && neuron.cached_neuron_stake_e8s == 0 {
                    if let Some(neuron_id) = neuron.id {
                        disbursed_neurons.push(neuron_id.id);
                    }
                } else if neuron.spawn_at_timestamp_seconds.is_some() {
                    spawning_neurons.push(neuron);
                } else {
                    active_neurons.push(neuron);
                }
            }

            state.data.neurons = Neurons {
                timestamp: now,
                active_neurons,
                spawning_neurons,
                disbursed_neurons,
            }
        });

        let mut neurons_updated = false;
        if !neurons_to_spawn.is_empty() {
            let any_spawned = spawn_neurons(neurons_to_spawn).await;
            if any_spawned {
                neurons_updated = true;
            }
        }

        if !neurons_to_disburse.is_empty() {
            disburse_neurons(neurons_to_disburse).await;
            neurons_updated = true;
        }

        if !neurons_to_refresh_voting_power.is_empty() {
            refresh_voting_power(neurons_to_refresh_voting_power).await;
            neurons_updated = true;
        }

        if neurons_updated {
            // Refresh the neurons again given that they've been updated
            ic_cdk_timers::set_timer(Duration::ZERO, async { process_neurons() });
        }
    }
}

fn neurons_to_spawn(neurons: &[Neuron], now: TimestampMillis) -> Vec<u64> {
    // Neurons can vote if their dissolve delay is >= 14 days (the NNS's
    // `neuron_minimum_dissolve_delay_to_vote_seconds`), but once it drops below that they can still
    // earn maturity for a few days as the rewards are distributed for proposals they have already
    // voted on.
    // Hence, neurons no longer accrue maturity once they are within 7 days of being dissolved.
    let cut_off_no_longer_accrue_maturity_seconds = (now + 7 * DAY_IN_MS) / 1000;

    neurons
        .iter()
        .filter(|n| n.spawn_at_timestamp_seconds.is_none() && n.maturity_e8s_equivalent > E8S_PER_ICP)
        .filter(|n| {
            // Spawn a new neuron if there is over 1000 ICP maturity or
            // if the neuron is now dissolving and can no longer vote
            n.maturity_e8s_equivalent > 1_000 * E8S_PER_ICP
                || n.dissolve_state.as_ref().is_some_and(
                |ds| matches!(ds, DissolveState::WhenDissolvedTimestampSeconds(ts) if *ts < cut_off_no_longer_accrue_maturity_seconds),
            )
        })
        .filter_map(|n| n.id.as_ref().map(|id| id.id))
        .collect()
}

// Returns vec of (NeuronId, IsLargeNeuron)
fn neurons_to_disburse(neurons: &[Neuron], now: TimestampMillis) -> Vec<(u64, bool)> {
    neurons
        .iter()
        .filter(|n| n.is_dissolved(now) && n.cached_neuron_stake_e8s > 0)
        .filter_map(|n| {
            n.id.as_ref()
                .map(|id| (id.id, n.cached_neuron_stake_e8s > 10_000 * E8S_PER_ICP))
        })
        .collect()
}

fn neurons_to_refresh_voting_power(neurons: &[Neuron], now: TimestampMillis) -> Vec<u64> {
    let cutoff = now.saturating_sub(90 * DAY_IN_MS);
    let cutoff_seconds = cutoff / 1_000;
    neurons
        .iter()
        .filter(|n| {
            n.voting_power_refreshed_timestamp_seconds
                .is_none_or(|ts| ts < cutoff_seconds)
        })
        .filter_map(|n| n.id.as_ref().map(|id| id.id))
        .collect()
}

async fn spawn_neurons(neuron_ids: Vec<u64>) -> bool {
    let (nns_ledger_canister_id, cycles_minting_canister_id, cycles_dispenser_canister_id) = read_state(|state| {
        (
            state.data.nns_ledger_canister_id,
            state.data.cycles_minting_canister_id,
            state.data.cycles_dispenser_canister_id,
        )
    });

    let is_cycles_dispenser_low = is_cycles_dispenser_balance_low(nns_ledger_canister_id, cycles_dispenser_canister_id)
        .await
        .unwrap_or(true);

    let is_modulation_high = cycles_minting_canister_c2c_client::neuron_maturity_modulation(cycles_minting_canister_id)
        .await
        .map(|response| response.unwrap_or_default() > 250)
        .unwrap_or_default();

    if is_cycles_dispenser_low || is_modulation_high {
        for neuron_id in neuron_ids {
            info!(neuron_id, "Spawning neuron from maturity");
            manage_nns_neuron_impl(neuron_id, Command::Spawn(Spawn::default())).await;
        }
        true
    } else {
        false
    }
}

async fn disburse_neurons(neuron_ids: Vec<(u64, bool)>) {
    let (nns_ledger_canister_id, cycles_dispenser_canister_id) =
        read_state(|state| (state.data.nns_ledger_canister_id, state.data.cycles_dispenser_canister_id));

    // If the CyclesDispenser has less than 10000 ICP, top it up, otherwise send the ICP to the treasury
    let mut top_up_cycles_dispenser = is_cycles_dispenser_balance_low(nns_ledger_canister_id, cycles_dispenser_canister_id)
        .await
        .unwrap_or(true);

    for (neuron_id, is_large_neuron) in neuron_ids {
        info!(neuron_id, top_up_cycles_dispenser, "Disbursing neuron");

        // Always send to the treasury if this is a large neuron
        let recipient_canister = if is_large_neuron || !top_up_cycles_dispenser {
            SNS_GOVERNANCE_CANISTER_ID
        } else {
            // Set to false so that we only top it up once
            top_up_cycles_dispenser = false;
            cycles_dispenser_canister_id
        };

        let account = nns_governance_canister::types::AccountIdentifier {
            hash: AccountIdentifier::new(&recipient_canister, &DEFAULT_SUBACCOUNT)
                .as_ref()
                .to_vec(),
        };

        manage_nns_neuron_impl(
            neuron_id,
            Command::Disburse(Disburse {
                to_account: Some(account.clone()),
                amount: None,
            }),
        )
        .await;
    }
}

async fn is_cycles_dispenser_balance_low(
    nns_ledger_canister_id: CanisterId,
    cycles_dispenser_canister_id: CanisterId,
) -> Result<bool, C2CError> {
    icrc_ledger_canister_c2c_client::icrc1_balance_of(nns_ledger_canister_id, &Account::from(cycles_dispenser_canister_id))
        .await
        .map(|balance| balance < 10_000 * E8S_PER_ICP)
}

async fn refresh_voting_power(neuron_ids: Vec<u64>) {
    let nns_governance_canister_id = read_state(|state| state.data.nns_governance_canister_id);
    for neuron_id in neuron_ids {
        if nns_governance_canister_c2c_client::manage_neuron(
            nns_governance_canister_id,
            &nns_governance_canister::manage_neuron::Args {
                id: Some(NeuronId { id: neuron_id }),
                neuron_id_or_subaccount: None,
                command: Some(Command::RefreshVotingPower(Empty {})),
            },
        )
        .await
        .is_ok()
        {
            info!(?neuron_id, "Refreshed neuron voting power");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    const NOW: TimestampMillis = 20_000 * DAY_IN_MS;
    const DAY_IN_SECONDS: u64 = DAY_IN_MS / 1000;

    #[test]
    fn dissolving_neuron_is_spawned_from_once_it_no_longer_accrues_maturity() {
        let dissolving =
            |days_remaining: u64| DissolveState::WhenDissolvedTimestampSeconds(NOW / 1000 + days_remaining * DAY_IN_SECONDS);

        for (dissolve_state, maturity_icp, expected) in [
            (dissolving(100), 2, false),
            (dissolving(8), 2, false),
            (dissolving(6), 2, true),
            (dissolving(0), 2, true),
            // Too little maturity to spawn a neuron from
            (dissolving(6), 1, false),
            (DissolveState::DissolveDelaySeconds(DAY_IN_SECONDS), 2, false),
            // So much maturity that a neuron is spawned from it regardless
            (dissolving(100), 1_001, true),
        ] {
            let neuron = neuron(dissolve_state.clone(), maturity_icp * E8S_PER_ICP);
            let to_spawn = neurons_to_spawn(&[neuron], NOW);
            assert_eq!(!to_spawn.is_empty(), expected, "{dissolve_state:?} {maturity_icp}");
        }
    }

    fn neuron(dissolve_state: DissolveState, maturity_e8s_equivalent: u64) -> Neuron {
        Neuron {
            id: Some(NeuronId { id: 1 }),
            account: Vec::new(),
            controller: None,
            hot_keys: Vec::new(),
            cached_neuron_stake_e8s: E8S_PER_ICP,
            neuron_fees_e8s: 0,
            created_timestamp_seconds: 0,
            aging_since_timestamp_seconds: 0,
            spawn_at_timestamp_seconds: None,
            followees: HashMap::new(),
            recent_ballots: Vec::new(),
            kyc_verified: true,
            maturity_e8s_equivalent,
            staked_maturity_e8s_equivalent: None,
            auto_stake_maturity: None,
            not_for_profit: false,
            joined_community_fund_timestamp_seconds: None,
            known_neuron_data: None,
            voting_power_refreshed_timestamp_seconds: None,
            dissolve_state: Some(dissolve_state),
        }
    }
}
