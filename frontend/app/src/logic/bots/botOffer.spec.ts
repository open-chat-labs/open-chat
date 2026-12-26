import type { GrantedBotPermissions } from "@client";
import { describe, expect, test } from "vitest";
import { botHere, BotOffers, type BotHere, type SelectedBots } from "./botOffer";

const granted: GrantedBotPermissions = {
    command: { chatPermissions: [], communityPermissions: [], messagePermissions: ["text"] },
    autonomous: undefined,
};
const bots = new Map([["bot", granted]]);
const none = new Map<string, GrantedBotPermissions>();
const nothing = { heldFor: undefined, failed: false, bots: none };
const group = { kind: "group_chat" as const, groupId: "g" };
const community = { kind: "community" as const, communityId: "c" };

const installed: BotHere = { kind: "installed", granted };
const notInstalled: BotHere = { kind: "not_installed" };

describe("#11390 invariant 1: install is offered only once it's known that the bot isn't installed", () => {
    test("not known until the details of where it would be are in", () => {
        const inGroup = (chat: SelectedBots<typeof group>) =>
            botHere("bot", group, chat, nothing, none).kind;
        expect(inGroup(nothing)).toBe("loading");
        expect(inGroup({ ...nothing, failed: true })).toBe("failed");
        // another group's
        expect(inGroup({ ...nothing, heldFor: { ...group, groupId: "other" } })).toBe("loading");
        expect(inGroup({ ...nothing, heldFor: group })).toBe("not_installed");
        expect(inGroup({ ...nothing, heldFor: group, bots })).toBe("installed");

        // a channel's bots are its community's: the channel's own details don't say
        const channel = { kind: "channel" as const, communityId: "c", channelId: 1 };
        const inCommunity = (held: SelectedBots<typeof community>) =>
            botHere("bot", community, { ...nothing, heldFor: channel }, held, none).kind;
        expect(inCommunity(nothing)).toBe("loading");
        expect(inCommunity({ ...nothing, failed: true })).toBe("failed");
        expect(inCommunity({ ...nothing, heldFor: { ...community, communityId: "other" } })).toBe(
            "loading",
        );
        expect(inCommunity({ ...nothing, heldFor: community, bots })).toBe("installed");
    });

    test("nor offered before then, or when it can't be known", () => {
        const offers = new BotOffers();
        expect(offers.update({ kind: "loading" }, false).kind).toBe("loading");
        expect(offers.update({ kind: "failed" }, false).kind).toBe("failed");
        expect(offers.update(notInstalled, false).kind).toBe("install");
        expect(new BotOffers().update(installed, false)).toEqual({ kind: "review", granted });
    });
});

describe("#11390 invariant 2: a review of an installed bot's permissions never turns into an install", () => {
    test("not when someone else removes the bot, nor if the details then load again", () => {
        const offers = new BotOffers();
        offers.update(installed, false);
        expect(offers.update(notInstalled, false).kind).toBe("removed");
        expect(offers.update({ kind: "loading" }, false).kind).toBe("loading");
        expect(offers.update(notInstalled, false).kind).toBe("removed");
        // put back, it can be reviewed again
        expect(offers.update(installed, false).kind).toBe("review");
    });

    test("an install that fails, shown as installed on its way, can be tried again", () => {
        const offers = new BotOffers();
        offers.update(notInstalled, false);
        expect(offers.update(installed, true).kind).toBe("install");
        expect(offers.update(notInstalled, false).kind).toBe("install");
    });
});
