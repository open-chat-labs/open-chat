import type { CommunityIdentifier, GroupChatIdentifier } from "@shared";

type Joined = {
    id: GroupChatIdentifier | CommunityIdentifier;
    localUserIndex: string;
    joined: bigint;
};

export type UnsyncedJoinsDeps = {
    /** Whether the chat itself says the user is no longer in it. False if it can't be asked. */
    confirmRemoved: (join: Joined) => Promise<boolean>;
    onRemoved: (id: Joined["id"]) => void;
    retryMs: number;
};

// a minute of asking: past that the chat stays, until another removal is reported or a reload
const MAX_ATTEMPTS = 12;

/**
 * The groups and communities the user has joined that no chats update has brought in yet (#11308).
 *
 * The user's canister hears of a join after the client does, so a removal it reports of one of
 * these may be an older one, from before the user joined again. The chat itself is asked, until it
 * says the user has gone, an update brings the join in, or a minute is up.
 */
export class UnsyncedJoins {
    #joins = new Map<string, Joined & { confirming: boolean }>();

    constructor(private deps: UnsyncedJoinsDeps) {}

    add({
        id,
        localUserIndex,
        membership,
    }: Omit<Joined, "joined"> & { membership: { joined: bigint } }) {
        this.#joins.set(canisterId(id), {
            id,
            localUserIndex,
            joined: membership.joined,
            confirming: false,
        });
    }

    /** An update has the chat: unless it's from before the user joined, removals are taken at once */
    synced(id: Joined["id"], joined: bigint): void {
        const join = this.#joins.get(canisterId(id));
        if (join !== undefined && joined >= join.joined) this.#joins.delete(canisterId(id));
    }

    /** Whether a reported removal has to wait for the chat to be asked, which this starts */
    defersRemoval(id: Joined["id"]): boolean {
        const join = this.#joins.get(canisterId(id));
        if (join === undefined) return false;
        if (!join.confirming) {
            join.confirming = true;
            void this.#confirm(join);
        }
        return true;
    }

    clear(): void {
        this.#joins.clear();
    }

    async #confirm(join: Joined & { confirming: boolean }): Promise<void> {
        const key = canisterId(join.id);
        for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
            const removed = await this.deps.confirmRemoved(join).catch(() => false);
            if (this.#joins.get(key) !== join) return;
            if (removed) {
                this.#joins.delete(key);
                this.deps.onRemoved(join.id);
                return;
            }
            await new Promise((resolve) => setTimeout(resolve, this.deps.retryMs));
            if (this.#joins.get(key) !== join) return;
        }
        join.confirming = false;
    }
}

function canisterId(id: Joined["id"]): string {
    return id.kind === "community" ? id.communityId : id.groupId;
}
