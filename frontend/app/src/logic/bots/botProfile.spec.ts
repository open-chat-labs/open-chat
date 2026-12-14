import type { ChatSummary, ExternalBot } from "@client";
import { botLocation, clickedBot } from "./botProfile";

const echo = { id: "echo", name: "EchoBot" } as ExternalBot;
const bots = new Map([[echo.id, echo]]);
const groupId = { kind: "group_chat", groupId: "g1" } as const;
const group = { kind: "group_chat", id: groupId } as const;
const channel = {
    kind: "channel",
    id: { kind: "channel", communityId: "c1", channelId: 7 },
} as const;
const community = { kind: "community", communityId: "c1" };

// #10373 invariant: a channel's bots are its community's, so they're listed, installed and removed
// there, not on the channel
test("a group's bots are the group's and a channel's are its community's", () => {
    expect(botLocation(group)).toEqual(groupId);
    expect(botLocation(channel)).toEqual(community);
});

// #11030
test("a bot's name opens its profile where it's installed; a person's doesn't", () => {
    const clicked = (userId: string, chat: unknown) =>
        clickedBot(userId, chat as ChatSummary, bots);
    expect(clicked("echo", channel)).toEqual({ bot: echo, location: community });
    expect(clicked("alice", channel)).toBeUndefined();
    expect(clicked("echo", { kind: "direct_chat" })).toBeUndefined();
});
