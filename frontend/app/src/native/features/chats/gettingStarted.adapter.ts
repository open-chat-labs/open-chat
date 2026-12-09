import type { ChatSummary, ChitState, CreatedUser, DataContent, Metrics } from "@client";
import { configKeys } from "@shared";
import type { LocalScreen } from "../../router/locations";

// The Getting started card at the top of the native Chats screen (native design notes §3.1): an
// account's first 14 days, until the user closes it on this device. Four steps (the design's
// recovery phrase step is a recovery email: a second way to sign in), each done by real state, and
// "You're all set" with a close once all four are.

/** An account is new for its first 14 days. */
export const NEW_ACCOUNT_MS = 14 * 24 * 60 * 60 * 1000;

export type GettingStartedStepId = "photo" | "first_chat" | "chit" | "recovery";

export type GettingStartedStep = { id: GettingStartedStepId; done: boolean };

/** Each step's icon, words (resource keys) and the screen its tap opens. */
export const GETTING_STARTED_STEPS: Record<
    GettingStartedStepId,
    { icon: string; label: string; sub: string; screen: LocalScreen }
> = {
    photo: {
        icon: "camera",
        label: "native.chats.gettingStarted.photo",
        sub: "native.chats.gettingStarted.photoSub",
        screen: { kind: "edit_profile" },
    },
    first_chat: {
        icon: "chat",
        label: "native.chats.gettingStarted.firstChat",
        sub: "native.chats.gettingStarted.firstChatSub",
        screen: { kind: "new_chat" },
    },
    chit: {
        icon: "zap",
        label: "native.chats.gettingStarted.chit",
        sub: "native.chats.gettingStarted.chitSub",
        screen: { kind: "chit" },
    },
    recovery: {
        icon: "mail",
        label: "native.chats.gettingStarted.recovery",
        sub: "native.chats.gettingStarted.recoverySub",
        screen: { kind: "settings", page: "account" },
    },
};

export type GettingStarted =
    | { kind: "hidden" }
    | { kind: "shown"; steps: GettingStartedStep[]; done: number; allDone: boolean };

export type GettingStartedInputs = {
    user: Pick<CreatedUser, "userId" | "dateCreated">;
    now: number;
    /** Closed on this device (gettingStartedClosed). */
    closed: boolean;
    // read only for a new account, so an older one's card doesn't follow every user and chat
    /** The user has a profile photo. */
    hasPhoto: () => boolean;
    /** Every chat the user has. */
    chats: () => Iterable<ChatSummary>;
    chit: Pick<ChitState, "maxStreak">;
    /** How many ways to sign in the account has; undefined until that's known (not done). */
    signInMethods: number | undefined;
};

/** The card: shown to an account under 14 days old that hasn't closed it here, with its steps. */
export function gettingStarted(inputs: GettingStartedInputs): GettingStarted {
    const { user, now, closed } = inputs;
    if (closed || !isNewAccount(user.dateCreated, now)) return { kind: "hidden" };
    const steps: GettingStartedStep[] = [
        { id: "photo", done: inputs.hasPhoto() },
        { id: "first_chat", done: sentInAnyChat(inputs.chats(), user.userId) },
        // a streak of at least a day: today's CHIT was claimed at least once
        { id: "chit", done: inputs.chit.maxStreak > 0 },
        // a second way to sign in: the recovery email, or another method linked on the website
        { id: "recovery", done: (inputs.signInMethods ?? 0) > 1 },
    ];
    const done = steps.filter((s) => s.done).length;
    return { kind: "shown", steps, done, allDone: done === steps.length };
}

/** Created less than 14 days ago (an anonymous user's dateCreated is 0: never new). */
export function isNewAccount(dateCreated: bigint, now: number): boolean {
    return dateCreated > 0n && now - Number(dateCreated) < NEW_ACCOUNT_MS;
}

/**
 * The user has a photo of their own: one saved (blobReference) or one just uploaded on this device
 * (blobData). Not blobUrl: without a photo it's the user's identicon.
 */
export function hasOwnPhoto(
    user: Pick<DataContent, "blobReference" | "blobData"> | undefined,
): boolean {
    return user?.blobReference !== undefined || user?.blobData !== undefined;
}

/**
 * The user has sent a message in some chat: its latest message is theirs (one still sending
 * included), or the chat's counts of their messages say so.
 */
export function sentInAnyChat(chats: Iterable<ChatSummary>, me: string): boolean {
    for (const chat of chats) {
        if (chat.latestMessage?.event.sender === me) return true;
        if (messagesSent(chat.membership.myMetrics) > 0) return true;
    }
    return false;
}

function messagesSent(m: Metrics): number {
    return (
        m.textMessages +
        m.imageMessages +
        m.videoMessages +
        m.audioMessages +
        m.fileMessages +
        m.polls +
        m.cryptoMessages +
        m.giphyMessages
    );
}

/** What the card's dismissal is kept in: localStorage, which may be missing or throw. */
export type ClosedStorage = () => Pick<Storage, "getItem" | "setItem">;

function closedKey(userId: string): string {
    return `${configKeys.gettingStartedClosed}_${userId}`;
}

/** The user closed the card on this device. Storage that throws counts as not closed. */
export function gettingStartedClosed(storage: ClosedStorage, userId: string): boolean {
    try {
        return storage().getItem(closedKey(userId)) === "true";
    } catch {
        return false;
    }
}

/** Remembers on this device that the user closed the card; storage that throws is ignored. */
export function closeGettingStarted(storage: ClosedStorage, userId: string): void {
    try {
        storage().setItem(closedKey(userId), "true");
    } catch (err) {
        console.warn("Unable to remember the Getting started card was closed", err);
    }
}
