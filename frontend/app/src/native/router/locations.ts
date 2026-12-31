import {
    routeForChatIdentifier,
    routeForScope,
    type AttachmentContent,
    type BotInstallationLocation,
    type ChatIdentifier,
    type ChatListScope,
    type CommunityIdentifier,
    type ExternalBotLike,
    type MessageContext,
    type MultiUserChat,
    type MultiUserChatIdentifier,
    type NervousSystemDetails,
    type RouteParams,
    type WalletRoute,
} from "@client";
import type { ComposerBuilder } from "@src/logic/composer/composer";
import type { ExploreShelfKey } from "../features/explore/explore.adapter";
import type { ChatRoute } from "@src/logic/conversation/selectRouteChat";
import { isLandingPageRoute } from "@src/utils/urls";

// Where each URL is in the native tree (native design notes §1 Structure): which of the five tabs,
// and the push stack on it, from the tab's root to the screen the URL names. The URLs are the web
// tree's (utils/routeTable.ts, src/web/ROUTES.md); the native tree never makes up its own, so the
// same URL opens the same place in either tree, and a shared link or a notification lands in the
// right place whichever one is mounted. `/chats/user/x` is the Chats tab with the list, then the
// conversation.

export const NATIVE_TABS = ["chats", "communities", "wallet", "activity", "you"] as const;
export type NativeTabId = (typeof NATIVE_TABS)[number];

type WalletFlow = Extract<WalletRoute, { view: "send" | "receive" | "swap" }>;

/** A screen of the native tree: a tab's root, or one pushed onto its stack. */
export type NativeScreen =
    // the tabs' roots
    | { kind: "chats"; scope: ChatListScope }
    | { kind: "communities"; communityId: CommunityIdentifier }
    | { kind: "wallet" }
    | { kind: "activity" }
    | { kind: "you" }
    // pushed
    | { kind: "conversation"; route: ChatRoute }
    | { kind: "thread"; route: ChatRoute }
    | { kind: "threads"; scope: ChatListScope }
    // its search text, in the URL (`?q=`) so Back and a reload keep it
    | { kind: "explore"; text: string }
    | { kind: "token"; ledger: string }
    | { kind: "wallet_flow"; view: WalletFlow["view"]; ledger?: string }
    | { kind: "recipients" }
    | { kind: "admin" }
    // pushed without a URL of their own (LocalScreen), but for CHIT's settings (?profile=chit) and
    // Diamond (?diamond) over the You tab
    | LocalScreen;

/** The You tab's settings pages (native design notes §3.11). */
export type SettingsPage =
    | "appearance"
    | "notifications"
    | "chats"
    | "communities"
    | "storage"
    | "bots"
    | "account"
    | "chit"
    | "stats"
    | "linked_accounts"
    | "about";

/**
 * A group's or channel's settings page, from its details (native plan 10's Manage, the cover's Edit
 * group): N7's screens (plan 11; Bots and webhooks and Stats are placeholders).
 */
export type GroupSettingsPage = "edit" | "gates" | "rules" | "permissions" | "bots" | "stats";

/**
 * A community's settings page, from its details' Manage (native plan 12 "Community details": N7's
 * screens) and its cover's Edit; Invite people too, from its page's menu.
 */
export type CommunitySettingsPage =
    | "edit"
    | "channels"
    | "user_groups"
    | "invite"
    | "gates"
    | "rules"
    | "permissions"
    | "bots"
    | "stats";

/** Create group's gates, rules and permissions, pushed from its Settings card (N7). */
export type NewGroupSettingsPage = "gates" | "rules" | "permissions";

/** A gate with entries (several tokens or nervous systems), whose entries get their own screens. */
export type GateWithEntries = "payment_gate" | "token_balance_gate" | "neuron_gate";

/** Its screens: the entries, picking a token or nervous system, then its value. */
export type GateEntriesStep = "list" | "pick" | "value";

/**
 * A screen with no URL on the web (New chat, a builder, a settings page): pushed over the screen
 * showing without changing the URL, as the web opens a local dialog (TabStacks.push).
 */
