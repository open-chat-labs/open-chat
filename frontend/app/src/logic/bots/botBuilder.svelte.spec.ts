import type { BotDefinition, BotDefinitionResponse, ExternalBot, OpenChat } from "@client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BotBuilder, ownedBots } from "./botBuilder.svelte";

const PRINCIPAL = "rrkah-fqaaa-aaaaa-aaaaq-cai";

function definition(description: string): BotDefinition {
    return {
        kind: "bot_definition",
        description,
        commands: [],
        autonomousConfig: {
            permissions: {
                chatPermissions: [],
                communityPermissions: [],
                messagePermissions: ["text"],
            },
        },
        defaultSubscriptions: undefined,
        dataEncoding: undefined,
        restrictedLocations: undefined,
        miniApps: [],
    };
}

const mine: ExternalBot = {
    kind: "external_bot",
    id: "bot",
    ownerId: "me",
    name: "my_bot",
    avatarUrl: "https://old.example/avatar",
    endpoint: "https://old.example",
    definition: definition("old"),
    registrationStatus: { kind: "private" },
};

function fakeClient() {
    return {
        checkUsername: vi.fn<OpenChat["checkUsername"]>(async () => "success"),
        getBotDefinition: vi.fn<OpenChat["getBotDefinition"]>(async (e) => definition(e)),
        registerBot: vi.fn<OpenChat["registerBot"]>(async () => true),
        updateRegisteredBot: vi.fn<OpenChat["updateRegisteredBot"]>(async () => true),
    };
}

