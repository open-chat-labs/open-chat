import type { ChatSummary, ExternalBot, GrantedBotPermissions } from "@client";
import {
    DirectBotInstallPrompt,
    installedDirectBot,
    uninstalledDirectBot,
} from "./directBotInstall";

const echo = { id: "echo", name: "EchoBot" } as ExternalBot;
const bots = new Map([[echo.id, echo]]);
const dm = (userId: string) => ({ kind: "direct_chat", them: { userId } }) as ChatSummary;
const installed = new Map<string, GrantedBotPermissions>([[echo.id, {} as GrantedBotPermissions]]);

// #10721 invariant 1: what both trees ask to install before the first message to a bot
describe("a direct chat's bot to install", () => {
    test("is the bot a direct chat is with until it's installed for the user", () => {
        expect(uninstalledDirectBot(dm("echo"), bots, new Map())).toBe(echo);
    });

    // #10721 invariant 2: once installed nothing stands between the user and the bot
    test("is none once it's installed", () => {
        expect(uninstalledDirectBot(dm("echo"), bots, installed)).toBeUndefined();
        expect(installedDirectBot(dm("echo"), bots, installed)).toBe(echo);
        expect(installedDirectBot(dm("echo"), bots, new Map())).toBeUndefined();
    });

    test("is none in a direct chat with a person, or a group", () => {
        expect(uninstalledDirectBot(dm("alice"), bots, new Map())).toBeUndefined();
        expect(
            uninstalledDirectBot({ kind: "group_chat" } as ChatSummary, bots, new Map()),
        ).toBeUndefined();
        expect(uninstalledDirectBot(undefined, bots, new Map())).toBeUndefined();
    });
});

// #10721 invariant 1: the install is asked for each time the DM is opened, and only once while it
// shows, so a failed install doesn't stack a second dialog over the first
describe("the install prompt", () => {
    type Showing = { chat: string | undefined; bot: ExternalBot | undefined };
    const echoDm: Showing = { chat: "dm-echo", bot: echo };

    // a conversation with the prompt: `show` is what it shows, `catchUp` the chats catching up
    function setup(open = vi.fn((_: ExternalBot): boolean => true)) {
        const prompt = new DirectBotInstallPrompt();
        const waiting: (() => void)[] = [];
        const client = {
            whenChatsCaughtUp: () => new Promise<void>((resolve) => waiting.push(resolve)),
        };
        let showing: Showing = echoDm;
        const settle = () => new Promise((resolve) => setTimeout(resolve));
        return {
            prompt,
            open,
            show: (next: Showing) => {
                showing = next;
                prompt.update(client, () => showing, open);
            },
            // moves on without the prompt hearing of it yet
            set: (next: Showing) => (showing = next),
            catchUp: async () => {
                waiting.splice(0).forEach((resolve) => resolve());
                await settle();
            },
        };
    }

    test("asks once while the chat shows, and again when it's opened again", async () => {
        const { open, show, catchUp } = setup();
        show(echoDm);
        await catchUp();
        expect(open.mock.calls).toEqual([[echo]]);
        // installed for the moment, then the install failed
        show({ chat: "dm-echo", bot: undefined });
        show(echoDm);
        await catchUp();
        expect(open).toHaveBeenCalledTimes(1);

        show({ chat: undefined, bot: undefined });
        show(echoDm);
        await catchUp();
        expect(open).toHaveBeenCalledTimes(2);
    });

    // #11029 invariant 3: a bot the user has isn't asked about again because the cached chats don't
    // have it yet
    test("waits for what the server has, and doesn't ask about a bot installed there", async () => {
        const { open, show, set, catchUp } = setup();
        show(echoDm);
        expect(open).not.toHaveBeenCalled();
        set({ chat: "dm-echo", bot: undefined });
        await catchUp();
        expect(open).not.toHaveBeenCalled();
    });

    // #11029 invariant 5: going elsewhere while it waits neither loses the question nor asks twice
    test("asks once, on coming back, when the user was elsewhere as it caught up", async () => {
        const { open, show, set, catchUp } = setup();
        show(echoDm);
        set({ chat: undefined, bot: echo });
        await catchUp();
        expect(open).not.toHaveBeenCalled();
        show(echoDm);
        await catchUp();
        expect(open).toHaveBeenCalledTimes(1);
    });

    test("asks once when the user goes to another chat and back before it catches up", async () => {
        const { open, show, catchUp } = setup();
        show(echoDm);
        show({ chat: "dm-other", bot: { id: "other" } as ExternalBot });
        show(echoDm);
        await catchUp();
        expect(open.mock.calls).toEqual([[echo]]);
    });

    // #11029 invariant 6: only a bot the user was asked about and turned down takes its chat with it
    test("is turned down only once it has been shown, and only once", async () => {
        const { prompt, open, show, catchUp } = setup();
        open.mockReturnValueOnce(false); // another screen came up first, so it never showed
        show(echoDm);
        expect(prompt.turnedDown("dm-echo", echo)).toBe(false);
        await catchUp();
        expect(prompt.turnedDown("dm-echo", echo)).toBe(false);
        // so it's asked again
        await catchUp();
        expect(open).toHaveBeenCalledTimes(2);
        expect(prompt.turnedDown("dm-echo", echo)).toBe(true);
        expect(prompt.turnedDown("dm-echo", echo)).toBe(false);
    });

    test("isn't turned down when the bot was installed", async () => {
        const { prompt, show, catchUp } = setup();
        show(echoDm);
        await catchUp();
        expect(prompt.turnedDown("dm-echo", undefined)).toBe(false);
    });
});
