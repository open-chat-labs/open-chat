import { ROLE_MEMBER, type BotCommandResult, type FlattenedCommand } from "@client";
import type { CommandPick } from "./commandPicker.svelte";
import { commandKey, composerCommand, pickComposerCommand } from "./composerCommand";

const none = { chatPermissions: [], communityPermissions: [], messagePermissions: [] };

const faq: FlattenedCommand = {
    kind: "internal_bot",
    name: "faq",
    botName: "bots.builtin.name",
    description: "bots.faq.desc",
    params: [
        {
            kind: "string",
            name: "bots.faq.params.topic.name",
            required: true,
            minLength: 0,
            maxLength: 100,
            choices: [],
            multi_line: false,
        },
    ],
    permissions: none,
    defaultRole: ROLE_MEMBER,
    directMessages: false,
};

const weather: FlattenedCommand = {
    kind: "external_bot",
    name: "weather",
    botName: "Weatherbot",
    botId: "wb",
    botEndpoint: "https://wb",
    avatarUrl: "https://wb/avatar.png",
    params: [],
    permissions: none,
    defaultRole: ROLE_MEMBER,
    directMessages: false,
};

const text = (k: string) => ({ "bots.builtin.name": "OpenChat", "bots.faq.desc": "FAQs" })[k] ?? k;

describe("a command in the composer's list", () => {
    test("shows its name, what it does, its parameters and its bot, in words", () => {
        expect(composerCommand(faq, text)).toEqual({
            key: "openchat/faq",
            name: "faq",
            description: "FAQs",
            botName: "OpenChat",
            avatar: undefined,
            params: [{ name: "bots.faq.params.topic.name", required: true }],
        });
    });

    test("a bot's own has its avatar, and is told apart by its bot", () => {
        expect(composerCommand(weather, text)).toMatchObject({
            key: "wb/weather",
            botName: "Weatherbot",
            avatar: "https://wb/avatar.png",
            description: undefined,
        });
        expect(commandKey({ ...weather, botId: "other" })).toBe("other/weather");
    });
});

describe("picking a command from the composer's list", () => {
    const context = { chatId: { kind: "group_chat" as const, groupId: "g" } };
    const picking = (pick: CommandPick) => ({ pick: vi.fn(async () => pick) });

    test("one that runs takes the text, and its result is handed on", async () => {
        const result = Promise.resolve<BotCommandResult>("failure");
        const picker = picking({ kind: "sent", result });
        const running = vi.fn();
        // Invariant: the bot picked gets it, not another with a command of the same name
        const offered = [faq, { ...weather, botId: "other" }, weather];
        expect(await pickComposerCommand(picker, context, offered, "wb/weather", running)).toBe(
            true,
        );
        expect(picker.pick).toHaveBeenCalledWith(context, offered, weather);
        expect(running).toHaveBeenCalledWith(result);
    });

    test("one whose arguments are asked for takes the text only if it goes from the form", async () => {
        const running = vi.fn();
        for (const sent of [true, false]) {
            const picker = picking({
                kind: "needs_args",
                command: faq,
                sent: Promise.resolve(sent),
            });
            expect(
                await pickComposerCommand(picker, context, [faq], "openchat/faq", running),
            ).toBe(sent);
        }
        expect(running).not.toHaveBeenCalled();
    });

    test("one overtaken, or no longer offered, leaves the text", async () => {
        const picker = picking({ kind: "gone" });
        expect(await pickComposerCommand(picker, context, [faq], "openchat/faq", vi.fn())).toBe(
            false,
        );
        const unused = picking({ kind: "gone" });
        expect(await pickComposerCommand(unused, context, [], "openchat/faq", vi.fn())).toBe(false);
        expect(unused.pick).not.toHaveBeenCalled();
    });
});
