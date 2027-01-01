import { polling } from "@icp-sdk/core/agent";

// About a block on OpenChat's subnets, which make 2.4 of them a second (December 2026). An answer
// takes a block or two to come, so asking again any sooner would mostly find nothing new.
const FIRST_WAIT_MS = 400;
const WAIT_GROWTH = 1.2;
const TIMEOUT_MS = 5 * 60 * 1000;

/**
 * When to ask again for the answer to an update call the IC has accepted but not yet answered: 400
 * ms after being told it isn't there, then 1.2 times as long each time, giving up after five
 * minutes. Every update call the agent polls for uses it.
 *
 * The SDK's own (`polling.defaultStrategy`) grows and gives up the same way, but waits 2 s before
 * it asks a second time and 1.2 s before the third, so its every wait is longer than the one here
 * at the same point. That shows most on a message being sent, which is always polled for and shows
 * as sending until its answer comes: one answered within a second showed as sending for over two.
 * Other calls are only polled for when they take longer than the IC will hold the connection open.
 *
 * Make one for each call: it counts that call's waits.
 */
export function updatePolling(): polling.PollStrategy {
    // Made at the first wait, because the SDK's timeout counts from when it's made, and
    // HttpAgent.update is handed its strategy before the call has even been sent
    let waits: polling.PollStrategy | undefined;
    return (...args) => {
        waits ??= polling.strategy.chain(
            polling.strategy.backoff(FIRST_WAIT_MS, WAIT_GROWTH),
            polling.strategy.timeout(TIMEOUT_MS),
        );
        return waits(...args);
    };
}
