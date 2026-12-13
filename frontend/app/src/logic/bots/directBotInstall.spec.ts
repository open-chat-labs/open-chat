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
    test("asks once while the chat shows, and again when it's opened again", () => {
        const prompt = new DirectBotInstallPrompt();
        expect(prompt.toAsk("dm-echo", echo)).toBe(echo);
        // installed for the moment, then the install failed
        expect(prompt.toAsk("dm-echo", undefined)).toBeUndefined();
        expect(prompt.toAsk("dm-echo", echo)).toBeUndefined();

        expect(prompt.toAsk(undefined, undefined)).toBeUndefined();
        expect(prompt.toAsk("dm-echo", echo)).toBe(echo);
    });

    // #11029 invariant 3: a bot the user has isn't asked about again because the cached chats don't
    // have it yet
    test("waits for what the server has, and doesn't ask about a bot installed there", async () => {
        const asked = async (after: { chat: string; bot: ExternalBot | undefined }) => {
            let caughtUp = () => {};
            const client = {
                whenChatsCaughtUp: () => new Promise<void>((resolve) => (caughtUp = resolve)),
            };
            let now: typeof after = { chat: "dm-echo", bot: echo };
            const open = vi.fn();
            new DirectBotInstallPrompt().update(client, () => now, open);
            await Promise.resolve();
            expect(open).not.toHaveBeenCalled();
            now = after;
            caughtUp();
            await Promise.resolve();
            return open.mock.calls;
        };
        expect(await asked({ chat: "dm-echo", bot: echo })).toEqual([[echo]]);
        expect(await asked({ chat: "dm-echo", bot: undefined })).toEqual([]);
        expect(await asked({ chat: "dm-other", bot: echo })).toEqual([]);
    });
});
