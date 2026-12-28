import {
    allUsersStore,
    blockedUsersStore,
    currentUserIdStore,
    isDeletedUser,
    profileBlock,
    selectedChatBlockedUsersStore,
    selectedChatSummaryStore,
    selectedCommunityBlockedUsersStore,
    selectedCommunitySummaryStore,
    type OpenChat,
    type ProfileBlock,
    type PublicProfile,
    type UserSummary,
} from "@client";
import { reactiveValue } from "@src/utils/reactiveValue";

/** What a card showed, for a card that shows the same person again (going back to it). */
export type ProfileCardShown = {
    user: UserSummary;
    profile: PublicProfile;
    lastOnline: number | undefined;
};

/**
 * A profile card's user and public profile, loaded as the card opens. `onGone` is called, and the
 * card closes, when the profile can't be loaded, when loading the user fails, or when the user
 * turns out to have deleted their account. The user id is the one the card opened with, so a card
 * closed while loading never loads another user. A card opened again (back from the dialog it
 * handed off to) starts from what it showed (`shown`), so it shows at once, and loads them again
 * over it.
 *
 * Nothing waits for the user to be loaded again. The card starts from the user the app already
 * has, and asks for the profile and when they were last online at once: the profile's cached copy
 * comes from the device before the user's round trip to the UserIndex is back. Only a card with
 * no user to start from holds the profile until the user has come, as every card used to.
 */
export class ProfileCardData {
    #user = $state<UserSummary>();
    #profile = $state<PublicProfile>();
    // when they were last online (ms), once known
    #lastOnline = $state<number>();
    /** Resolves once the public profile has loaded. */
    readonly loaded: Promise<void>;

    constructor(client: OpenChat, userId: string, onGone: () => void, shown?: ProfileCardShown) {
        this.#user = shown?.user ?? allUsersStore.value.get(userId);
        this.#profile = shown?.profile;
        this.#lastOnline = shown?.lastOnline;
        let resolveLoaded: () => void = () => undefined;
        this.loaded = new Promise((resolve) => (resolveLoaded = resolve));
        void this.#load(client, userId, onGone, resolveLoaded);
    }

    get user(): UserSummary | undefined {
        return this.#user;
    }

    get profile(): PublicProfile | undefined {
        return this.#profile;
    }

    get lastOnline(): number | undefined {
        return this.#lastOnline;
    }

    /** What it shows, once the user and their profile have loaded. */
    get shown(): ProfileCardShown | undefined {
        if (this.#user === undefined || this.#profile === undefined) return undefined;
        return { user: this.#user, profile: this.#profile, lastOnline: this.#lastOnline };
    }

    async #loadLastOnline(client: OpenChat, userId: string) {
        try {
            this.#lastOnline = await client.getLastOnlineDate(userId, Date.now());
        } catch (e) {
            console.log("Failed to load when the user was last online", e);
        }
    }

    async #load(client: OpenChat, userId: string, onGone: () => void, loaded: () => void) {
        // the card closes once, whichever of them it is that has gone
        let gone = false;
        const close = () => {
            if (gone) return;
            gone = true;
            onGone();
        };
        const showProfile = (profile: PublicProfile | undefined) => {
            this.#profile = profile;
            if (profile === undefined) {
                close();
            } else {
                loaded();
            }
        };
        // A card with no user to start from shows the profile once the request for the user is
        // back, as it always did: the old modals open on the profile alone, and would open empty.
        // Back with nobody (offline, say), the profile is still shown, on its own, as it always
        // was: the DM details show its bio and background without a user.
        let userSettled = this.#user !== undefined;
        const held: (PublicProfile | undefined)[] = [];
        client.getPublicProfile(userId).subscribe({
            onResult: (profile) => {
                if (gone) return;
                if (userSettled) {
                    showProfile(profile);
                } else {
                    held.push(profile);
                }
            },
        });
        // when a user was last online is only known for one the app has (getLastOnlineDate)
        const known = allUsersStore.value.has(userId);
        if (known) void this.#loadLastOnline(client, userId);
        let user: UserSummary | undefined;
        try {
            user = await client.getUser(userId);
        } catch (e) {
            client.logError("Failed to load user profile", e);
            close();
            return;
        }
        if (user === undefined && isDeletedUser(allUsersStore.value.get(userId))) {
            // Found only now to have deleted their account. The profile of a user known to be
            // deleted comes back undefined, which closes the card, but this one was asked for
            // before that was known.
            this.#user = undefined;
            this.#profile = undefined;
            close();
            return;
        }
        // a user the app has who can't be loaded again (offline, say) stays as they were
        this.#user = user ?? this.#user;
        userSettled = true;
        if (!gone && held.length > 0) showProfile(held[held.length - 1]);
        if (!known) void this.#loadLastOnline(client, userId);
    }
}

/**
 * A `ProfileCardData`'s `onGone` for `userId`, for a sheet that shows one person after another and
 * whose `close` closes it whoever it's showing: it closes only while it's still showing them
 * (`showing`, read when it's called). A late answer about someone it showed before (their profile
 * slow, then not found) then can't close it on someone else, nor reopen anything.
 */
export function closeIfShowing(
    userId: string,
    showing: () => string | undefined,
    close: () => void,
): () => void {
    return () => {
        if (showing() === userId) close();
    };
}

/**
 * What a profile card offers to block or unblock (`profileBlock`), from the selected chat and
 * community and their blocked lists, following them as they change.
 */
export class ProfileCardBlock {
    #me = reactiveValue(currentUserIdStore);
    #chat = reactiveValue(selectedChatSummaryStore);
    #community = reactiveValue(selectedCommunitySummaryStore);
    #blockedUsers = reactiveValue(blockedUsersStore);
    #blockedChatUsers = reactiveValue(selectedChatBlockedUsersStore);
    #blockedCommunityUsers = reactiveValue(selectedCommunityBlockedUsersStore);

    constructor(
        private client: OpenChat,
        private userId: string,
        private inGlobalContext: boolean,
    ) {}

    get current(): ProfileBlock {
        return profileBlock({
            userId: this.userId,
            isMe: this.userId === this.#me(),
            inGlobalContext: this.inGlobalContext,
            chat: this.#chat(),
            community: this.#community(),
            blockedUsers: this.#blockedUsers(),
            blockedChatUsers: this.#blockedChatUsers(),
            blockedCommunityUsers: this.#blockedCommunityUsers(),
            canBlockUsers: (id) => this.client.canBlockUsers(id),
        });
    }
}
