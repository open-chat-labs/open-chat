import { deletedUser, isDeletedUser, type UserSummary } from "@shared";
import { allUsersStore, suspendedUsersStore } from "./stores";
import { userStore } from "./state";

function user(userId: string, suspended = false): UserSummary {
    return {
        kind: "user",
        userId,
        username: userId,
        displayName: undefined,
        updated: BigInt(0),
        suspended,
        diamondStatus: "inactive",
        chitBalance: 0,
        totalChitEarned: 0,
        streak: 0,
        maxStreak: 0,
        isUniquePerson: false,
        hideOnlineStatus: false,
    };
}

describe("user store no-op publishes", () => {
    let publishes = 0;
    let suspendedPublishes = 0;
    let unsubs: (() => void)[] = [];

    beforeEach(() => {
        allUsersStore.set(new Map());
        suspendedUsersStore.set(new Set());
        userStore.addMany([user("a"), user("b")]);
        unsubs = [
            allUsersStore.subscribe(() => publishes++),
            suspendedUsersStore.subscribe(() => suspendedPublishes++),
        ];
        publishes = 0;
        suspendedPublishes = 0;
    });

    afterEach(() => unsubs.forEach((u) => u()));

    describe("setUpdated", () => {
        // #11367: when a user was last checked isn't shown anywhere, and each publish re-runs
        // every reader of the store. A user cached under an id from before their migration is
        // asked for every session and only ever comes back under the new one.
        test("brings the users the store holds up to date without publishing them", () => {
            const a = userStore.get("a");
            userStore.setUpdated(["a", "b"], BigInt(5));
            expect(publishes).toBe(0);
            expect(userStore.get("a")).toBe(a);
            expect(userStore.get("a")?.updated).toBe(BigInt(5));
            expect(userStore.get("b")?.updated).toBe(BigInt(5));
        });

        test("empty list does not publish", () => {
            userStore.setUpdated([], BigInt(5));
            expect(publishes).toBe(0);
        });

        test("unknown users do not publish", () => {
            userStore.setUpdated(["x", "y"], BigInt(5));
            expect(publishes).toBe(0);
        });

        test("already at that timestamp does not publish", () => {
            userStore.setUpdated(["a"], BigInt(5));
            publishes = 0;
            userStore.setUpdated(["a"], BigInt(5));
            expect(publishes).toBe(0);
        });

        test("unknown users among them are passed over", () => {
            userStore.setUpdated(["x", "a"], BigInt(5));
            expect(publishes).toBe(0);
            expect(userStore.get("x")).toBeUndefined();
            expect(userStore.get("a")?.updated).toBe(BigInt(5));
        });

        test("deleted users are left as they are", () => {
            userStore.addMany([deletedUser("d")]);
            publishes = 0;
            userStore.setUpdated(["d", "a"], BigInt(5));
            expect(publishes).toBe(0);
            expect(isDeletedUser(userStore.get("d"))).toBe(true);
            expect(userStore.get("a")?.updated).toBe(BigInt(5));
        });
    });

    describe("userSuspended", () => {
        test("real change publishes both stores", () => {
            userStore.userSuspended("a", true);
            expect(publishes).toBe(1);
            expect(suspendedPublishes).toBe(1);
            expect(userStore.get("a")?.suspended).toBe(true);
            expect(userStore.suspendedUsers.has("a")).toBe(true);
        });

        test("replaces the user rather than changing the one views hold", () => {
            const before = userStore.get("a");
            userStore.userSuspended("a", true);
            expect(userStore.get("a")).not.toBe(before);
            expect(before?.suspended).toBe(false);
        });

        test("unknown user does not publish", () => {
            userStore.userSuspended("x", true);
            expect(publishes).toBe(0);
            expect(suspendedPublishes).toBe(0);
        });

        test("already in that state does not publish", () => {
            userStore.userSuspended("a", true);
            publishes = 0;
            suspendedPublishes = 0;
            userStore.userSuspended("a", true);
            expect(publishes).toBe(0);
            expect(suspendedPublishes).toBe(0);
        });
    });

    describe("addMany", () => {
        test("empty list does not publish", () => {
            userStore.addMany([]);
            expect(publishes).toBe(0);
        });

        // the minute's refresh of everyone the user has a direct chat with: copies from the worker,
        // the same but for when they were updated
        test("users who come back as they were do not publish, and views keep the summaries they hold", () => {
            const [a, b] = [userStore.get("a"), userStore.get("b")];
            const avatar = { canisterId: "a", blobId: 1n };
            userStore.addMany([{ ...user("c"), blobReference: avatar }]);
            const c = userStore.get("c");
            publishes = 0;

            userStore.addMany([
                { ...user("a"), updated: 5n },
                { ...user("b"), updated: 5n },
                { ...user("c"), blobReference: { ...avatar }, updated: 5n },
            ]);

            expect(publishes).toBe(0);
            expect(userStore.get("a")).toBe(a);
            expect(userStore.get("b")).toBe(b);
            expect(userStore.get("c")).toBe(c);
        });

        // or they'd be asked for again a minute later, as if they'd never been refreshed
        test("users who come back as they were are still marked as updated", () => {
            userStore.addMany([{ ...user("a"), updated: 5n }]);

            expect(userStore.get("a")?.updated).toBe(5n);
        });

        test("a changed user publishes once, and only they are replaced", () => {
            const [a, b] = [userStore.get("a"), userStore.get("b")];

            userStore.addMany([
                { ...user("a"), username: "alice", updated: 5n },
                { ...user("b"), updated: 5n },
            ]);

            expect(publishes).toBe(1);
            expect(userStore.get("a")).not.toBe(a);
            expect(userStore.get("a")?.username).toBe("alice");
            expect(a?.username).toBe("a");
            expect(userStore.get("b")).toBe(b);
        });

        test("a new user publishes", () => {
            userStore.addMany([user("c")]);

            expect(publishes).toBe(1);
            expect(userStore.get("c")?.userId).toBe("c");
        });

        test("the summary the store holds, changed in place, publishes", () => {
            const a = userStore.get("a")!;
            a.username = "alice";

            userStore.addMany([a]);

            expect(publishes).toBe(1);
        });

        test("the last of two summaries of one user is the one kept", () => {
            userStore.addMany([
                { ...user("a"), username: "alice" },
                { ...user("a"), username: "alicia" },
            ]);

            expect(publishes).toBe(1);
            expect(userStore.get("a")?.username).toBe("alicia");
        });

        test("a user who is suspended when they come back joins the suspended users", () => {
            userStore.addMany([user("a", true)]);

            expect(publishes).toBe(1);
            expect(suspendedPublishes).toBe(1);
            expect(userStore.suspendedUsers.has("a")).toBe(true);
        });
    });
});