export type LocalScreen =
    | { kind: "new_chat" }
    // Create group, or with `channel`, a new channel in that community (N7, its Channels page),
    // which with `embedded` shows an external page in place of messages
    | { kind: "new_group"; channel?: CommunityIdentifier; embedded?: boolean }
    | { kind: "chit" }
    // Diamond membership: the You tab's at its URL (the web's ?diamond dialog, DIAMOND_URL), and
    // pushed over the screen showing from anywhere else (DIAMOND_SCREEN)
    | { kind: "diamond" }
    // CHIT's Streak insurance, from its hero (N11); never in an app store build
    | { kind: "streak_insurance" }
    // the achievements (ways to earn CHIT), from CHIT's View all (N11)
    | { kind: "achievements" }
    // today's daily puzzle, a game's or the first on today's rota, from CHIT's puzzle row and a
    // result card's Play (N11)
    | { kind: "daily_puzzle"; gameId?: string }
    | { kind: "edit_profile" }
    | { kind: "settings"; page: SettingsPage }
    | { kind: "chat_details"; chatId: ChatIdentifier }
    // a message's info, from its long-press menu (N5d)
    | { kind: "message_info"; chatId: ChatIdentifier; messageId: bigint }
    // a group's or channel's pinned messages, from the conversation's pinned strip (plan 04)
    | { kind: "pinned_messages"; chatId: MultiUserChatIdentifier }
    // a proposals group's filters, from the conversation's menu: the selected chat's
    | { kind: "proposal_filters" }
    // a group's or channel's members, from its details (N6)
    | { kind: "chat_members"; chatId: MultiUserChatIdentifier }
    // Invite people (plan 10), from a group's or channel's details and its Members screen
    | { kind: "invite_people"; chatId: MultiUserChatIdentifier }
    // a group's or channel's settings page, from its details (N7's)
    | { kind: "group_settings"; chatId: MultiUserChatIdentifier; page: GroupSettingsPage }
    // Create group's gates, rules or permissions, from its Settings card (N7): its draft's
    | { kind: "new_group_settings"; page: NewGroupSettingsPage }
    // a payment, minimum balance or neuron gate's entries, from Access gates (N7, the design's
    // screens): the access gates page's draft's (gatesEditor)
    | { kind: "gate_entries"; gate: GateWithEntries; step: GateEntriesStep }
    // You → Account's Delete account, its steps before it deletes
    | { kind: "delete_account" }
    // a builder from a conversation's attach panel (a poll, a prize …), for that chat or thread
    | ({ kind: "builder"; builder: ComposerBuilder; messageContext: MessageContext } & BuilderStart)
    // making a proposal to the nervous system a proposals chat is for, from its menu (#11199);
    // never in an app store build
    | { kind: "make_proposal"; chat: MultiUserChat; nervousSystem: NervousSystemDetails }
    // an Explore shelf's View all (N8b)
    | { kind: "explore_list"; shelf: ExploreShelfKey }
    // a community's details, from its page's header and Manage (N8a)
    | { kind: "community_details"; communityId: CommunityIdentifier }
    // a community's members, from its details' Members row (plan 10's Members screen)
    | { kind: "community_members"; communityId: CommunityIdentifier }
    // a community's search (its channels), from its details' Search tile
    | { kind: "community_search"; communityId: CommunityIdentifier }
    // a community's settings page, from its details' Manage and Edit, and its page's menu (N7)
    | { kind: "community_settings"; communityId: CommunityIdentifier; page: CommunitySettingsPage }
    // the wallet's Receive for one token, over the screen showing (receiveScreen): a join's payment
    // or balance the wallet can't cover. The wallet's own is at its URL
    | { kind: "wallet_flow"; view: "receive"; ledger: string }
    // a community's user group, made or changed, from its User groups page (N7); a new one has no id
    | { kind: "user_group"; communityId: CommunityIdentifier; userGroupId: number | undefined }
    // Manage → Bots and webhooks' Add a bot: the bots that can be installed there (N7)
    | { kind: "bot_add"; location: BotInstallationLocation }
    // a bot to install there, or an installed one's permissions, from Add a bot and a bot's ⋯ (N7)
    | { kind: "bot"; location: BotInstallationLocation; bot: ExternalBotLike }
    // a group's or channel's webhook, registered (no id) or edited, from Bots and webhooks (N7)
    | { kind: "webhook"; chatId: MultiUserChatIdentifier; webhookId: string | undefined }
    // Create community, from the Communities switcher's sheet (N8b)
    | { kind: "new_community" }
    // Create community's gates, rules or permissions, from its Settings step (N8b): its draft's
    | { kind: "new_community_settings"; page: NewGroupSettingsPage };

