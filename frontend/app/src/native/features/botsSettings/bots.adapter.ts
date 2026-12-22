import {
    chatIdentifierToString,
    currentUserIdStore,
    i18nKey,
    type BotInstallationLocation,
    type EnhancedExternalBot,
    type ExternalBot,
    type MessageFormatter,
    type MultiUserChatIdentifier,
    type OpenChat,
    type WebhookDetails,
} from "@client";
import { grantedPermissionLabels, type BotPermissionLabels } from "@src/logic/bots/botPermissions";
import { toastStore } from "@src/stores/toast";
import { SvelteMap } from "svelte/reactivity";
import type { ScreenContext } from "../app/screens";
import type { DetailsState } from "../communitySettings/communitySettings.adapter";

// Manage → Bots and webhooks (native plan 11, the prototype's page): a group's or community's
// installed bots, each with what it may do, Permissions and Remove bot (with Undo), and Add a bot;
// a group's or channel's webhooks, each with its URL to copy, and Add webhook. A community has no
// webhooks: they belong to its channels.

/** A permission's name as a label: the app's are lower case ("send text messages"). */
export function sentenceCase(text: string): string {
    return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/**
 * What the page's lists wait for, so that neither says there are none before they've loaded. A
 * community's or channel's bots come with the community's details (`community`), a group's bots with
 * its own (`chat`), and webhooks with the group's or channel's own. A group's two come together, so
 * its bots say it for both until they're in. `botsKnown` is whether the bots installed can be shown:
 * their names come from the list of all bots, which loads separately.
 */
export function botsPageState(
    community: DetailsState | undefined,
    chat: DetailsState | undefined,
    botsKnown: boolean,
): { bots: DetailsState; webhooks: DetailsState | undefined } {
    const bots = community ?? chat ?? "not_selected";
    return {
        bots: bots === "held" && !botsKnown ? "loading" : bots,
        webhooks: community === undefined && chat !== "held" ? undefined : chat,
    };
}

/** A bot's key while its removal waits out its Undo (PendingRemovals). */
export function removeBotKey(location: BotInstallationLocation, botId: string): string {
    const where = location.kind === "community" ? location.communityId : JSON.stringify(location);
    return `bot:${where}:${botId}`;
}

export type BotRow = { id: string; name: string; avatarUrl?: string; can: string };

/** The installed bots, by name, each with what it may do ("Send messages · Pin messages"). */
export function botRows(
    bots: readonly EnhancedExternalBot[],
    permission: BotPermissionLabels["permission"],
    hidden: (botId: string) => boolean,
): BotRow[] {
    return bots
        .filter((b) => !hidden(b.id))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((b) => ({
            id: b.id,
            name: b.name,
            avatarUrl: b.avatarUrl,
            can: grantedPermissionLabels(b.grantedPermissions, permission).join(" · "),
        }));
}

/** A group's or channel's webhooks, by name. */
export function webhookRows(webhooks: Iterable<WebhookDetails>): WebhookDetails[] {
    return [...webhooks].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Removes the bot once the toast saying so (`message`) has gone, unless its Undo is used first; it
 * leaves the list at once (`removeBotKey`), and Undo brings it back having sent nothing. A direct
 * chat's bot takes its chat with it, so it's hidden by the chat's `key`.
 */
export function removeBotWithUndo(
    client: Pick<OpenChat, "uninstallBot">,
    context: Pick<ScreenContext, "toast" | "removals">,
    location: BotInstallationLocation,
    botId: string,
    message: string,
    key: string = removeBotKey(location, botId),
): void {
    const dismiss = context.toast(message, () => context.removals.undo(key));
    context.removals.remove(
        key,
        async () => {
            if (!(await client.uninstallBot(location, botId))) {
                toastStore.showFailureToast(i18nKey("bots.manage.removeFailed"));
            }
        },
        dismiss,
    );
}

/** Removes the bot of one of the user's direct chats, and the chat with it, with Undo. */
export function removeDirectBotWithUndo(
    client: Pick<OpenChat, "uninstallBot">,
    context: Pick<ScreenContext, "toast" | "removals">,
    bot: ExternalBot,
    formatter: MessageFormatter,
): void {
    removeBotWithUndo(
        client,
        context,
        { kind: "direct_chat", userId: currentUserIdStore.value },
        bot.id,
        formatter("native.botsSettings.removed", { values: { name: bot.name } }),
        chatIdentifierToString({ kind: "direct_chat", userId: bot.id }),
    );
}

/**
 * Each webhook's URL as last fetched or regenerated, by its id. The list and the webhook's screen
 * (pushed over it, the list still mounted) share it, so neither offers a URL that's been revoked.
 */
export const webhookUrls = new SvelteMap<string, string>();

/** Regenerates a webhook's URL (its secret), and keeps the new one in `urls`; none if it failed. */
export async function regenerateWebhookUrl(
    client: Pick<OpenChat, "regenerateWebhook" | "webhookUrl">,
    chatId: MultiUserChatIdentifier,
    id: string,
    urls: Map<string, string> = webhookUrls,
): Promise<string | undefined> {
    const secret = await client.regenerateWebhook(chatId, id);
    const url = secret ? client.webhookUrl({ id, secret }, chatId) : undefined;
    if (url) urls.set(id, url);
    return url;
}

/** Whether a webhook's name will do, or why not: as the web's dialog and the backend check it. */
export type WebhookNameCheck = "ok" | "empty" | "invalid" | "length" | "taken";

const WEBHOOK_NAME = /^[a-zA-Z0-9_]+$/;

/**
 * A webhook's name: letters, digits and underscores only, `min` to `max` long, and no other of the
 * chat's webhooks' (ignoring case; `others` leaves out the one being edited).
 */
export function checkWebhookName(
    name: string,
    others: readonly string[],
    min: number,
    max: number,
): WebhookNameCheck {
    if (name.length === 0) return "empty";
    if (!WEBHOOK_NAME.test(name)) return "invalid";
    if (name.length < min || name.length > max) return "length";
    const lower = name.toLowerCase();
    return others.some((n) => n.toLowerCase() === lower) ? "taken" : "ok";
}
