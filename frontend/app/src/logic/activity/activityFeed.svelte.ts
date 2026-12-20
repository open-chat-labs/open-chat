import {
    currentUserIdStore,
    formatTokens,
    ownUserAvatarUrl,
    type BridgedUserSummary,
    type CommunityIdentifier,
    type CryptocurrencyDetails,
    type MessageActivityEvent,
    type MessageFormatter,
    type OpenChat,
    type UserLookup,
} from "@client";
import { interpolateNewUi } from "@src/i18n/i18n";
import { messageAuthorName } from "@src/logic/chats/latestMessagePreview";
import { reactorsLabel } from "@src/logic/conversation/messageRow";
import { typedMentions } from "@src/logic/conversation/typedMentions";
import { buildDisplayName } from "@src/utils/user";
import { activityFeedState } from "./activity.svelte";
import { activityChatName, activityPlaceName } from "./activityChatName";
import { activityEntry, type ActivityContext, type ActivityEntry } from "./activityItem";

// What the web's feed (web/features/activity) and the native Activity tab (native/features/activity)
// share besides the items: the context the items are made in, the feed's loading, and marking it
// read.

/** What `activityContext` reads: the client and the stores' values, as a screen has them. */
export type ActivityContextDeps = {
    client: Pick<
        OpenChat,
        | "displayName"
        | "getDisplayName"
        | "lookupChatSummary"
        | "getContentAsText"
        | "formatMessageDate"
        | "toShortTimeString"
        | "toRelativeTime"
    >;
    /** The app's translator ($_). */
    formatter: MessageFormatter;
    /** The signed-in user (currentUserIdStore). */
    me: string;
    /** allUsersStore. */
    users: UserLookup;
    /** bridgedUsersStore. */
    bridgedUsers: { get(key: string): BridgedUserSummary | undefined };
    /** userGroupSummariesStore: every community's groups, for a mention of one. */
    userGroups: { get(id: number): { name: string } | undefined };
    /** cryptoLookup: the tokens, for a tip's chips. */
    tokens: { get(ledger: string): CryptocurrencyDetails | undefined };
    /** communitiesStore, for a channel's community's name. */
    communityName: (id: CommunityIdentifier) => string | undefined;
    /** The feed's read-up-to time (messageActivitySummaryStore). */
    readUpTo: bigint;
    /**
     * How a row says where and when: `feed` (the default, the web's) as the old feeds did,
     * "Community > channel" and a clock time; `native` as the native prototype does, "Private
     * chat" or "Community / #channel" and the time since ("12 min", as the old mobile feed's).
     */
    rows?: "feed" | "native";
};

/** The lookups and wording the feed's items are made with (`activityItem`). */
export function activityContext(deps: ActivityContextDeps): ActivityContext {
    const { client, formatter, me, users } = deps;
    const native = deps.rows === "native";
    return {
        me,
        you: formatter("you"),
        anon: formatter("activity.anon"),
        missing: formatter("activity.missingMessage"),
        userName: (userId) => client.displayName(users.get(userId)),
        reactors: (userIds) => reactorsLabel(formatter, userIds, me, users),
        avatar: (userId) => ownUserAvatarUrl(users.get(userId)),
        token: (ledger) => {
            const token = deps.tokens.get(ledger);
            return token === undefined
                ? undefined
                : {
                      symbol: token.symbol,
                      logo: token.logo,
                      amount: (e8s) => formatTokens(e8s, token.decimals),
                  };
        },
        author: (message) =>
            messageAuthorName(message, {
                formatter,
                me,
                displayName: (userId, kind) => buildDisplayName(users, userId, kind, false),
                bridgedUsers: deps.bridgedUsers,
                users,
            }),
        chatName: (context) =>
            native
                ? activityPlaceName(client.lookupChatSummary(context.chatId), context, {
                      communityName: deps.communityName,
                      privateChat: formatter("native.activity.privateChat"),
                      thread: formatter("thread.title"),
                  })
                : activityChatName(client.lookupChatSummary(context.chatId), context, {
                      displayName: (userId) => client.getDisplayName(userId),
                      communityName: deps.communityName,
                      thread: formatter("thread.title"),
                  }),
        contentText: (content) => client.getContentAsText(formatter, content),
        // the feed can be any community's channels': every community's groups, looked up
        // only for a message that mentions one
        mentionsAsTyped: typedMentions({ users, userGroups: deps.userGroups }),
        text: (key) => interpolateNewUi(formatter, key),
        day: (timestamp) =>
            client.formatMessageDate(timestamp, formatter("today"), formatter("yesterday")),
        time: (timestamp) =>
            native
                ? client.toRelativeTime(timestamp)
                : client.toShortTimeString(new Date(Number(timestamp))),
        readUpTo: deps.readUpTo,
    };
}

