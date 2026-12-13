import type {
    BotInstallationLocation,
    ChatSummary,
    ExternalBot,
    GroupChatSummary,
    ChannelSummary,
} from "@client";

/** Where a group's or channel's bots are installed: a group's own, a channel's in its community. */
export function botLocation(
    chat: Pick<GroupChatSummary, "kind" | "id"> | Pick<ChannelSummary, "kind" | "id">,
): BotInstallationLocation {
    return chat.kind === "group_chat"
        ? chat.id
        : { kind: "community", communityId: chat.id.communityId };
}

/**
 * The bot whose profile a name clicked in `chat` opens, and where its permissions are: none for a
 * person, for a bot the app hasn't loaded, or in a direct chat, whose menu has its bot.
 */
export function clickedBot(
    userId: string,
    chat: ChatSummary | undefined,
    externalBots: Pick<ReadonlyMap<string, ExternalBot>, "get">,
): { bot: ExternalBot; location: BotInstallationLocation } | undefined {
    const bot = externalBots.get(userId);
    return bot === undefined || chat === undefined || chat.kind === "direct_chat"
        ? undefined
        : { bot, location: botLocation(chat) };
}
