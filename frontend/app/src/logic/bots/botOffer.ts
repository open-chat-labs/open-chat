// What a bot's dialog (v3 desktop) or screen (v3 mobile) offers where it was opened: installing the
// bot, reviewing what it was granted, or neither, while that isn't known or once it's been removed.

import {
    chatIdentifiersEqual,
    type BotInstallationLocation,
    type ChatIdentifier,
    type CommunityIdentifier,
    type GrantedBotPermissions,
    type ReadonlyMap,
} from "@client";

type InstalledBots = Pick<ReadonlyMap<string, GrantedBotPermissions>, "get">;

/** The selected chat's or community's bots, which come with its details. */
export type SelectedBots<Id> = {
    /** Whose details are held; none until they load. */
    heldFor: Id | undefined;
    /** They failed to load. */
    failed: boolean;
    bots: InstalledBots;
};

/** What's known of a bot where it is, or would be, installed. */
export type BotHere =
    | { kind: "loading" }
    | { kind: "failed" }
    | { kind: "installed"; granted: GrantedBotPermissions }
    | { kind: "not_installed" };

export function botHere(
    botId: string,
    location: BotInstallationLocation,
    chat: SelectedBots<ChatIdentifier>,
    community: SelectedBots<CommunityIdentifier>,
    directChatBots: InstalledBots,
): BotHere {
    const known = (bots: InstalledBots): BotHere => {
        const granted = bots.get(botId);
        return granted === undefined ? { kind: "not_installed" } : { kind: "installed", granted };
    };
    const unknown = (failed: boolean): BotHere => ({ kind: failed ? "failed" : "loading" });
    switch (location.kind) {
        case "community":
            return community.heldFor?.communityId === location.communityId
                ? known(community.bots)
                : unknown(community.failed);
        case "group_chat":
            return chatIdentifiersEqual(chat.heldFor, location)
                ? known(chat.bots)
                : unknown(chat.failed);
        // these come with the user's chats, before a direct chat can be opened
        case "direct_chat":
            return known(directChatBots);
    }
}

export type BotOffer =
    | { kind: "loading" }
    | { kind: "failed" }
    | { kind: "install" }
    | { kind: "review"; granted: GrantedBotPermissions }
    // it was installed when this showed it, and has been removed since
    | { kind: "removed" };

/** What one opening of a bot's dialog offers, as what's known of the bot changes. */
export class BotOffers {
    #offer: BotOffer = { kind: "loading" };
    #reviewed = false;

    /**
     * `busy`: this dialog's own install, save or removal is on its way. The client shows its result
     * before the backend answers, and takes it back if it fails, so the offer stays as it was.
     */
    update(here: BotHere, busy: boolean): BotOffer {
        if (!busy) this.#offer = this.#next(here);
        return this.#offer;
    }

    #next(here: BotHere): BotOffer {
        switch (here.kind) {
            case "installed":
                this.#reviewed = true;
                return { kind: "review", granted: here.granted };
            case "not_installed":
                return { kind: this.#reviewed ? "removed" : "install" };
            default:
                return here;
        }
    }
}
