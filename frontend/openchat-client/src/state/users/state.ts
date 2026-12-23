// Not really sure whether to make this separate or not yet. Feels like a thing.
import { isDeletedUser, type ReadonlyMap, type ReadonlySet, type UserSummary } from "@shared";
import { dequal } from "dequal";
import {
    allUsersStore,
    blockedUsersStore,
    serverBlockedUsersStore,
    suspendedUsersStore,
    webhookUserIdsStore,
} from "./stores";

export class UsersState {
    #allUsers!: ReadonlyMap<string, UserSummary>;
    #blockedUsers!: ReadonlySet<string>;
    #suspendedUsers!: ReadonlySet<string>;
    #specialUsers: ReadonlySet<string> = new Set();
    // Moves on whenever the users change, since the map of them is updated in place
    #version = 0;

    constructor() {
        allUsersStore.subscribe((val) => {
            this.#allUsers = val;
            this.#version++;
        });
        blockedUsersStore.subscribe((val) => (this.#blockedUsers = val));
        suspendedUsersStore.subscribe((val) => (this.#suspendedUsers = val));
    }

    get version(): number {
        return this.#version;
    }

    setBlockedUsers(userIds: string[]) {
        serverBlockedUsersStore.set(new Set(userIds));
    }

    blockUser(userId: string) {
        serverBlockedUsersStore.update((users) => {
            users.add(userId);
            return new Set([...users]);
        });
    }

    unblockUser(userId: string) {
        serverBlockedUsersStore.update((users) => {
            if (users.has(userId)) {
                users.delete(userId);
                return new Set([...users]);
            }
            return users;
        });
    }

    addUser(user: UserSummary) {
        allUsersStore.update((map) => {
            map.set(user.userId, user);
            return map;
        });
        this.#updateSuspended([user]);
    }

    // Publishes only if a user is new or has changed. Users are refreshed all the time, everyone
    // the user has a direct chat with once a minute, and nearly always come back as they were,
    // while each publish re-runs every reader of the store.
    addMany(users: UserSummary[]) {
        const changed = new Map<string, UserSummary>();
        for (const user of users) {
            const current = changed.get(user.userId) ?? this.#allUsers.get(user.userId);
            // The very summary the store holds may have been changed in place, so it counts as changed
            if (current !== undefined && current !== user && sameApartFromUpdated(current, user)) {
                // Not shown anywhere, so the summary views hold is brought up to date in place
                current.updated = user.updated;
            } else {
                changed.set(user.userId, user);
            }
        }
        if (changed.size > 0) {
            allUsersStore.update((map) => {
                changed.forEach((u) => map.set(u.userId, u));
                return map;
            });
        }
        this.#updateSuspended(users);
    }

    // Deleted users are left as they are, else they'd be requested again once this goes stale
    setUpdated(userIds: string[], timestamp: bigint) {
        const toUpdate = userIds.filter((id) => {
            const user = allUsersStore.value.get(id);
            return user !== undefined && !isDeletedUser(user) && user.updated !== timestamp;
        });
        if (toUpdate.length === 0) return;

        allUsersStore.update((map) => {
            for (const userId of toUpdate) {
                const user = map.get(userId);
                if (user !== undefined) {
                    user.updated = timestamp;
                    map.set(userId, user);
                }
            }
            return map;
        });
    }

    userSuspended(userId: string, suspended: boolean) {
        const existing = allUsersStore.value.get(userId);
        if (existing === undefined || existing.suspended === suspended) return;

        allUsersStore.update((users) => {
            const u = users.get(userId);
            if (u) {
                // a new summary, not the old one changed: a view that holds the user (a DM's
                // header) sees the change only if the user it reads is a different object
                users.set(userId, { ...u, suspended });
                suspendedUsersStore.update((s) => {
                    if (suspended) {
                        s.add(userId);
                    } else {
                        s.delete(userId);
                    }
                    return s;
                });
            }
            return users;
        });
    }

    setSpecialUsers(users: UserSummary[]) {
        this.#specialUsers = new Set(users.map((u) => u.userId));
        this.addMany(users);
    }

    get(userId: string): UserSummary | undefined {
        return this.#allUsers.get(userId);
    }

    has(userId: string): boolean {
        return this.#allUsers.has(userId);
    }

    addWebhookIds(webhooks: string[]) {
        const toAdd = webhooks.filter((id) => !webhookUserIdsStore.value.has(id));
        if (toAdd.length > 0) {
            webhookUserIdsStore.update((set) => {
                for (const webhook of webhooks) {
                    set.add(webhook);
                }
                return set;
            });
        }
    }

    updateUser(userId: string, updater: (user: UserSummary) => UserSummary | undefined): void {
        const user = this.get(userId);
        if (user !== undefined) {
            const updated = updater(user);
            if (updated !== undefined) {
                this.addUser(updated);
            }
        }
    }

    get blockedUsers() {
        return this.#blockedUsers;
    }

    get allUsers() {
        return this.#allUsers;
    }

    get specialUsers() {
        return this.#specialUsers;
    }

    get suspendedUsers() {
        return this.#suspendedUsers;
    }

    #updateSuspended(users: Iterable<UserSummary>) {
        const toAdd = new Set<string>();
        const toRemove = new Set<string>();
        for (const user of users) {
            if (user.suspended) {
                if (!this.#suspendedUsers.has(user.userId)) {
                    toAdd.add(user.userId);
                }
            } else if (this.#suspendedUsers.has(user.userId)) {
                toRemove.add(user.userId);
            }
        }
        if (toAdd.size > 0 || toRemove.size > 0) {
            suspendedUsersStore.update((set) => {
                for (const userId of toAdd) {
                    set.add(userId);
                }
                for (const userId of toRemove) {
                    set.delete(userId);
                }
                return set;
            });
        }
    }
}

// Whether two summaries of a user differ in nothing but when each was last updated
function sameApartFromUpdated(a: UserSummary, b: UserSummary): boolean {
    return dequal({ ...a, updated: b.updated }, b);
}

export const userStore = new UsersState();