/**
 * How a builder opens: with the payment it edits (the composer chip's Edit), and who a transfer
 * goes to unless the user picks someone else (the one the draft replies to).
 */
export type BuilderStart = { editing?: AttachmentContent; defaultReceiver?: string };

/** A local screen's identity in its stack (StackStep.key, after "local:"). */
export function localKey(screen: LocalScreen): string {
    switch (screen.kind) {
        case "settings":
        case "group_settings":
        case "new_group_settings":
        case "new_community_settings":
        case "community_settings":
            return `${screen.kind}:${screen.page}`;
        case "gate_entries":
            return `${screen.kind}:${screen.gate}:${screen.step}`;
        case "user_group":
            return `user_group:${screen.userGroupId ?? "new"}`;
        case "bot":
            return `bot:${screen.bot.id}`;
        case "webhook":
            return `webhook:${screen.webhookId ?? "new"}`;
        case "builder":
            return `builder:${screen.builder}`;
        default:
            return screen.kind;
    }
}

/**
 * A screen in a stack, with the URL it shows at, which Back goes to from the screen above it.
 * `key` is the screen's identity: the same key is the same screen, whatever its URL's details (a
 * conversation scrolled to another message). A root showing something else is another root: the
 * Chats list or Favourites, one community or another, or Explore without one.
 */
export type StackStep = {
    key: string;
    screen: NativeScreen;
    url: string;
    /** Pushed without a URL (a LocalScreen): it shows at the URL of the screen under it. */
    local?: true;
};

/** A tab and its stack, from its root (`steps[0]`) to the screen showing. */
export type TabsLocation = { area: "tabs"; tab: NativeTabId; steps: StackStep[] };

export type NativeLocation =
    | TabsLocation
    // no one signed in: the signed-out start (Welcome, sign in, sign up: features/start), whatever
    // the URL, which stays as it is for after sign-in (a link someone opened lands there then)
    | { area: "signed_out" }
    // the marketing pages (Landing, Learn, the terms …), signed in or out: the website's, opened
    // in the browser (shell/onWeb), never shown in the app
    | { area: "marketing"; route: RouteParams }
    | { area: "not_found" };

/** What a URL's place depends on besides the URL. */
export type LocationContext = {
    /**
     * No one is signed in with an account (or a sign-in is still on its way from the start:
     * features/start's startEntry). There's no guest mode in the native design (notes §3.1).
     */
    signedOut: boolean;
    /** In a browser with no one signed in, "/" is the website's home page (#11247). */
    homePage?: boolean;
    /**
     * The community the Communities tab shows (the one it was left on, else the default): Explore
     * is pushed over it. None without a community, when Explore is the tab's root.
     */
    community: CommunityIdentifier | undefined;
    /**
     * Whether a community is only being previewed (not joined, or lapsed): its page is pushed over
     * Explore rather than being the tab's root. None: every community is the user's.
     */
    previewing?: (id: CommunityIdentifier) => boolean;
    /**
     * Explore's search text as it was left (communitySearchState's): Explore under a community's
     * preview shows at it, so Back from the preview comes back to the search. None: no search.
     */
    exploreText?: string;
    /**
     * Whether this build has the wallet. An app store build has none (`disableWalletFeature`):
     * no tab, and a wallet URL (/wallet, a token's page, a flow) opens the Chats tab instead, as an
     * unknown page does (the epic's store build: no way to reach the wallet).
     */
    wallet: boolean;
};

