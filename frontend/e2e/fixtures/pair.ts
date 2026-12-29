import { ownReplica } from "../replica/replica.mjs";
import { test as base } from "./users";
import {
    contextOptions,
    expect,
    newUser,
    signInPooled,
    treeOf,
    userIdOf,
    type User,
} from "./users";

/** Two people signed in in this worker's browser, with each one's user id and username. */
export type Pair = { a: User; b: User; idA: string; idB: string; nameA: string; nameB: string };

/**
 * The suite's `test` with `pair`: two people a worker's tests share, so that each test doesn't pay
 * for two sign-ins. Only for tests that can't disturb each other through them: each one works on
 * its own messages (unique text), and starts by opening the chat it needs.
 */
export const test = base.extend<object, { pair: Pair; moderator: User }>({
    // a platform moderator a worker's tests share: the pool has only fifteen
    moderator: [
        async ({ browser }, use, workerInfo) => {
            const moderator = await newUser(
                browser,
                contextOptions(workerInfo),
                "moderator",
                treeOf(workerInfo),
            );
            await signInPooled(moderator, { moderator: true });
            await use(moderator);
            await moderator.context.close();
        },
        { scope: "worker", timeout: 180_000 },
    ],
    pair: [
        async ({ browser }, use, workerInfo) => {
            const tree = treeOf(workerInfo);
            const [a, b] = await Promise.all(
                ["a", "b"].map((label) =>
                    newUser(browser, contextOptions(workerInfo), label, tree),
                ),
            );
            // a is a Diamond member on the suite's replica: a worker's specs make more groups than
            // the 5 a basic member may (MaxGroupsCreated), and a is their owner
            await Promise.all([signInPooled(a, { diamond: ownReplica }), signInPooled(b)]);
            const [idA, idB] = await Promise.all([userIdOf(a), userIdOf(b)]);
            await use({ a, b, idA: idA!, idB: idB!, nameA: a.username!, nameB: b.username! });
            await Promise.all([a.context.close(), b.context.close()]);
        },
        { scope: "worker", timeout: 180_000 },
    ],
});

export { expect };
