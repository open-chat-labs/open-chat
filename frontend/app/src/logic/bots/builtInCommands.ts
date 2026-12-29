import type { ComposerAttachKind } from "@openchat/ui/src/lib/types";

// The built-in bot's commands the new trees carry out. The client runs each by publishing what the
// old trees open for it (`executeInternalBotCommand`); here, those that post on their own (the
// Diamond link, an FAQ), a poll and a transfer where the "+" menu offers them (their builders), a
// GIF search where the composer offers GIFs (its picker), a search of the chat (every
// conversation has one), registering a webhook (its dialog or screen), and in a tree with the
// screens for it, a developer's own bots (/register_bot, /update_bot, /remove_bot: web only for
// now, #10984). The others aren't offered: /witch and /test-msg.
const ALWAYS = ["diamond", "faq", "search", "register_webhook"];
const BUILDERS: Partial<Record<string, ComposerAttachKind>> = { poll: "poll", crypto: "crypto" };
const OWN_BOTS = ["register_bot", "update_bot", "remove_bot"];

/** What the composer a command is typed in offers, and its tree. */
export type CommandPlaceOffers = {
    /** What its "+" menu offers. */
    attachKinds: readonly ComposerAttachKind[];
    /** Whether it has the GIF picker. */
    gifs: boolean;
    /** Whether the tree has the screens for a developer's own bots. */
    ownBots: boolean;
};

/** Whether a new tree carries out a built-in command, given what the composer it's typed in offers. */
export function carriesOutCommand(name: string, offers: CommandPlaceOffers): boolean {
    if (ALWAYS.includes(name)) return true;
    if (name === "gif") return offers.gifs;
    if (OWN_BOTS.includes(name)) return offers.ownBots;
    const builder = BUILDERS[name];
    return builder !== undefined && offers.attachKinds.includes(builder);
}
