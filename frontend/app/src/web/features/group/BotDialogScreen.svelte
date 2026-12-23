<!-- A bot's details, installing it, changing its permissions or removing it (BotDialog), in a group
     or a community, or for the user's direct chat with it. The permissions are the bot's own, listed with the app's words
     (botPermissions), and what's granted is exactly what was toggled on (grantedFromDialog),
     saved through BotInstall as the old installer did. -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        chatIdentifiersEqual,
        chatListScopeStore,
        directChatBotsStore,
        permissionsToGrant,
        routeForScope,
        selectedChatIdStore,
        selectedChatSummaryStore,
        selectedCommunitySummaryStore,
        selectedChatBotsStore,
        selectedCommunityBotsStore,
        type OpenChat,
    } from "@client";
    import BotDialog, {
        type BotInstall as DialogInstall,
    } from "@openchat/ui/src/features/components/BotDialog.svelte";
    import { BotInstall } from "@src/logic/bots/botInstall.svelte";
    import { loadBotOwner } from "@src/logic/bots/botOwner";
    import { toastStore } from "@src/stores/toast";
    import { i18nKey } from "@src/i18n/i18n";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import {
        botPermissions,
        commandNeeds,
        grantedFromDialog,
        permissionToggles,
    } from "@src/logic/bots/botPermissions";
    import { swatchFor } from "@src/logic/swatch";
    import { navigate } from "@src/utils/navigation";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "bot" }>> = $props();

    const client = getContext<OpenChat>("client");

    const bot = untrack(() => dialog.bot);
    const location = untrack(() => dialog.location);

    // what it has now, if it's installed here
    const installed = $derived(
        (location.kind === "community"
            ? $selectedCommunityBotsStore
            : location.kind === "direct_chat"
              ? $directChatBotsStore
              : $selectedChatBotsStore
        ).get(bot.id),
    );

    const permissions = $derived(
        botPermissions(bot.definition, location, {
            permission: (scope, name) =>
                $_(
                    scope === "message"
                        ? `permissions.messagePermissions.${name}`
                        : `permissions.${name}`,
                ),
            group: (use, scope) =>
                `${$_(use === "command" ? "bots.builder.commandPermissionsLabel" : "bots.builder.autonomousPermissionsLabel")} · ${$_(
                    scope === "chat"
                        ? "bots.builder.permScopeChat"
                        : scope === "community"
                          ? "bots.builder.permScopeCommunity"
                          : "bots.builder.permScopeMessage",
                )}`,
        }),
    );

    onMount(() => loadBotOwner(client, bot.ownerId));

    const definition = $derived({
        id: bot.id,
        name: bot.name,
        creator: `@${$allUsersStore.get(bot.ownerId)?.username ?? bot.ownerId}`,
        description: bot.definition.description,
        color: swatchFor(bot.id),
        avatarUrl: bot.avatarUrl,
        perms: permissions.perms,
        commands: bot.definition.commands.map((c) => ({
            name: `/${c.name}`,
            about: c.description ?? "",
            needs: commandNeeds(c.permissions, location),
        })),
        // all it asks for on a new install, what it has once installed
        granted: permissionToggles(installed, permissions.perms, {}),
    });

    // the bot rights where it's installed; a guest has none. A user installs a bot in their own
    // direct chats
    const canManage = $derived(
        !$anonUserStore && (location.kind === "direct_chat" || client.canManageBots(location)),
    );

    // the group's or community's name, or "this chat" for the user's direct chat with the bot
    const place = $derived(
        location.kind === "community"
            ? ($selectedCommunitySummaryStore?.name ?? "")
            : location.kind === "direct_chat"
              ? $_("bots.direct.thisChat")
              : $selectedChatSummaryStore?.kind === "group_chat"
                ? $selectedChatSummaryStore.name
                : "",
    );
    // "Install bot" in a direct chat; the library's "Install into group" elsewhere
    const installLabel = $derived(
        location.kind === "direct_chat" ? $_("bots.direct.installBot") : undefined,
    );

    // the dialog stays open and says it failed when these reject
    async function save(choice: DialogInstall) {
        // what it may ask for here: no community permissions outside a community
        const requested = permissionsToGrant(bot.definition, location);
        const flow = new BotInstall(client, bot, location, installed);
        flow.grantedPermissions = grantedFromDialog(choice.granted, requested);
        const outcome = await flow.save();
        if (outcome.kind === "failed") {
            toastStore.showFailureToast(outcome.message);
            throw new Error("not saved");
        }
    }

    // a DM's bot left uninstalled leaves the DM, as the old trees' installer does: it can't take
    // messages (#10721)
    function close() {
        if (location.kind === "direct_chat" && installed === undefined) {
            client.turnDownDirectBot(bot.id);
            // removed from its row in the list, another chat may be open
            if (
                chatIdentifiersEqual($selectedChatIdStore, { kind: "direct_chat", userId: bot.id })
            ) {
                navigate(routeForScope($chatListScopeStore));
            }
        }
        onClose();
    }

    async function remove() {
        if (!(await client.uninstallBot(location, bot.id))) {
            toastStore.showFailureToast(i18nKey("bots.manage.removeFailed"));
            throw new Error("not removed");
        }
    }
</script>

<BotDialog
    bot={definition}
    permissions={permissions.permissions}
    groupName={place}
    {installLabel}
    initialStep={dialog.step}
    installed={installed !== undefined}
    {canManage}
    onInstall={save}
    onRemove={remove}
    onCancel={close}
/>
