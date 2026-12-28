import type { ComposerAttachKind } from "@openchat/ui/src/lib/types";

// The built-in bot's commands the new trees carry out. The client runs each by publishing what the
// old trees open for it (`executeInternalBotCommand`); here, those that post on their own (the
// Diamond link, an FAQ), a poll and a transfer where the "+" menu offers them (their builders),
// registering a webhook (its dialog or screen), and in a tree with the screens for it, a developer's
// own bots (/register_bot, /update_bot, /remove_bot: web only for now, #10984). The others aren't offered: /gif (the GIF picker is the
// composer's own), /search (the conversation's header has it), /witch and /test-msg.
const POSTS_ITSELF = ["diamond", "faq"];
const BUILDERS: Partial<Record<string, ComposerAttachKind>> = { poll: "poll", crypto: "crypto" };
const OWN_BOTS = ["register_bot", "update_bot", "remove_bot"];

/**
 * Whether a new tree carries out a built-in command, given what its "+" menu offers here and
 * whether it has the screens for a developer's own bots.
 */
export function carriesOutCommand(
    name: string,
    attachKinds: readonly ComposerAttachKind[],
    managesOwnBots = false,
): boolean {
    if (POSTS_ITSELF.includes(name) || name === "register_webhook") return true;
    if (OWN_BOTS.includes(name)) return managesOwnBots;
    const builder = BUILDERS[name];
    return builder !== undefined && attachKinds.includes(builder);
}
