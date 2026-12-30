import type {
    BotInstallationLocation,
    ChatIdentifier,
    CommunityIdentifier,
    CryptocurrencyContent,
    EnhancedAccessGate,
    GateCheckFailedReason,
    ExternalBotLike,
    GroupChatIdentifier,
    LeaveOrDelete,
    Message,
    MessageContext,
    MultiUserChat,
    MultiUserChatIdentifier,
    NervousSystemDetails,
    P2PSwapContentInitial,
    PriceSubject,
    PrizeContentInitial,
    ResourceKey,
    RulesToAccept,
} from "@client";
import type { DialogStack } from "../../shell/dialogStack.svelte";
import type { AppEventDialog } from "@src/logic/appEvents/appEvents";
import type { WaitingPrompt } from "@src/logic/composer/sendPrompts";
import type { FreezeTarget } from "@src/logic/moderation/freeze";
import type { ReportCardDialog } from "@src/logic/moderation/moderationReportCard.svelte";
import type { ManageSection } from "@src/logic/groupOrCommunity/manage.svelte";
import type { DiamondOffer, GateEvaluation } from "@src/logic/access/gateEvaluation.svelte";
import type { JoinTarget } from "@src/logic/join/joinFlow.svelte";
import type { ProfileCard } from "@src/logic/profile/profileCard";
import type { ProfileCardShown } from "@src/logic/profile/profileCardData.svelte";
import type { ReplaceQuestion } from "@src/logic/composer/replaceStaged";
import type { Component } from "svelte";

// The app's dialogs, and the screen each one shows: plugged in here as screens are in screens.ts,
// one line each, `undefined` (a placeholder) until it's built. DialogHost shows them.
//
// Two kinds:
// - linked: a query param over whatever page is open, which people link to and Back closes
//   (ROUTES.md, decision 6): ?profile, ?chit, ?hof, ?diamond. The CHIT dialog's own views, the
//   ways to earn (?chit=earn), buying streak insurance (?chit=insurance), today's puzzle
//   (?chit=puzzle), sharing its result (?chit=share:<gameId>), the claim calendar (?chit=calendar)
//   and Streak years (?chit=years), are linked dialogs too, so one takes the CHIT dialog's place over the same
//   backdrop. A dialog opened from another (linkedDialogs.svelte.ts) has a back arrow to it, the
//   only way back; ×, the backdrop and Back close them all;
// - local: opened by the app itself (a name clicked in a message …), kept in a DialogStack, and
//   closed before any navigation (closeModalStack) and on Back.
//
// The app event dialogs (not found, no access …) aren't in the table: DialogHost shows them on
// their own, and only closing one leaves the page.

export type LinkedDialog =
    // `section`: the one it opens on (?profile=chit), from another dialog's link to it
    | { kind: "profile"; section?: ProfileLinkSection }
    | { kind: "diamond" }
    | { kind: "chit" }
    // the ways to earn, with the one just earned picked out (`highlight`, an achievement's id or a
    // partner's achievement's name: ?chit=earn:<highlight>)
    | { kind: "achievements"; highlight?: string }
    | { kind: "streak_insurance" }
    // the streak year by year (?chit=years), from the CHIT dialog's streak hero; an earned year's
    // Replay plays its celebration over the app
    | { kind: "streak_years" }
    // today's puzzle (with no `gameId`, the first on the rota: ?chit=puzzle), or that game's
    // (?chit=puzzle:<gameId>); `how`: opened on how to play (?chit=howto, ?chit=howto:<gameId>)
    | { kind: "puzzle"; gameId?: string; how?: boolean }
    // sharing today's result of a game into a chat (?chit=share:<gameId>, #10236), from the
    // puzzle's Share: the chat picker, its back arrow to the puzzle
    | { kind: "puzzle_share"; gameId: string }
    // the claim calendar (?chit=calendar), from the CHIT dialog or the profile's CHIT section
    | { kind: "claim_history" }
    // picking a chat to share into what another app shared (/share?title&text&url, which redirects
    // to ?share=<the fields, as JSON>): its text goes into the chosen chat's draft
    | { kind: "share"; title?: string; text?: string; url?: string }
    | { kind: "leaderboard" };

