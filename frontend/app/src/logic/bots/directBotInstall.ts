import type { ChatSummary, ExternalBot, OpenChat } from "@client";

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
    const bot = directBot(chat, externalBots);
    return bot !== undefined && !directChatBots.has(bot.id) ? bot : undefined;
}

/** The bot a direct chat is with, once it's installed for the user: its menu manages it. */
export function installedDirectBot(
    chat: ChatSummary | undefined,
    externalBots: Pick<ReadonlyMap<string, ExternalBot>, "get">,
    directChatBots: Pick<ReadonlyMap<string, unknown>, "has">,
): ExternalBot | undefined {
    const bot = directBot(chat, externalBots);
    return bot !== undefined && directChatBots.has(bot.id) ? bot : undefined;
}

function directBot(
    chat: ChatSummary | undefined,
    externalBots: Pick<ReadonlyMap<string, ExternalBot>, "get">,
): ExternalBot | undefined {
    return chat?.kind === "direct_chat" ? externalBots.get(chat.them.userId) : undefined;
}

/**
 * When a conversation asks to install its DM's bot (`uninstalledDirectBot`): once each time the
 * chat is opened. Not again while it stays open, though a failed install leaves the bot
 * uninstalled again with the dialog still showing its error; again once the user comes back to it.
 */
export class DirectBotInstallPrompt {
    // the chat (chatIdentifierToString) whose bot the user was asked to install
    #asked: string | undefined;

    /**
     * Asks (`open`) for the bot to install in the chat showing (`now`), if there is one to ask
     * about. A bot just installed, or installed on another device, may not be in the chats cached
     * when the app last ran, so it waits for what the server has and looks again first.
     */
    update(
        client: Pick<OpenChat, "whenChatsCaughtUp">,
        now: () => { chat: string | undefined; bot: ExternalBot | undefined },
        open: (bot: ExternalBot) => void,
    ): void {
        const { chat, bot } = now();
        if (this.toAsk(chat, bot) === undefined) return;
        void client.whenChatsCaughtUp().then(() => {
            const after = now();
            if (after.chat === chat && after.bot !== undefined) open(after.bot);
        });
    }

    /** The bot to ask about now, given the chat showing and its bot to install, if any. */
    toAsk(chat: string | undefined, bot: ExternalBot | undefined): ExternalBot | undefined {
        if (chat !== this.#asked) this.#asked = undefined;
        if (bot === undefined || chat === undefined || this.#asked === chat) return undefined;
        this.#asked = chat;
        return bot;
    }
}
