import { emptyChatMetrics, type ChatSummary, type Metrics } from "@client";
import { describe, expect, test } from "vitest";
import {
    closeGettingStarted,
    gettingStarted,
    gettingStartedClosed,
    hasOwnPhoto,
    NEW_ACCOUNT_MS,
    type ClosedStorage,
    type GettingStartedInputs,
} from "./gettingStarted.adapter";

const NOW = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;

function chat(sender: string | undefined, metrics: Partial<Metrics> = {}): ChatSummary {
    return {
        kind: "direct_chat",
        latestMessage: sender === undefined ? undefined : { event: { sender } },
        membership: { myMetrics: { ...emptyChatMetrics(), ...metrics } },
    } as ChatSummary;
}

function inputs(over: Partial<GettingStartedInputs> = {}): GettingStartedInputs {
    return {
        user: { userId: "me", dateCreated: BigInt(NOW - DAY) },
        now: NOW,
        closed: false,
        hasPhoto: () => false,
        // OpenChatBot's welcome: a chat, but not one the user sent anything in
        chats: () => [chat("openchat_bot")],
        chit: { maxStreak: 0 },
        signInMethods: 1,
        ...over,
    };
}

function memoryStorage(): ClosedStorage {
    const map = new Map<string, string>();
    const storage = {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => void map.set(key, value),
    };
    return () => storage;
}

describe("getting started card", () => {
    test("invariant 1: shows only to an account under 14 days old that hasn't closed it; never to an older one", () => {
        expect(gettingStarted(inputs()).kind).toBe("shown");
        const old = { userId: "me", dateCreated: BigInt(NOW - NEW_ACCOUNT_MS) };
        expect(gettingStarted(inputs({ user: old })).kind).toBe("hidden");
        expect(gettingStarted(inputs({ closed: true })).kind).toBe("hidden");
    });

    test("invariant 2: once closed it stays closed for that user on this device, and another user is unaffected", () => {
        const storage = memoryStorage();
        expect(gettingStartedClosed(storage, "me")).toBe(false);
        closeGettingStarted(storage, "me");
        expect(gettingStartedClosed(storage, "me")).toBe(true);
        expect(gettingStartedClosed(storage, "someone_else")).toBe(false);

        // storage that throws never breaks the screen: the card just isn't remembered
        const broken: ClosedStorage = () => {
            throw new Error("SecurityError");
        };
        expect(() => closeGettingStarted(broken, "me")).not.toThrow();
        expect(gettingStartedClosed(broken, "me")).toBe(false);
    });

    test("invariant 3: a step is done only when its real condition holds, and the count follows", () => {
        expect(gettingStarted(inputs())).toEqual({
            kind: "shown",
            steps: [
                { id: "photo", done: false },
                { id: "first_chat", done: false },
                { id: "chit", done: false },
                { id: "recovery", done: false },
            ],
            done: 0,
            allDone: false,
        });

        // a message the user sent counts, from its counts once it's no longer the latest
        const sentEarlier = gettingStarted(
            inputs({ chats: () => [chat("them", { textMessages: 1 })] }),
        );
        expect(sentEarlier).toMatchObject({ done: 1, allDone: false });

        expect(
            gettingStarted(
                inputs({ hasPhoto: () => true, chats: () => [chat("me")], chit: { maxStreak: 1 } }),
            ),
        ).toMatchObject({ done: 3, allDone: false });

        // a second way to sign in is the recovery step; not known yet counts as not done
        expect(gettingStarted(inputs({ signInMethods: undefined }))).toMatchObject({ done: 0 });
        expect(
            gettingStarted(
                inputs({
                    hasPhoto: () => true,
                    chats: () => [chat("me")],
                    chit: { maxStreak: 1 },
                    signInMethods: 2,
                }),
            ),
        ).toMatchObject({ done: 4, allDone: true });

        // a new account's blobUrl is its identicon: only a saved or just-uploaded photo counts
        expect(hasOwnPhoto({ blobUrl: "/identicon/me" } as Parameters<typeof hasOwnPhoto>[0])).toBe(
            false,
        );
        expect(hasOwnPhoto({ blobReference: { blobId: 1n, canisterId: "c" } })).toBe(true);
        expect(hasOwnPhoto({ blobData: new Uint8Array([1]) })).toBe(true);
    });
});