// someone's profile card, for a name clicked in a message; a token's or coin's price card, for a
// cashtag clicked in one; confirming leaving or deleting a chat or community, called `name`; Manage
// for a group, channel or community (its settings, or its About page for someone who can't edit it,
// and inviting people or sharing its link); a new channel; or creating, editing or deleting one of a
// community's user groups
export type UserCardDialog = {
    kind: "user";
    /** Your DM with them: the Profile / This chat tabs, opened on this one. */
    dmTab?: "profile" | "chat";
    /** What it showed before it handed off (Suspend user), shown at once when it's back. */
    shown?: ProfileCardShown;
} & ProfileCard;

export type LocalDialog =
    | UserCardDialog
    // a platform moderator suspending a user from their card, in the card's place over the same
    // backdrop (DialogStack.handOff), its back arrow to `card`. From a DM's menu it's the
    // `suspendUser` app event's dialog instead (DialogHost)
    | { kind: "suspend_user"; userId: string; card: UserCardDialog }
    | { kind: "cashtag"; subject: PriceSubject }
    | { kind: "leave_or_delete"; action: LeaveOrDelete; name: string }
    // a platform moderator confirming freezing a group or a community (`name`: the community's)
    | { kind: "confirm_freeze"; target: FreezeTarget; name: string }
    | {
          kind: "manage";
          target: MultiUserChatIdentifier | CommunityIdentifier;
          section: ManageSection;
          /** Invite & share's tab, when it opens there. */
          inviteTab?: "people" | "share";
          /** The user group it opens on, on the User groups page (?usergroup=). */
          userGroupId?: number;
      }
    | { kind: "create_group"; level: "group" | "community" }
    | { kind: "convert_group"; chatId: GroupChatIdentifier }
    | {
          kind: "bot";
          /** Where it is, or would be, installed: a group, a community (a channel's bots are its community's), or the user's direct chats. */
          location: BotInstallationLocation;
          bot: ExternalBotLike;
          /** The step it opens on, when not the bot's details. */
          step?: "configure" | "remove";
      }
    // registering a bot, or updating or removing one the user owns (#10984)
    | { kind: "bot_builder"; mode: "register" | "update" | "remove" }
    | {
          kind: "webhook";
          chatId: MultiUserChatIdentifier;
          /** The webhook to edit; none registers one. */
          webhookId?: string;
      }
    | { kind: "import_group"; chatId: GroupChatIdentifier }
    | {
          kind: "new_channel";
          communityId: CommunityIdentifier;
          /** A channel that shows a web app in place of messages. */
          embedded: boolean;
      }
    | {
          kind: "user_group";
          communityId: CommunityIdentifier;
          mode: "create" | "edit" | "delete";
          userGroupId?: number;
      }
    // the wallet's settings: its token list, the transfer PIN and the display currency (6d)
    | { kind: "wallet_settings" }
    // a suspended user's suspension notice: why, until when, and asking for a human review
    | { kind: "suspended" }
    // the requirements joining a group, channel or community has (`gates`, a level at a time),
    // paid for and met before the join is carried on (8b); `name` is what "You joined …" names;
    // `refusal`, why the backend refused the join, when it did (the requirement it names not met);
    // `evaluation`, the one under way, when the Diamond dialog hands back to it; `notice`, what
    // it says of a join that got the user into only the channel's community, kept likewise
    | {
          kind: "join_gate";
          target: JoinTarget;
          gates: EnhancedAccessGate[];
          name: string;
          refusal?: GateCheckFailedReason;
          evaluation?: GateEvaluation;
          notice?: ResourceKey;
      }
    // Diamond, from the join gate dialog's "Get Diamond", in its place over the same backdrop
    // (DialogStack.handOff), its back arrow handing back to `back`; `offer`, the plans that suit
    // the join (#11226, #11264)
    | { kind: "join_diamond"; back: JoinGateDialog; offer: DiamondOffer }
    // the rules of what's being joined, agreed to before the join (and its gates, which take
    // this dialog's place); `name` as the join gate's
    | { kind: "join_rules"; target: JoinTarget; rules: RulesToAccept; name: string }
    // picking a chat to forward a message to (5b)
    | { kind: "forward"; message: Message }
    // reporting a message to the platform's moderators, and deleting it too where the reader can
    // delete others' messages (5b)
    | {
          kind: "report_message";
          chatId: ChatIdentifier;
          messageId: bigint;
          threadRootMessageIndex?: number;
          canDelete: boolean;
      }
    // setting a reminder about a message (5b)
    | {
          kind: "remind_message";
          chatId: ChatIdentifier;
          eventIndex: number;
          threadRootMessageIndex?: number;
      }
    // tipping a message (5b), in the chat or thread it's in (`context`): `recipient` is who's paid
    // (`tipRecipient`), `ledger` the token it starts on (the one last sent, or a tip chip's)
    | {
          kind: "tip_message";
          context: MessageContext;
          message: Message;
          recipient: string;
          ledger: string;
      }
    // the composer's "+" builders (5d), each for the chat or thread (4c) its composer is in
    // (`context`): a poll, published from the dialog
    | { kind: "poll_builder"; context: MessageContext }
    // a transfer, attached to the draft: `defaultReceiver` is who it goes to unless the user picks
    // someone else (the one being replied to), `editing` the staged one to change
    | {
          kind: "send_crypto";
          context: MessageContext;
          defaultReceiver?: string;
          editing?: CryptocurrencyContent;
      }
    // a prize, attached to the draft; `editing` the staged one to change
    | { kind: "prize_builder"; context: MessageContext; editing?: PrizeContentInitial }
    // a swap offer, confirmed and attached to the draft; `editing` the staged one
    | { kind: "swap_offer"; context: MessageContext; editing?: P2PSwapContentInitial }
    // a Meme Fighter meme, made in the maker's frame and sent from the dialog
    | { kind: "meme_fighter"; context: MessageContext }
    // asking before something takes a staged prize, transfer or swap offer's place in the draft
    // (`replaceNeedsConfirm`): Replace goes on with `next`; Cancel, × and the backdrop keep what's
    // staged and close it, with nothing to go back to
    | { kind: "replace_staged"; question: ReplaceQuestion; next: ReplaceNext }
    // making a proposal to the nervous system a proposals chat is for (#11199)
    | { kind: "make_proposal"; chat: MultiUserChat; nervousSystem: NervousSystemDetails }
    // a moderation report card's (L6c, platform moderators): its media review, the vault access
    // log and the NCA filing
    | ReportCardDialog;