/** The place of `route`, whose URL is `url` (path and query). */
export function locationFor(
    route: RouteParams,
    url: string,
    context: LocationContext,
): NativeLocation {
    if (isLandingPageRoute(route) || (context.homePage && route.kind === "home_route")) {
        return { area: "marketing", route };
    }
    if (context.signedOut) {
        return { area: "signed_out" };
    }
    if (route.kind === "not_found_route") {
        return { area: "not_found" };
    }
    const query = queryOf(url);
    // the web's profile dialog (?profile) is the You tab here, on CHIT's settings for ?profile=chit
    // (the CHIT dialog's settings link); its Diamond dialog (?diamond) is Diamond over it. Both
    // over whatever page, as on the web (dialogs.ts' PARAM_ORDER: the profile first)
    if (query.has("profile")) {
        const chit = query.get("profile") === "chit";
        return tabs("you", url, [youRoot(), ...(chit ? [chitSettingsStep()] : [])]);
    }
    if (query.has("diamond")) {
        return tabs("you", url, [youRoot(), step("diamond", { kind: "diamond" }, DIAMOND_URL)]);
    }
    // a message opened from the activity feed (the web's ?panel=activity, its feed kept beside
    // the message): pushed over the Activity tab, so Back returns to the feed (native plan 16)
    if (fromActivity(query) && isChatRoute(route)) {
        return tabs("activity", url, [activityRoot(), ...chatSteps(route, query).map(onActivity)]);
    }
    switch (route.kind) {
        case "global_chat_selected_route":
            return tabs("chats", url, [chatsRoot(route.scope), ...chatSteps(route, query)]);
        case "selected_channel_route":
            // a favourite channel is in Chats (Favourites), any other in its community: a
            // previewed one's over its preview, pushed over Explore
            return route.scope.kind === "favourite"
                ? tabs("chats", url, [chatsRoot(route.scope), ...chatSteps(route, query)])
                : tabs("communities", url, [
                      ...communitySteps(route.communityId, context),
                      ...chatSteps(route, query),
                  ]);
        case "selected_community_route":
            return tabs("communities", url, [
                ...communitySteps(route.communityId, context),
                ...threadsStep({ kind: "community", id: route.communityId }, query),
                ...(query.has("usergroup") ? [communityMembersStep(route.communityId)] : []),
            ]);
        case "communities_route":
        case "welcome_route":
            return tabs(
                "communities",
                url,
                exploreSteps(context, query.get(EXPLORE_TEXT)?.trim() ?? ""),
            );
        case "wallet_route":
            return context.wallet
                ? tabs("wallet", url, [walletRoot(), ...walletSteps(route)])
                : tabs("chats", url, [chatsRoot({ kind: "chats" })]);
        case "notifications_route":
            return tabs("activity", url, [
                step("activity", { kind: "activity" }, "/notifications"),
            ]);
        case "profile_summary_route":
            return tabs("you", url, [youRoot()]);
        case "admin_route":
            return tabs("you", url, [youRoot(), step("admin", { kind: "admin" }, "/admin")]);
        case "chat_list_route":
            return tabs("chats", url, [chatsRoot(route.scope), ...threadsStep(route.scope, query)]);
        default:
            // "/" (which redirects to a chat list once the chats are in), a share (the router
            // opens the chat picker over the list), and the routes the table doesn't make (favourites, explore groups)
            return tabs("chats", url, [chatsRoot({ kind: "chats" })]);
    }
}

/**
 * Whether the tab bar shows over this stack: only on a tab's root (the five pages the bar names),
 * as the prototype has it. Every pushed screen (a conversation, a thread, Followed threads, a
 * token page …) has the whole window, and Back is the way out of it. A root takes the whole
 * window too while it says so (`hiddenByTop`: the Chats tab's search, TabBarHides).
 */
