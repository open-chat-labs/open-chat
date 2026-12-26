import {
    allUsersStore,
    deletedUser,
    type OpenChat,
    type PublicProfile,
    type UserSummary,
} from "@client";
import { closeIfShowing, ProfileCardData } from "./profileCardData.svelte";

const profile = { username: "alice", bio: "", created: 0n } as PublicProfile;

function client(getUser: () => Promise<UserSummary | undefined>, found: PublicProfile | undefined) {
    return {
        getUser: vi.fn(getUser),
        getPublicProfile: vi.fn(() => ({
            subscribe: ({ onResult }: { onResult: (p: PublicProfile | undefined) => void }) =>
                onResult(found),
        })),
        logError: vi.fn(),
    } as never as OpenChat & { getPublicProfile: ReturnType<typeof vi.fn> };
}

async function settle() {
    await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("a profile card's data", () => {
    // #10112 "Behaviours to keep": the card closes when the user or their public profile can't be loaded
    test("closes the card when the user or their public profile can't be loaded", async () => {
        const failedUser = vi.fn();
        new ProfileCardData(
            client(() => Promise.reject(new Error("offline")), profile),
            "u",
            failedUser,
        );
        const noProfile = vi.fn();
        new ProfileCardData(
            client(async () => ({}) as UserSummary, undefined),
            "u",
            noProfile,
        );
        await settle();
        expect(failedUser).toHaveBeenCalledOnce();
        expect(noProfile).toHaveBeenCalledOnce();
    });

    test("loads the profile it opened for, and stays open", async () => {
        const gone = vi.fn();
        const c = client(async () => ({ userId: "u" }) as UserSummary, profile);
        const card = new ProfileCardData(c, "u", gone);
        await card.loaded;
        expect(card.profile).toEqual(profile);
        expect(c.getPublicProfile).toHaveBeenCalledWith("u");
        expect(gone).not.toHaveBeenCalled();
    });

    test("says what it shows once both have loaded", async () => {
        const user = { userId: "u" } as UserSummary;
        const card = new ProfileCardData(
            client(async () => user, profile),
            "u",
            () => undefined,
        );
        expect(card.shown).toBeUndefined();
        await card.loaded;
        expect(card.shown).toEqual({ user, profile, lastOnline: undefined });
    });

    test("opened again, shows what it showed at once, then loads them again over it", async () => {
        const before = { userId: "u", username: "before" } as UserSummary;
        const after = { userId: "u", username: "after" } as UserSummary;
        const c = client(async () => after, profile);
        const card = new ProfileCardData(c, "u", () => undefined, {
            user: before,
            profile,
            lastOnline: 5,
        });
        expect(card.user).toEqual(before);
        expect(card.profile).toEqual(profile);
        expect(card.lastOnline).toBe(5);
        await settle();
        expect(card.user).toEqual(after);
        expect(c.getUser).toHaveBeenCalledWith("u");
    });
});

describe("a profile card's data, while the user is loaded again", () => {
    const stored = { userId: "u", username: "stored" } as UserSummary;

    // a client whose user comes back when the test says, and whose profile is found unless the
    // test says not (an argument left out and one that's undefined are the same to a default)
    function waitingClient(profileIs: "found" | "not found" = "found") {
        const found = profileIs === "found" ? profile : undefined;
        let answerUser: (user: UserSummary | undefined) => void = () => undefined;
        let failUser: (reason: Error) => void = () => undefined;
        const c = {
            getUser: vi.fn(
                () =>
                    new Promise<UserSummary | undefined>((resolve, reject) => {
                        answerUser = resolve;
                        failUser = reject;
                    }),
            ),
            getPublicProfile: vi.fn(() => ({
                subscribe: ({ onResult }: { onResult: (p: PublicProfile | undefined) => void }) =>
                    onResult(found),
            })),
            getLastOnlineDate: vi.fn(async () => 7),
            logError: vi.fn(),
        } as never as OpenChat & {
            getPublicProfile: ReturnType<typeof vi.fn>;
            getLastOnlineDate: ReturnType<typeof vi.fn>;
        };
        return {
            c,
            answerUser: (user: UserSummary | undefined) => answerUser(user),
            failUser: () => failUser(new Error("offline")),
        };
    }

    function appHas(...users: UserSummary[]) {
        allUsersStore.set(new Map(users.map((u) => [u.userId, u])));
    }

    afterEach(() => {
        appHas();
    });

    test("shows the user the app already has, their profile and when they were last online", async () => {
        appHas(stored);
        const { c } = waitingClient();
        const card = new ProfileCardData(c, "u", () => undefined);

        expect(card.user).toEqual(stored);
        await card.loaded;
        await settle();
        expect(card.shown).toEqual({ user: stored, profile, lastOnline: 7 });
    });

    test("the user loaded again replaces the one it started from", async () => {
        appHas(stored);
        const { c, answerUser } = waitingClient();
        const card = new ProfileCardData(c, "u", () => undefined);

        answerUser({ userId: "u", username: "latest" } as UserSummary);
        await settle();
        expect(card.user?.username).toBe("latest");
    });

    test("a user who can't be loaded again stays as they were", async () => {
        appHas(stored);
        const { c, answerUser } = waitingClient();
        const gone = vi.fn();
        const card = new ProfileCardData(c, "u", gone);

        answerUser(undefined);
        await settle();
        expect(card.user).toEqual(stored);
        expect(gone).not.toHaveBeenCalled();
    });

    // The old modals open on the profile alone, and would open empty, and be placed once, for an
    // empty card. So the profile is asked for at once but shown with the user, as it always was.
    test("asks for the profile of a user the app doesn't have at once, and shows it when they come", async () => {
        const { c, answerUser } = waitingClient();
        const card = new ProfileCardData(c, "u", () => undefined);
        let loaded = false;
        void card.loaded.then(() => (loaded = true));

        await settle();
        expect(c.getPublicProfile).toHaveBeenCalledWith("u");
        expect(card.user).toBeUndefined();
        expect(card.profile).toBeUndefined();
        expect(loaded).toBe(false);
        // when they were last online is only known once the app has them
        expect(c.getLastOnlineDate).not.toHaveBeenCalled();

        appHas(stored);
        answerUser(stored);
        await card.loaded;
        await settle();
        expect(card.shown).toEqual({ user: stored, profile, lastOnline: 7 });
        expect(c.getLastOnlineDate).toHaveBeenCalledOnce();
    });

    // As before the profile was asked for first: the DM details show a profile's bio and
    // background with no user, and the card's close is theirs to ignore
    test("a user the app doesn't have who can't be loaded leaves their profile showing on its own", async () => {
        const { c, answerUser } = waitingClient();
        const gone = vi.fn();
        const card = new ProfileCardData(c, "u", gone);

        answerUser(undefined);
        await card.loaded;

        expect(card.user).toBeUndefined();
        expect(card.profile).toEqual(profile);
        expect(card.shown).toBeUndefined();
        expect(gone).not.toHaveBeenCalled();
    });

    test("a user the app doesn't have whose profile can't be loaded closes the card once they've come", async () => {
        const { c, answerUser } = waitingClient("not found");
        const gone = vi.fn();
        new ProfileCardData(c, "u", gone);

        await settle();
        expect(gone).not.toHaveBeenCalled();

        answerUser(stored);
        await settle();
        expect(gone).toHaveBeenCalledOnce();
    });

    // The profile of a user known to be deleted comes back undefined, which closes the card. A
    // card that asks for the profile before the user is back asks before that's known: it showed
    // the profile the device had, and went on showing a deleted user's card.
    test("a user found to have deleted their account as the card loads closes it", async () => {
        appHas(stored);
        const { c, answerUser } = waitingClient();
        const gone = vi.fn();
        const card = new ProfileCardData(c, "u", gone);
        await card.loaded;
        expect(card.shown).toBeDefined();

        // as the client leaves things for a user the UserIndex says is deleted
        appHas(deletedUser("u"));
        answerUser(undefined);
        await settle();

        expect(gone).toHaveBeenCalledOnce();
        expect(card.user).toBeUndefined();
        expect(card.profile).toBeUndefined();
    });

    test("closes the card once when the profile can't be loaded and the user has gone as well", async () => {
        appHas(stored);
        const { c, answerUser } = waitingClient("not found");
        const gone = vi.fn();
        new ProfileCardData(c, "u", gone);
        expect(gone).toHaveBeenCalledOnce();

        appHas(deletedUser("u"));
        answerUser(undefined);
        await settle();

        expect(gone).toHaveBeenCalledOnce();
    });

    test("closes the card once when neither the user nor their profile can be loaded", async () => {
        const { c, failUser } = waitingClient("not found");
        const gone = vi.fn();
        new ProfileCardData(c, "u", gone);

        failUser();
        await settle();
        expect(gone).toHaveBeenCalledOnce();
    });
});

describe("a profile sheet's card for one person after another", () => {
    // a card whose public profile answers when the test says
    function slowClient() {
        let answer: (p: PublicProfile | undefined) => void = () => undefined;
        const c = {
            getUser: vi.fn(async () => ({ userId: "a" }) as UserSummary),
            getPublicProfile: vi.fn(() => ({
                subscribe: ({ onResult }: { onResult: (p: PublicProfile | undefined) => void }) =>
                    (answer = onResult),
            })),
            getLastOnlineDate: vi.fn(async () => undefined),
            logError: vi.fn(),
        } as never as OpenChat;
        return { c, answer: (p: PublicProfile | undefined) => answer(p) };
    }

    // A's profile was slow and isn't found, after the sheet has moved on to B: B's stays open
    test("an answer about someone shown before doesn't close it on someone else", async () => {
        let showing: string | undefined = "a";
        const close = vi.fn();
        const { c, answer } = slowClient();
        new ProfileCardData(
            c,
            "a",
            closeIfShowing("a", () => showing, close),
        );
        await settle();
        showing = "b";
        answer(undefined);
        expect(close).not.toHaveBeenCalled();
    });

    test("closes it when it's still showing them, and not once it's closed", () => {
        let showing: string | undefined = "a";
        const close = vi.fn();
        const gone = closeIfShowing("a", () => showing, close);
        gone();
        expect(close).toHaveBeenCalledOnce();
        showing = undefined;
        gone();
        expect(close).toHaveBeenCalledOnce();
    });
});
