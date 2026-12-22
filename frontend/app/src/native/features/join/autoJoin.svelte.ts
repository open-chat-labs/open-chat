import { chatIdentifiersEqual, type ChatIdentifier } from "@client";

// A `?autojoin` link's join, waiting for its chat's join bar. The client asks for it once the
// chat's preview has loaded (logic/appEvents' `join`), which can be before the conversation shows,
// or while someone is still signing in; the bar then joins as if its Join had been pressed. It's
// dropped once another chat is selected, so coming back to the chat later joins nothing.

export class AutoJoin {
    #chatId = $state.raw<ChatIdentifier | undefined>();

    /** Join this chat, once its join bar is there. */
    request(chatId: ChatIdentifier): void {
        this.#chatId = chatId;
    }

    /** Whether the chat's bar has a join to start (reactive). */
    waitingFor(chatId: ChatIdentifier): boolean {
        return chatIdentifiersEqual(this.#chatId, chatId);
    }

    /** The bar has taken it: it starts one join. */
    taken(): void {
        this.#chatId = undefined;
    }

    /** The chat selected now, or none. */
    selected(chatId: ChatIdentifier | undefined): void {
        if (!chatIdentifiersEqual(this.#chatId, chatId)) this.#chatId = undefined;
    }
}

/** The app's one. */
export const autoJoin = new AutoJoin();