/**
 * What a replace confirmed goes on to: another builder, opened in the confirm's place over the
 * same backdrop (DialogStack.handOff), or a file or GIF attached as the confirm closes.
 */
export type ReplaceNext =
    | { kind: "open"; dialog: LocalDialog }
    | { kind: "attach"; attach: () => void };

/** The page GroupSettingsDialog opens on. */
export type GroupSettingsTab = "group" | "gates" | "rules" | "permissions";

/** The profile's sections a link can open it on. */
export type ProfileLinkSection = "chit";
const PROFILE_LINK_SECTIONS: string[] = ["chit"] satisfies ProfileLinkSection[];

export type AppDialog = LinkedDialog | LocalDialog;

export type JoinGateDialog = Extract<LocalDialog, { kind: "join_gate" }>;

/**
 * A dialog's screen gets the dialog it shows, closes it with onClose, and can open the app's own
 * dialogs over itself (`dialogs`).
 */
export type DialogProps<D extends AppDialog> = {
    dialog: D;
    onClose: () => void;
    dialogs: DialogStack<LocalDialog>;
};

type Loader<D extends AppDialog> = () => Promise<{ default: Component<DialogProps<D>> }>;

export type Dialogs = {
    [K in AppDialog["kind"]]: Loader<Extract<AppDialog, { kind: K }>> | undefined;
};

