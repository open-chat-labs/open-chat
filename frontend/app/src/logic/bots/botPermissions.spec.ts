import { definitionToPermissions, type BotDefinition, type GrantedBotPermissions } from "@client";
import { describe, expect, test } from "vitest";
import {
    botPermissions,
    commandNeeds,
    commandRuns,
    grantedFromDialog,
    grantedKeys,
    permissionToggles,
} from "./botPermissions";

const definition = {
    kind: "bot_definition",
    description: "",
    commands: [
        {
            name: "pin",
            params: [],
            permissions: {
                chatPermissions: ["pinMessages"],
                communityPermissions: ["createPublicChannel"],
                messagePermissions: ["text"],
            },
        },
    ],
    autonomousConfig: {
        permissions: {
            chatPermissions: ["readMessages"],
            communityPermissions: [],
            messagePermissions: ["image"],
        },
    },
} as unknown as BotDefinition;

const labels = {
    permission: (scope: string, name: string) => `${scope}.${name}`,
    group: (use: string, scope: string) => `${use}.${scope}`,
};
const group = { kind: "group_chat" as const, groupId: "g" };
const community = { kind: "community" as const, communityId: "c" };

describe("a bot's permissions in BotDialog", () => {
    // what a bot is granted is exactly what the user toggled on, for commands and autonomous use
    // apart, never something mapped or added
    test("grants exactly the permissions toggled on", () => {
        const { perms } = botPermissions(definition, community, labels);
        const requested: GrantedBotPermissions = {
            command: {
                chatPermissions: ["pinMessages"],
                communityPermissions: ["createPublicChannel"],
                messagePermissions: ["text"],
            },
            autonomous: {
                chatPermissions: ["readMessages"],
                communityPermissions: [],
                messagePermissions: ["image"],
            },
        };
        const toggles = Object.fromEntries(perms.map((k) => [k, false]));
        toggles["command:chat:pinMessages"] = true;
        toggles["autonomous:message:image"] = true;

        expect(grantedFromDialog(toggles, requested)).toEqual({
            command: {
                chatPermissions: ["pinMessages"],
                communityPermissions: [],
                messagePermissions: [],
            },
            autonomous: {
                chatPermissions: [],
                communityPermissions: [],
                messagePermissions: ["image"],
            },
        });
        // and what an installed bot has reads back as those same toggles
        expect(grantedKeys(grantedFromDialog(toggles, requested))).toEqual({
            "command:chat:pinMessages": true,
            "autonomous:message:image": true,
        });
    });

    // a bot installed in a group gets no community permissions, whatever it asks for, even with
    // every toggle the dialog shows switched on
    test("grants no community permissions in a group", () => {
        const { perms } = botPermissions(definition, group, labels);
        const allOn = Object.fromEntries(perms.map((k) => [k, true]));

        const granted = grantedFromDialog(allOn, definitionToPermissions(definition));

        expect(granted.command.communityPermissions).toEqual([]);
        expect(granted.autonomous?.communityPermissions).toEqual([]);
        expect(granted.command.chatPermissions).toEqual(["pinMessages"]);
        // nor does a community permission block a command there
        expect(commandNeeds(definition.commands[0].permissions, group)).not.toContain(
            "command:community:createPublicChannel",
        );
    });

    // #11030 invariant: a bot's profile shows what it has here, also when that loads after it opens
    // #11233 invariants 1 and 2: a new install starts with all it asks for on, and an installed bot
    // with what it was granted only
    test("the switches follow what the bot has once it's known, keeping the user's changes", () => {
        const none = { chatPermissions: [], communityPermissions: [], messagePermissions: [] };
        const installed: GrantedBotPermissions = {
            command: { ...none, messagePermissions: ["text"] },
            autonomous: undefined,
        };
        const text = "command:message:text";
        const pin = "command:chat:pinMessages";
        const asked = [pin, text];
        expect(permissionToggles(undefined, asked, {})).toEqual({ [pin]: true, [text]: true });
        expect(permissionToggles(installed, asked, {})).toEqual({ [text]: true });
        expect(permissionToggles(installed, asked, { [text]: false })).toEqual({ [text]: false });
    });

    test("#11213 invariant 1: a command stops working while any permission it needs is withheld", () => {
        const needs = definition.commands[0].permissions;
        const on = { "command:chat:pinMessages": true, "command:message:text": true };
        expect(commandRuns(needs, group, on)).toBe(true);
        expect(commandRuns(needs, group, { ...on, "command:message:text": false })).toBe(false);
        // granted for autonomous use only, the command still can't use it
        const autonomous = { "command:chat:pinMessages": true, "autonomous:message:text": true };
        expect(commandRuns(needs, group, autonomous)).toBe(false);
    });

    test("asks for community permissions only in a community", () => {
        expect(botPermissions(definition, group, labels).perms).not.toContain(
            "command:community:createPublicChannel",
        );
        expect(botPermissions(definition, community, labels).perms).toContain(
            "command:community:createPublicChannel",
        );
    });
});