export function showsTabBar(steps: readonly StackStep[], hiddenByTop = false): boolean {
    return steps.length <= 1 && !hiddenByTop;
}

/**
 * What a toast sits above on this stack (native design notes §1: toasts sit above the tab bar):
 * the tab bar on a tab's root, the composer on a conversation or a thread (its footer), and the
 * safe area on any other pushed screen, or a root that has hidden the tab bar (`hiddenByTop`).
 */
export function toastsAbove(
    steps: readonly StackStep[],
    hiddenByTop = false,
): "tabBar" | "footer" | "none" {
    if (showsTabBar(steps, hiddenByTop)) return "tabBar";
    const top = steps[steps.length - 1]?.screen.kind;
    return top === "conversation" || top === "thread" ? "footer" : "none";
}

/** The chat a stack has open (its conversation, or a thread in it), if any. */
export function openChat(location: TabsLocation): ChatIdentifier | undefined {
    for (const s of location.steps) {
        if (s.screen.kind === "conversation") return s.screen.route.chatId;
    }
    return undefined;
}

/**
 * A tab's root screen, as the tab opens on it (`tabRootUrl`'s step): for drawing a tab not opened
 * yet while a swipe drags it in.
 */
export function tabRootStep(
    tab: NativeTabId,
    community: CommunityIdentifier | undefined,
): StackStep {
    // at the URL the tab opens on, as a location's top step is (`tabs`)
    return { ...rootScreen(tab, community), url: tabRootUrl(tab, community) };
}

function rootScreen(tab: NativeTabId, community: CommunityIdentifier | undefined): StackStep {
    switch (tab) {
        case "chats":
            return chatsRoot({ kind: "chats" });
        case "communities":
            return community !== undefined ? communitiesRoot(community) : exploreStep("");
        case "wallet":
            return walletRoot();
        case "activity":
            return step("activity", { kind: "activity" }, "/notifications");
        case "you":
            return youRoot();
    }
}

/** Where a tab opens when it has no stack yet: its root. */
export function tabRootUrl(tab: NativeTabId, community: CommunityIdentifier | undefined): string {
    switch (tab) {
        case "chats":
            return "/chats";
        case "communities":
            // mobile's page for no communities, which is Explore
            return community !== undefined ? communityUrl(community) : "/welcome";
        case "wallet":
            return "/wallet";
        case "activity":
            return "/notifications";
        case "you":
            return "/profile_summary";
    }
}

// The top step shows at the URL itself (its query and message index kept); the ones under it at
// their own canonical URLs.
function tabs(tab: NativeTabId, url: string, steps: StackStep[]): TabsLocation {
    const top = steps[steps.length - 1];
    return { area: "tabs", tab, steps: [...steps.slice(0, -1), { ...top, url }] };
}

function step(key: string, screen: NativeScreen, url: string): StackStep {
    return { key, screen, url };
}

function chatsRoot(scope: ChatListScope): StackStep {
    // the Chats tab lists DMs and groups, or favourites
    const listed: ChatListScope = scope.kind === "favourite" ? scope : { kind: "chats" };
    return step(`chats:${listed.kind}`, { kind: "chats", scope: listed }, routeForScope(listed));
}

function communitiesRoot(communityId: CommunityIdentifier): StackStep {
    return step(
        `communities:${communityId.communityId}`,
        { kind: "communities", communityId },
        communityUrl(communityId),
    );
}

function communityUrl(communityId: CommunityIdentifier): string {
    return `/community/${communityId.communityId}`;
}

function exploreStep(text: string): StackStep {
    return step(
        "explore",
        { kind: "explore", text },
        exploreTextUrl("/communities", new URLSearchParams(), text),
    );
}

/**
 * Explore's URL at `path` (/communities, or /welcome) showing a search text, as the web's
 * (`?q=`), the URL's other params kept. No text, no `q`.
 */
