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

/**
 * Whether a direct chat's bot is installed for the user. "not_loaded": it is, but the app hasn't
 * loaded the bot itself (`externalBots`), so it can't be managed yet.
 */
export type DirectBotStatus = "not_installed" | "not_loaded" | "installed";

export function directBotStatus(
    chat: ChatSummary,
    externalBots: Pick<ReadonlyMap<string, ExternalBot>, "get">,
    directChatBots: Pick<ReadonlyMap<string, unknown>, "has">,
): DirectBotStatus {
    if (chat.kind !== "direct_chat" || !directChatBots.has(chat.them.userId))
        return "not_installed";
    return directBot(chat, externalBots) === undefined ? "not_loaded" : "installed";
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
    // the chats (chatIdentifierToString) whose bot the user is about to be asked about, and was
    #asking: { chat: string } | undefined;
    #asked: string | undefined;
    #unanswered = false;

    /**
     * Asks (`open`, which says whether it showed) for the bot to install in the chat showing
     * (`now`), if there is one to ask about. A bot just installed, or installed on another device,
     * may not be in the chats cached when the app last ran, so it waits for what the server has
     * and looks again first. Call it as what `now` gives changes.
     */
    update(
        client: Pick<OpenChat, "whenChatsCaughtUp">,
        now: () => { chat: string | undefined; bot: ExternalBot | undefined },
        open: (bot: ExternalBot) => boolean | Promise<boolean>,
    ): void {
        const { chat, bot } = now();
        if (chat !== this.#asked) this.#asked = undefined;
        if (bot === undefined || chat === undefined) return;
        if (chat === this.#asked || chat === this.#asking?.chat) return;
        const asking = (this.#asking = { chat });
        void client.whenChatsCaughtUp().then(async () => {
            if (this.#asking !== asking) return;
            const after = now();
            const ask = after.chat === chat && after.bot !== undefined;
            const shown = ask && (await open(after.bot!));
            if (this.#asking !== asking) return;
            this.#asking = undefined;
            if (shown) {
                this.#asked = chat;
                this.#unanswered = true;
            } else if (ask) {
                this.update(client, now, open);
            }
        });
    }

    /**
     * Whether the user, back on the chat, has just turned down the bot they were asked about: it's
     * still to be installed (`bot`). Says so once.
     */
    turnedDown(chat: string | undefined, bot: ExternalBot | undefined): boolean {
        if (!this.#unanswered || chat !== this.#asked) return false;
        this.#unanswered = false;
        return bot !== undefined;
    }
}