// a form filled in to register a bot, its definition not loaded yet
async function newBot(client: ReturnType<typeof fakeClient>) {
    const form = new BotBuilder(client, { kind: "new", ownerId: "me" });
    form.name = "new_bot";
    form.principal = PRINCIPAL;
    form.endpoint = "https://one.example";
    await vi.runAllTimersAsync();
    return form;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("#10984 invariant 1: a bot is only sent with the definition of the endpoint it has", () => {
    test("it can't be sent before the definition is loaded, or once the endpoint changes", async () => {
        const client = fakeClient();
        const form = await newBot(client);
        expect(await form.submit()).toEqual({ kind: "not_sent" });

        await form.loadDefinition();
        expect(form.valid).toBe(true);

        form.endpoint = "https://two.example";
        expect(await form.submit()).toEqual({ kind: "not_sent" });
        expect(client.registerBot).not.toHaveBeenCalled();

        await form.loadDefinition();
        expect(await form.submit()).toEqual({ kind: "saved" });
        expect(client.registerBot.mock.calls[0]).toMatchObject([
            PRINCIPAL,
            {
                ownerId: "me",
                name: "new_bot",
                endpoint: "https://two.example",
                definition: { description: "https://two.example" },
            },
        ]);
    });

    test("one that arrives after the endpoint changed is dropped", async () => {
        const client = fakeClient();
        const form = await newBot(client);
        let arrive: (resp: BotDefinitionResponse) => void = () => {};
        client.getBotDefinition.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
        const loading = form.loadDefinition();
        form.endpoint = "https://two.example";
        arrive(definition("one"));
        await loading;
        expect(form.definitionStatus).toBe("needed");
        expect(form.bot.definition.description).toBe("");
    });

    test("an update can't send the stored definition in place of one that didn't load", async () => {
        const client = fakeClient();
        const form = new BotBuilder(client, mine);
        expect(await form.submit()).toEqual({ kind: "not_sent" });
        client.getBotDefinition.mockResolvedValueOnce({
            kind: "bot_definition_failure",
            error: "offline",
        });
        expect(await form.loadDefinition()).toBeDefined();
        expect(await form.submit()).toEqual({ kind: "not_sent" });
        expect(client.updateRegisteredBot).not.toHaveBeenCalled();
    });
});

describe("#10984 invariant 2: a bot is only registered under a name the backend says is free", () => {
    test("not while it's checked, nor once it's refused", async () => {
        const client = fakeClient();
        const form = await newBot(client);
        await form.loadDefinition();
        client.checkUsername.mockResolvedValueOnce("username_taken");
        form.name = "taken_bot";
        expect(form.valid).toBe(false);
        await vi.runAllTimersAsync();
        expect(form.valid).toBe(false);
        expect(form.errors.get("bot_name")[0]).toMatchObject({
            key: "bots.builder.errors.duplicateName",
        });
    });

    test("nor when the check itself fails, until an edit has it checked again (#11396 invariant 2)", async () => {
        const client = fakeClient();
        const form = await newBot(client);
        await form.loadDefinition();
        client.checkUsername.mockRejectedValueOnce(new Error("offline"));
        form.name = "other_bot";
        await vi.runAllTimersAsync();
        expect(form.valid).toBe(false);
        expect(form.errors.get("bot_name")[0]).toMatchObject({
            key: "bots.builder.errors.nameCheckError",
        });

        form.principal = "aaaaa-aa";
        await vi.runAllTimersAsync();
        expect(client.checkUsername).toHaveBeenLastCalledWith("other_bot", true);
        expect(form.valid).toBe(true);
    });

    test("an earlier name's answer says nothing of the one typed since", async () => {
        const client = fakeClient();
        const form = await newBot(client);
        await form.loadDefinition();
        let answer: (resp: "success") => void = () => {};
        client.checkUsername.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
        form.name = "free_bot";
        await vi.runAllTimersAsync();
        form.name = "other_bot";
        answer("success");
        await vi.advanceTimersByTimeAsync(0);
        expect(form.valid).toBe(false);
    });
});

describe("updating a bot", () => {
    test("#10984 invariant 3: sends what changed and leaves out what didn't, but for the endpoint", async () => {
        const client = fakeClient();
        const form = new BotBuilder(client, mine);
        await form.loadDefinition();
        expect(await form.submit()).toEqual({ kind: "saved" });
        const loaded = expect.objectContaining({ description: "https://old.example" });
        expect(client.updateRegisteredBot).toHaveBeenLastCalledWith(
            "bot",
            undefined,
            undefined,
            undefined,
            "https://old.example",
            loaded,
        );

        form.principal = PRINCIPAL;
        form.ownerId = "friend";
        form.avatarUrl = "data:image/png;base64,AAAA";
        form.endpoint = "https://new.example";
        await form.loadDefinition();
        await form.submit();
        expect(client.updateRegisteredBot).toHaveBeenLastCalledWith(
            "bot",
            PRINCIPAL,
            "friend",
            "data:image/png;base64,AAAA",
            "https://new.example",
            expect.objectContaining({ description: "https://new.example" }),
        );
    });

    test("#11396 invariant 1: a definition is sent with the endpoint it was loaded from, whatever the bot's is now", async () => {
        const client = fakeClient();
        // the form's copy of the bot is from before its endpoint changed
        const form = new BotBuilder(client, mine);
        await form.loadDefinition();
        await form.submit();
        const [, , , , endpoint, sent] = client.updateRegisteredBot.mock.calls[0];
        expect(endpoint).toBe("https://old.example");
        // fakeClient's definitions say which endpoint they're from
        expect(sent?.description).toBe(endpoint);
    });

    test("#11396 invariant 3: a picture that can't be read says so, and the one it had stays", async () => {
        const form = new BotBuilder(fakeClient(), mine);
        const failure = { key: "avatarUpdateFailed" };
        expect(await form.readAvatar(Promise.reject(new Error("bad")))).toMatchObject(failure);
        expect(await form.readAvatar(Promise.resolve(undefined))).toMatchObject(failure);
        expect(form.avatarUrl).toBe(mine.avatarUrl);

        const url = "data:image/png;base64,AAAA";
        expect(await form.readAvatar(Promise.resolve({ url }))).toBeUndefined();
        expect(form.avatarUrl).toBe(url);
    });

    test("#10984 invariant 4: one that's refused says it failed", async () => {
        const client = fakeClient();
        client.updateRegisteredBot.mockResolvedValueOnce(false);
        const form = new BotBuilder(client, mine);
        await form.loadDefinition();
        expect(await form.submit()).toMatchObject({ kind: "failed" });
    });
});

test("#10984 invariant 5: only the bots the user owns can be updated or removed", () => {
    expect(ownedBots([mine, { ...mine, id: "theirs", ownerId: "them" }], "me")).toEqual([mine]);
});

test("#10984 invariant 7: a bot is tested where the user picked, and nowhere once that's cleared", async () => {
    const client = fakeClient();
    const form = await newBot(client);
    await form.loadDefinition();
    form.testLocation = { kind: "group_chat", groupId: "group" };
    await form.submit();
    form.testLocation = undefined;
    await form.submit();
    const sent = client.registerBot.mock.calls.map(([, bot]) => bot.registrationStatus);
    expect(sent).toEqual([
        { kind: "private", location: { kind: "group_chat", groupId: "group" } },
        { kind: "private", location: undefined },
    ]);
});