/**
 * The feed's entries, one for every event (`activityEntry`). They're not made from the items'
 * context (`activityContext`), which is new at any change to the chats or users: a feed can be
 * 1,000 events long, and a row's item is made only while it's on screen.
 */
export function activityEntries(
    events: MessageActivityEvent[],
    deps: Pick<ActivityContextDeps, "formatter" | "readUpTo"> & {
        client: Pick<OpenChat, "formatMessageDate">;
    },
): ActivityEntry[] {
    const today = deps.formatter("today");
    const yesterday = deps.formatter("yesterday");
    const ctx = {
        day: (timestamp: bigint) => deps.client.formatMessageDate(timestamp, today, yesterday),
        readUpTo: deps.readUpTo,
    };
    return events.map((event) => activityEntry(event, ctx));
}

/**
 * The feed's loading, as the old feed loaded it: (again) whenever the summary says there's newer
 * activity than it has. A load that fails says so (`failed`, with Retry) rather than loading for
 * ever. Retry only clears the failure, and the screen loads again, so one load runs at a time; a
 * load that's been superseded can't mark a later one failed.
 */
export class ActivityFeedLoad {
    #failed = $state(false);
    // from a load's start until it first answers or fails. Not state: a load that answered would
    // then run the screen's effect again, and one that left the feed behind the summary (a lagging
    // replica) would start the next at once, and so on
    #loading = false;
    #attempt = 0;
    #client: Pick<OpenChat, "subscribeToMessageActivityFeed">;

    constructor(client: Pick<OpenChat, "subscribeToMessageActivityFeed">) {
        this.#client = client;
    }

    get failed(): boolean {
        return this.#failed;
    }

    /**
     * Whether to load now: the summary's `latest` is newer than the feed has, and no load is
     * running or has failed. Not until the summary is in (`summaryIn`: the chats are): its
     * read-up-to time is 0 till then, which would show every row unread.
     */
    needed(summaryIn: boolean, latest: bigint): boolean {
        if (!summaryIn || this.#failed || this.#loading) return false;
        return !(activityFeedState.initialised && latest <= activityFeedState.latestTimestamp);
    }

    load(): void {
        const mine = ++this.#attempt;
        this.#loading = true;
        this.#client.subscribeToMessageActivityFeed(
            (response) => {
                activityFeedState.activityEvents = response.events;
                if (mine === this.#attempt) this.#loading = false;
            },
            () => {
                if (mine !== this.#attempt) return;
                this.#loading = false;
                this.#failed = true;
            },
        );
    }

    retry(): void {
        this.#failed = false;
    }
}

// The latest time the signed-in user has marked the feed read up to, kept with whose it is (signing
// out doesn't reload the page). The summary's read-up-to time stays the server's until the next
// sync, so without it opening an older event after a newer one sent a lower time, and the newer
// one was unread again after a reload (#10709).
let marked: { userId: string; upTo: bigint } | undefined;

/**
 * Marks the feed read up to `upTo` (`readUpTo`: the server's read-up-to time). The client undoes a
 * mark that failed and says so, and a mark that didn't stick rejects here, for the feed to roll its
 * own back and say so. Nothing to do (no time, or one already read or marked) resolves at once, so
 * the read-up-to time never moves backwards.
 *
 * It used to check the summary store's read-up-to time after the mark instead, which stays the
 * server's until the next sync: a mark that worked was taken for one that hadn't ("Couldn't update
 * that" after Mark all read).
 */
export async function markActivityRead(
    client: Pick<OpenChat, "markActivityFeedRead">,
    upTo: bigint | undefined,
    readUpTo: bigint,
): Promise<void> {
    const me = currentUserIdStore.value;
    const markedUpTo = marked?.userId === me ? marked.upTo : 0n;
    if (upTo === undefined || upTo <= readUpTo || upTo <= markedUpTo) return;
    const previous = marked;
    marked = { userId: me, upTo };
    if (!(await client.markActivityFeedRead(upTo))) {
        // unless a later mark has moved it on since
        if (marked?.userId === me && marked.upTo === upTo) marked = previous;
        throw new Error("markActivityFeedRead");
    }
}