export const dialogs: Dialogs = {
    // the user's own profile and settings (8c)
    profile: () => import("../profile/ProfileDialogScreen.svelte"),

    // Diamond membership (8e)
    diamond: () => import("../diamond/DiamondDialogScreen.svelte"),

    // the daily CHIT: the streak, today's claim, streak insurance (8d)
    chit: () => import("../chit/ChitDialogScreen.svelte"),

    // the CHIT leaderboard (8d)
    leaderboard: () => import("../chit/LeaderboardDialogScreen.svelte"),

    // someone's profile card. A dialog, not anchored to the name clicked as the old desktop card was
    user: () => import("../user/UserDialogScreen.svelte"),

    // a platform moderator suspending a user, from their card (L6)
    suspend_user: () => import("../user/SuspendUserDialogScreen.svelte"),

    // a token's or coin's price card, with its last 7 days' prices
    cashtag: () => import("../cashtag/TokenDialogScreen.svelte"),

    // confirming leaving or deleting a group, channel, DM or community (4b)
    leave_or_delete: () => import("../chats/LeaveOrDeleteDialogScreen.svelte"),

    // a platform moderator confirming freezing a group or a community (L6)
    confirm_freeze: () => import("../chats/FreezeDialogScreen.svelte"),

    // Manage for a group, channel or community: its settings (or About page) and Invite & share (4b)
    manage: () => import("../group/ManageDialogScreen.svelte"),

    // converting a group to a community, or importing it into one you own (4b)
    convert_group: () => import("../group/ConvertGroupDialogScreen.svelte"),
    import_group: () => import("../group/ImportGroupDialogScreen.svelte"),

    // a bot's details, installing it, changing its permissions or removing it (4b)
    bot: () => import("../group/BotDialogScreen.svelte"),

    // registering a bot, or updating or removing one the user owns (#10984)
    bot_builder: () => import("../bots/BotBuilderDialogScreen.svelte"),

    // registering or editing a group's or channel's webhook (4b)
    webhook: () => import("../group/WebhookDialogScreen.svelte"),

    // a new group or community (4b)
    create_group: () => import("../group/CreateGroupDialogScreen.svelte"),

    // a new channel in a community, or an embedded one (4b)
    new_channel: () => import("../group/CreateChannelDialogScreen.svelte"),

    // creating, editing or deleting a community's user group (4b)
    user_group: () => import("../group/UserGroupDialogScreen.svelte"),

    // the ways to earn CHIT: every achievement and what it pays (8d)
    achievements: () => import("../chit/AchievementsDialogScreen.svelte"),

    // buying streak insurance (8d)
    streak_insurance: () => import("../chit/StreakInsuranceDialogScreen.svelte"),

    // the streak year by year, from the CHIT dialog's streak hero
    streak_years: () => import("../chit/StreakYearsDialogScreen.svelte"),

    // today's daily puzzle (8d)
    puzzle: () => import("../chit/PuzzleDialogScreen.svelte"),

    // sharing a daily puzzle result into a chat (#10236)
    puzzle_share: () => import("../chit/PuzzleShareDialogScreen.svelte"),

    // the CHIT claim calendar (8e)
    claim_history: () => import("../chit/ClaimHistoryDialogScreen.svelte"),

    // picking a chat to share into (4d)
    share: () => import("../share/ShareDialogScreen.svelte"),

    // the wallet's settings (6d)
    wallet_settings: () => import("../wallet/WalletSettingsDialogScreen.svelte"),

    // a suspended user's suspension notice, from the composer's "Account suspended" (#10716)
    suspended: () => import("../profile/SuspendedDialogScreen.svelte"),

    // the requirements to join a group, channel or community, paid for and met (8b)
    join_gate: () => import("../join/JoinGateDialogScreen.svelte"),
    join_diamond: () => import("../diamond/DiamondDialogScreen.svelte"),

    // the rules to agree to before joining (8b)
    join_rules: () => import("../join/JoinRulesDialogScreen.svelte"),

    // picking a chat to forward a message to (5b)
    forward: () => import("../conversation/ForwardDialogScreen.svelte"),

    // reporting a message, and setting a reminder about one (5b)
    report_message: () => import("../conversation/ReportMessageDialogScreen.svelte"),
    remind_message: () => import("../conversation/ReminderDialogScreen.svelte"),

    // tipping a message, from its menu or a tip chip (5b)
    tip_message: () => import("../conversation/TipDialogScreen.svelte"),

    // the composer's "+" builders (5d)
    poll_builder: () => import("../builders/PollBuilderDialogScreen.svelte"),
    send_crypto: () => import("../builders/SendCryptoDialogScreen.svelte"),
    prize_builder: () => import("../builders/PrizeBuilderDialogScreen.svelte"),
    swap_offer: () => import("../builders/SwapOfferDialogScreen.svelte"),
    meme_fighter: () => import("../builders/MemeFighterDialogScreen.svelte"),

    // asking before a staged prize, transfer or swap offer is replaced (5c)
    replace_staged: () => import("../conversation/ReplaceStagedDialogScreen.svelte"),

    // making a proposal, from a proposals chat's menu (#11199)
    make_proposal: () => import("../builders/MakeProposalDialogScreen.svelte"),

    // a moderation report card's media review, access log and NCA filing (L6c)
    vault_media: () => import("../moderation/VaultMediaDialogScreen.svelte"),
    vault_access_log: () => import("../moderation/VaultAccessLogDialogScreen.svelte"),
    nca_filing: () => import("../moderation/NcaFilingDialogScreen.svelte"),
};

