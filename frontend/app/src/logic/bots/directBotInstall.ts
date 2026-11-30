import type { ChatSummary, ExternalBot } from "@client";

/**
 * The bot a direct chat is with, while it isn't installed for the user (`directChatBots`): the
 * user is asked to install it before their first message, which it can't take until then. None
 * in any other chat, or for a bot the app hasn't loaded (`externalBots`).
 */
export function uninstalledDirectBot(
    chat: ChatSummary | undefined,
    externalBots: Pick<ReadonlyMap<string, ExternalBot>, "get">,
    directChatBots: Pick<ReadonlyMap<string, unknown>, "has">,
): ExternalBot | undefined {
    if (chat?.kind !== "direct_chat") return undefined;
    const bot = externalBots.get(chat.them.userId);
    return bot !== undefined && !directChatBots.has(bot.id) ? bot : undefined;
}

/**
 * When a conversation asks to install its DM's bot (`uninstalledDirectBot`): once each time the
 * chat is opened. Not again while it stays open, though a failed install leaves the bot
 * uninstalled again with the dialog still showing its error; again once the user comes back to it.
 */
export class DirectBotInstallPrompt {
    // the chat (chatIdentifierToString) whose bot the user was asked to install
    #asked: string | undefined;

    /** The bot to ask about now, given the chat showing and its bot to install, if any. */
    toAsk(chat: string | undefined, bot: ExternalBot | undefined): ExternalBot | undefined {
        if (chat !== this.#asked) this.#asked = undefined;
        if (bot === undefined || chat === undefined || this.#asked === chat) return undefined;
        this.#asked = chat;
        return bot;
    }
}