export function exploreTextUrl(path: string, params: URLSearchParams, text: string): string {
    const next = new URLSearchParams(params);
    if (text === "") next.delete(EXPLORE_TEXT);
    else next.set(EXPLORE_TEXT, text);
    const search = next.toString();
    return search === "" ? path : `${path}?${search}`;
}

const EXPLORE_TEXT = "q";

// The tab's member community, if it has one (not one only being previewed)
function memberCommunity(context: LocationContext): CommunityIdentifier | undefined {
    const shown = context.community;
    return shown === undefined || context.previewing?.(shown) ? undefined : shown;
}

// Explore, over the community the tab shows (none: Explore is the root), showing `text`: the URL's
// own on Explore, else the search it was left on (under a preview, so Back comes back to it)
function exploreSteps(context: LocationContext, text = context.exploreText ?? ""): StackStep[] {
    const member = memberCommunity(context);
    const explore = exploreStep(text);
    return member !== undefined ? [communitiesRoot(member), explore] : [explore];
}

// A community's page: the tab's root for one the user's in; one being previewed is pushed over
// Explore, where it's found (Back goes there, never to another tab)
function communitySteps(id: CommunityIdentifier, context: LocationContext): StackStep[] {
    if (!context.previewing?.(id)) return [communitiesRoot(id)];
    return [
        ...exploreSteps(context),
        step(
            `preview:${id.communityId}`,
            { kind: "communities", communityId: id },
            communityUrl(id),
        ),
    ];
}

function walletRoot(): StackStep {
    return step("wallet", { kind: "wallet" }, "/wallet");
}

function activityRoot(): StackStep {
    return step("activity", { kind: "activity" }, "/notifications");
}

function isChatRoute(route: RouteParams): route is ChatRoute {
    return route.kind === "global_chat_selected_route" || route.kind === "selected_channel_route";
}

// a chat opened from the activity feed, which is pushed over the Activity tab
function fromActivity(query: URLSearchParams): boolean {
    return query.get("panel") === "activity";
}

// a screen under one opened from the feed keeps the feed's mark in its URL: Back to it, or the tab
// opened again where it was left, stays on the Activity tab instead of the chat's own
function onActivity(s: StackStep): StackStep {
    return { ...s, url: `${s.url}${s.url.includes("?") ? "&" : "?"}panel=activity` };
}

/**
 * Where the chat showing (or its details) goes once it's left or deleted: back to the root of the
 * tab it's on. That's its chat list (`scope`), or the activity feed for a chat opened from there,
 * whose stack would otherwise keep the chat while the list's tab took over.
 */
export function afterChatRemoved(scope: ChatListScope, query: URLSearchParams): string {
    return fromActivity(query) ? activityRoot().url : routeForScope(scope);
}

function youRoot(): StackStep {
    return step("you", { kind: "you" }, "/profile_summary");
}

/** Diamond membership, over the You tab's root: the You tab's own way there. */
export const DIAMOND_URL = "/profile_summary?diamond";

/**
 * Diamond membership, pushed over the screen showing, on its tab: how every screen but the You
 * tab's opens it (Access gates' Get Diamond, a join's Diamond requirement, a translation's upsell).
 * It's a step of the flow it was opened from, so Back comes back to where the user was, and the
 * You tab keeps its own stack, as each tab does (native plan 01 "Push stacks"). Its URL
 * (DIAMOND_URL) would switch to the You tab instead, where Back goes to the You tab's root.
 */
export const DIAMOND_SCREEN: LocalScreen = { kind: "diamond" };

/**
 * Receive for `ledger`'s token, pushed over the screen showing, on its tab, as DIAMOND_SCREEN is:
 * Back comes back to what the tokens are for. Its URL would switch to the Wallet tab instead.
 */
export function receiveScreen(ledger: string): LocalScreen {
    return { kind: "wallet_flow", view: "receive", ledger };
}

/** CHIT's settings, over the You tab's root. */
export const CHIT_SETTINGS_URL = "/profile_summary?profile=chit";

// CHIT's settings page, at its URL (the others are pushed without one)
function chitSettingsStep(): StackStep {
    return step("settings:chit", { kind: "settings", page: "chit" }, CHIT_SETTINGS_URL);
}