// each linked dialog's query param; the CHIT dialog's views share its param, told apart by its value
const PARAMS: Record<LinkedDialog["kind"], string> = {
    profile: "profile",
    diamond: "diamond",
    chit: "chit",
    achievements: "chit",
    streak_insurance: "chit",
    streak_years: "chit",
    puzzle: "chit",
    puzzle_share: "chit",
    claim_history: "chit",
    leaderboard: "hof",
    share: "share",
};

// the params, in the order they win when more than one is in the URL
const PARAM_ORDER = ["profile", "diamond", "chit", "hof", "share"];

// the CHIT dialog's views' values
const EARN = "earn";
const INSURANCE = "insurance";
const YEARS = "years";
const PUZZLE = "puzzle";
const HOW_TO = "howto";
const CALENDAR = "calendar";
const SHARE = "share";

/** The linked dialog the URL's query opens, if any: one at a time. */
export function linkedDialog(query: URLSearchParams): LinkedDialog | undefined {
    const param = PARAM_ORDER.find((p) => query.has(p));
    const value = (param && query.get(param)) ?? "";
    switch (param) {
        case undefined:
            return undefined;
        case "profile":
            return isProfileLinkSection(value)
                ? { kind: "profile", section: value }
                : { kind: "profile" };
        case "diamond":
            return { kind: "diamond" };
        case "hof":
            return { kind: "leaderboard" };
        case "share":
            return { kind: "share", ...sharedFields(value) };
        default:
            if (value === INSURANCE) return { kind: "streak_insurance" };
            if (value === YEARS) return { kind: "streak_years" };
            if (value === CALENDAR) return { kind: "claim_history" };
            if (value === PUZZLE) return { kind: "puzzle" };
            if (value.startsWith(`${PUZZLE}:`)) {
                return { kind: "puzzle", gameId: value.slice(PUZZLE.length + 1) };
            }
            if (value.startsWith(`${SHARE}:`) && value.length > SHARE.length + 1) {
                return { kind: "puzzle_share", gameId: value.slice(SHARE.length + 1) };
            }
            if (value === HOW_TO) return { kind: "puzzle", how: true };
            if (value.startsWith(`${HOW_TO}:`)) {
                return { kind: "puzzle", gameId: value.slice(HOW_TO.length + 1), how: true };
            }
            if (value === EARN) return { kind: "achievements" };
            if (value.startsWith(`${EARN}:`)) {
                return { kind: "achievements", highlight: value.slice(EARN.length + 1) };
            }
            return { kind: "chit" };
    }
}

// what was shared, from ?share's value (JSON): only its string fields, and nothing from a value that
// isn't JSON
function sharedFields(value: string): { title?: string; text?: string; url?: string } {
    try {
        const parsed: unknown = JSON.parse(value);
        if (typeof parsed !== "object" || parsed === null) return {};
        const field = (key: string) => {
            const v: unknown = Reflect.get(parsed, key);
            return typeof v === "string" && v !== "" ? v : undefined;
        };
        return { title: field("title"), text: field("text"), url: field("url") };
    } catch {
        return {};
    }
}

/** The query that opens the share picker for what another app shared (/share?title&text&url). */
export function shareQuery(shared: { title: string; text: string; url: string }): string {
    // the fields alone: a route also carries its own kind
    const { title, text, url } = shared;
    return openLinkedDialog(new URLSearchParams(), { kind: "share", title, text, url }) ?? "";
}

function isProfileLinkSection(value: string): value is ProfileLinkSection {
    return PROFILE_LINK_SECTIONS.includes(value);
}

// a linked dialog's param's value: none for a flag
function valueOf(dialog: LinkedDialog): string | undefined {
    switch (dialog.kind) {
        case "profile":
            return dialog.section;
        case "achievements":
            return dialog.highlight === undefined ? EARN : `${EARN}:${dialog.highlight}`;
        case "streak_insurance":
            return INSURANCE;
        case "streak_years":
            return YEARS;
        case "claim_history":
            return CALENDAR;
        case "share":
            return JSON.stringify({ title: dialog.title, text: dialog.text, url: dialog.url });
        case "puzzle": {
            const view = dialog.how ? HOW_TO : PUZZLE;
            return dialog.gameId === undefined ? view : `${view}:${dialog.gameId}`;
        }
        case "puzzle_share":
            return `${SHARE}:${dialog.gameId}`;
        default:
            return undefined;
    }
}