// The followed threads list (?threads) over a chat list
function threadsStep(scope: ChatListScope, query: URLSearchParams): StackStep[] {
    return query.has("threads")
        ? [step("threads", { kind: "threads", scope }, `${routeForScope(scope)}?threads`)]
        : [];
}

// A chat's screens: the conversation, and the thread open in it (`/:rootIndex?open=true`, or
// `/:rootIndex/:threadIndex`). A thread opened from the list of threads (`?threads`) is pushed
// straight over the list, with no conversation between them: it was never opened on the way, so
// Back from the thread goes back to the list (N8a, from testing).
function chatSteps(route: ChatRoute, query: URLSearchParams): StackStep[] {
    const chat = chatKey(route.chatId);
    const base = routeForChatIdentifier(route.scope.kind, route.chatId);
    const thread =
        route.messageIndex !== undefined && (route.open || route.threadMessageIndex !== undefined)
            ? step(
                  `thread:${chat}:${route.messageIndex}`,
                  { kind: "thread", route },
                  `${base}/${route.messageIndex}?open=true`,
              )
            : undefined;
    const listed = threadsStep(route.scope, query);
    if (listed.length > 0 && thread !== undefined) {
        return [...listed, { ...thread, url: `${thread.url}&threads` }];
    }
    const conversation = step(`conversation:${chat}`, { kind: "conversation", route }, base);
    return [
        ...listed,
        conversation,
        ...(thread === undefined ? [] : [thread]),
        ...mentionMembersSteps(route.chatId, base, query),
    ];
}

// What a mention's link opens over its chat (the web's members in the right column): `?everyone`
// the chat's members, `?usergroup=` its community's (a user group is a community's)
function mentionMembersSteps(
    chatId: ChatIdentifier,
    base: string,
    query: URLSearchParams,
): StackStep[] {
    if (query.has("everyone") && chatId.kind !== "direct_chat") {
        return [
            step(
                `members:${chatKey(chatId)}`,
                { kind: "chat_members", chatId },
                `${base}?everyone`,
            ),
        ];
    }
    if (query.has("usergroup") && chatId.kind === "channel") {
        return [communityMembersStep({ kind: "community", communityId: chatId.communityId })];
    }
    return [];
}

function communityMembersStep(communityId: CommunityIdentifier): StackStep {
    return step(
        `community_members:${communityId.communityId}`,
        { kind: "community_members", communityId },
        `${communityUrl(communityId)}?usergroup`,
    );
}

// The wallet's pages: a token's, and Send / Receive / Swap over the token they started from
// (?token=), else over the wallet
function walletSteps(route: WalletRoute): StackStep[] {
    switch (route.view) {
        case "all":
            return [];
        case "token":
            return [tokenStep(route.ledger)];
        case "recipients":
            return [step("recipients", { kind: "recipients" }, "/wallet/recipients")];
        default: {
            const flow = step(
                `wallet_flow:${route.view}`,
                { kind: "wallet_flow", view: route.view, ledger: route.ledger },
                route.ledger !== undefined
                    ? `/wallet/${route.view}?token=${encodeURIComponent(route.ledger)}`
                    : `/wallet/${route.view}`,
            );
            return route.ledger !== undefined ? [tokenStep(route.ledger), flow] : [flow];
        }
    }
}

function tokenStep(ledger: string): StackStep {
    return step(
        `token:${ledger}`,
        { kind: "token", ledger },
        `/wallet/${encodeURIComponent(ledger)}`,
    );
}

function chatKey(id: ChatIdentifier): string {
    switch (id.kind) {
        case "direct_chat":
            return `user/${id.userId}`;
        case "group_chat":
            return `group/${id.groupId}`;
        case "channel":
            return `channel/${id.communityId}/${id.channelId}`;
    }
}

function queryOf(url: string): URLSearchParams {
    const search = url.split("#")[0].split("?")[1];
    return new URLSearchParams(search ?? "");
}