/**
 * The linked dialog to show for the one the URL opens: none for the CHIT dialog (or its views) while CHIT is off
 * (a link to ?chit, the old UI's prize-message link …), however it was opened.
 */
export function shownLinkedDialog(
    dialog: LinkedDialog | undefined,
    chitOff: boolean,
): LinkedDialog | undefined {
    const chit =
        dialog?.kind === "chit" ||
        dialog?.kind === "achievements" ||
        dialog?.kind === "streak_insurance" ||
        dialog?.kind === "streak_years" ||
        dialog?.kind === "puzzle" ||
        dialog?.kind === "puzzle_share" ||
        dialog?.kind === "claim_history";
    return chit && chitOff ? undefined : dialog;
}

/**
 * Everything DialogHost has open: the dialog the URL opens, the ones the app opened itself, what
 * the client is waiting on to send, a recovery email to confirm, and what an app event asks to show.
 */
export type OpenDialogs = {
    linked: LinkedDialog | undefined;
    stack: readonly LocalDialog[];
    prompt: WaitingPrompt;
    recoveryEmail: string | undefined;
    appDialog: AppEventDialog | undefined;
};

const NO_DIALOGS: OpenDialogs = {
    linked: undefined,
    stack: [],
    prompt: { kind: "none" },
    recoveryEmail: undefined,
    appDialog: undefined,
};

/**
 * The dialogs DialogHost shows of those open: none while the user has the changed terms to accept
 * (`termsPending`, #11196). The last dialog to open owns Esc and Tab (DialogShell), and takes
 * focus, so one that opened after the terms prompt (a link to ?diamond or ?profile as the page
 * loads, browser Forward to one, a dialog an event opens) could be used from the keyboard without
 * accepting. They stay open (the URL's param, the stack) and show once the terms are accepted.
 */
export function dialogsToShow(open: OpenDialogs, termsPending: boolean): OpenDialogs {
    return termsPending ? NO_DIALOGS : open;
}

/**
 * Whether a linked dialog is for someone with an account: all but the leaderboard, which anyone
 * can read. A guest who opens one (a link to ?profile, ?diamond, ?chit …) is asked to sign in
 * instead, and it opens once they have (ROUTES.md, the Guest column).
 */
export function linkedDialogNeedsAccount(dialog: LinkedDialog): boolean {
    return dialog.kind !== "leaderboard";
}

/** The query param that opens a linked dialog, which closing it drops. */
export function linkedDialogParam(dialog: LinkedDialog): string {
    return PARAMS[dialog.kind];
}

/**
 * The query that opens a linked dialog in place of the one showing (from the profile, Diamond:
 * Back returns to the profile), or undefined when it's already the one showing.
 */
export function openLinkedDialog(query: URLSearchParams, dialog: LinkedDialog): string | undefined {
    const showing = linkedDialog(query);
    if (showing?.kind === dialog.kind && valueOf(showing) === valueOf(dialog)) return undefined;
    const rest = new URLSearchParams(query);
    PARAM_ORDER.forEach((p) => rest.delete(p));
    // a flag, as withQueryStringFlag writes it, has no "=" (a section or a view is the value)
    const others = rest.toString();
    const value = valueOf(dialog);
    const param = `${encodeURIComponent(PARAMS[dialog.kind])}${value === undefined ? "" : `=${encodeURIComponent(value)}`}`;
    return `?${others === "" ? "" : `${others}&`}${param}`;
}

// only a platform moderator can open these
const MODERATOR_DIALOGS = new Set<string>([
    "suspend_user",
    "confirm_freeze",
    "vault_media",
    "vault_access_log",
    "nca_filing",
] satisfies (keyof Dialogs)[]);

/** The screens of the dialogs someone can open, to load ahead of their first opening. */
export function dialogScreensAhead(
    platformModerator: boolean,
): (() => Promise<{ default: Component<never> }>)[] {
    return Object.entries(dialogs).flatMap(([kind, load]) =>
        load === undefined || (MODERATOR_DIALOGS.has(kind) && !platformModerator) ? [] : [load],
    );
}
