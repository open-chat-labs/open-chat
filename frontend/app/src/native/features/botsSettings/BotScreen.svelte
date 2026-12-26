<!-- A bot to install in a group, a community or the user's direct chat with it, or an installed bot's permissions (N7: Add a bot, and
     a bot's ⋯ → Permissions on Bots and webhooks): what it does, and each permission it asks for
     here as a switch, grouped as the web's bot dialog groups them (botPermissions). What's granted
     is exactly what's switched on (grantedFromDialog), saved through BotInstall, as on the web. A
     new bot starts with all it asks for on, an installed one with what it has. It's also the bot's
     profile, from its name on a message, so it lists the bot's commands, and someone without the
     bot rights sees what it may do and no switches. As a permission is switched off, the commands
     that need it are struck through, with a note naming them (the design's BotDialog). -->
<script lang="ts">
    import {
        allUsersStore,
        directChatBotsStore,
        permissionsToGrant,
        selectedChatBotsStore,
        selectedChatDetailsFailedStore,
        selectedChatSummaryStore,
        selectedCommunityBotsStore,
        selectedCommunityDetailsFailedStore,
        selectedCommunitySummaryStore,
        selectedServerChatStore,
        selectedServerCommunityStore,
        type OpenChat,
    } from "@client";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import Translate from "@openchat/ui/src/lib/components/Translate.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { BotInstall } from "@src/logic/bots/botInstall.svelte";
    import { botHere, BotOffers } from "@src/logic/bots/botOffer";
    import { loadBotOwner } from "@src/logic/bots/botOwner";
    import {
        botPermissions,
        commandRuns,
        grantedFromDialog,
        grantedPermissionLabels,
        permissionToggles,
        type BotPermissionLabels,
    } from "@src/logic/bots/botPermissions";
    import { swatchFor } from "@src/logic/swatch";
    import { toastStore } from "@src/stores/toast";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import DetailsFailed from "../communitySettings/DetailsFailed.svelte";
    import { sentenceCase } from "./bots.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "bot" }>> = $props();

    const client = getContext<OpenChat>("client");
    const bot = untrack(() => screen.bot);
    const location = untrack(() => screen.location);

    // what it has now, if it's installed here, and what the screen offers: opened from a message,
    // that can load after the screen, which offers nothing until then
    const here = $derived(
        botHere(
            bot.id,
            location,
            {
                heldFor: $selectedServerChatStore?.chatId,
                failed: $selectedChatDetailsFailedStore,
                bots: $selectedChatBotsStore,
            },
            {
                heldFor: $selectedServerCommunityStore?.communityId,
                failed: $selectedCommunityDetailsFailedStore,
                bots: $selectedCommunityBotsStore,
            },
            $directChatBotsStore,
        ),
    );
    let busy = $state(false);
    const offers = new BotOffers();
    const offer = $derived(offers.update(here, busy));
    const installed = $derived(offer.kind === "review" ? offer.granted : undefined);
    const offered = $derived(offer.kind === "install" || offer.kind === "review");

    // who made it, loaded if they aren't held; nothing shows until then
    const owner = $derived($allUsersStore.get(bot.ownerId)?.username);
    onMount(() => loadBotOwner(client, bot.ownerId));

    const canManage = $derived(location.kind === "direct_chat" || client.canManageBots(location));

    const permissionLabel: BotPermissionLabels["permission"] = $derived(
        (scope, name) =>
            sentenceCase(
                $_(
                    scope === "message"
                        ? `permissions.messagePermissions.${name}`
                        : `permissions.${name}`,
                ),
            ),
    );
    const permissions = $derived(
        botPermissions(bot.definition, location, {
            permission: permissionLabel,
            group: (use, scope) =>
                `${$_(use === "command" ? "bots.builder.commandPermissionsLabel" : "bots.builder.autonomousPermissionsLabel")} · ${$_(
                    scope === "chat"
                        ? "bots.builder.permScopeChat"
                        : scope === "community"
                          ? "bots.builder.permScopeCommunity"
                          : "bots.builder.permScopeMessage",
                )}`,
        }).permissions,
    );
    // the permissions under their headings, in the order they're listed
    const groups = $derived(
        permissions.reduce(
            (all, p) => {
                const last = all[all.length - 1];
                if (last?.heading === p.group) last.items.push(p);
                else all.push({ heading: p.group, items: [p] });
                return all;
            },
            [] as { heading: string; items: typeof permissions }[],
        ),
    );

    // as the web's dialog: without the bot rights, only the commands it can run here
    const commands = $derived(
        bot.definition.commands
            .map((c) => ({ ...c, blocked: !commandRuns(c.permissions, location, toggles) }))
            .filter((c) => canManage || installed === undefined || !c.blocked),
    );
    const blocked = $derived(commands.filter((c) => c.blocked));
    const place = $derived(
        location.kind === "community"
            ? ($selectedCommunitySummaryStore?.name ?? "")
            : location.kind === "direct_chat"
              ? $_("bots.direct.thisChat")
              : $selectedChatSummaryStore?.kind === "group_chat"
                ? $selectedChatSummaryStore.name
                : "",
    );

    const changed = $state<Record<string, boolean>>({});
    const toggles = $derived(
        permissionToggles(
            installed,
            permissions.map((p) => p.key),
            changed,
        ),
    );

    async function save() {
        if (!offered) return;
        busy = true;
        const flow = new BotInstall(client, bot, location, installed);
        flow.grantedPermissions = grantedFromDialog(
            toggles,
            permissionsToGrant(bot.definition, location),
        );
        const outcome = await flow.save();
        busy = false;
        if (outcome.kind === "failed") {
            toastStore.showFailureToast(outcome.message);
            return;
        }
        context.toast(
            $_(
                outcome.kind === "installed"
                    ? "native.botsSettings.installed"
                    : "native.botsSettings.updated",
                { values: { name: bot.name } },
            ),
        );
        context.back?.();
    }
</script>

<div class="page">
    <NativePageHeader title={bot.name} onBack={context.back} />

    <div class="body">
        <div class="about">
            {#if bot.avatarUrl}
                <img class="avatar" src={bot.avatarUrl} alt="" />
            {:else}
                <span
                    class="avatar tile"
                    style:background={AVATAR_GRADIENTS[swatchFor(bot.id)]}
                    aria-hidden="true"><span class="bot-icon"></span></span
                >
            {/if}
            {#if owner !== undefined}
                <p class="byline">
                    <Translate key="ui.botDialog.createdBy">
                        {#snippet creator()}<span class="creator">@{owner}</span>{/snippet}
                    </Translate>
                </p>
            {/if}
            {#if bot.definition.description}
                <p class="description">{bot.definition.description}</p>
            {/if}
        </div>

        {#if commands.length > 0}
            <SettingsGroup label={$_("bots.builder.commandsLabel")}>
                {#each commands as command (command.name)}
                    <div class="settings-row command">
                        <span class="command-name" class:blocked={command.blocked}
                            >/{command.name}</span
                        >
                        {#if command.description}
                            <span class="command-about">{command.description}</span>
                        {/if}
                    </div>
                {/each}
            </SettingsGroup>
        {/if}

        {#if offer.kind === "loading"}
            <div class="loading"><Spinner /></div>
        {:else if offer.kind === "failed"}
            <!-- the backend gives a group's details to its members only, so a preview has no Retry -->
            {#if location.kind !== "group_chat" || !client.isPreviewing(location)}
                <DetailsFailed
                    onRetry={() =>
                        location.kind === "community"
                            ? client.retryCommunityDetails()
                            : client.retryChatDetails()}
                />
            {/if}
        {:else if offer.kind === "removed"}
            <p class="note">
                {$_("ui.botDialog.noLongerInstalled", { values: { name: bot.name, group: place } })}
            </p>
        {:else if !canManage}
            {#if installed !== undefined}
                <section>
                    <ListSectionLabel label={$_("native.botsSettings.permissions")} />
                    <p class="note">
                        {grantedPermissionLabels(installed, permissionLabel).join(" · ") ||
                            $_("bots.add.noPermissions")}
                    </p>
                </section>
            {/if}
            <p class="note">
                {$_(
                    installed === undefined
                        ? "ui.botDialog.footnoteViewOnlyNotInstalled"
                        : "ui.botDialog.footnoteViewOnly",
                    { values: { name: bot.name, group: place } },
                )}
            </p>
        {:else}
            {#each groups as group (group.heading)}
                <section>
                    <ListSectionLabel label={group.heading} />
                    <SettingsGroup>
                        {#each group.items as p (p.key)}
                            <SettingsSwitch
                                label={p.label}
                                on={toggles[p.key] ?? false}
                                onChange={(on) => (changed[p.key] = on)}
                            />
                        {/each}
                    </SettingsGroup>
                </section>
            {:else}
                <p class="note">{$_("bots.add.noPermissions")}</p>
            {/each}
            {#if blocked.length > 0}
                <div class="blocked-note">
                    <span class="blocked-title"
                        ><span class="blocked-icon"></span>{$_("ui.botDialog.blockedTitle", {
                            values: { count: blocked.length },
                        })}</span
                    >
                    <span class="blocked-body"
                        >{$_("ui.botDialog.blockedBody", {
                            values: {
                                count: blocked.length,
                                commands: blocked.map((c) => `/${c.name}`).join(", "),
                            },
                        })}</span
                    >
                </div>
            {/if}
        {/if}
    </div>

    {#if canManage && offered}
        <div class="footer">
            <Button
                label={$_(installed === undefined ? "bots.add.install" : "bots.edit.updateBot")}
                size="lg"
                fullWidth
                {busy}
                disabled={busy}
                onClick={save}
            />
        </div>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .page {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: 20px;
        padding: 8px var(--space-16) var(--space-16);
    }

    .about {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        padding-top: 8px;
        text-align: center;
    }

    .avatar {
        width: 64px;
        height: 64px;
        border-radius: 18px;
        object-fit: cover;
    }

    .tile {
        @include flex-center;
    }

    .bot-icon {
        @include icon(bot, 30px, #fff);
    }

    .byline {
        margin: 0;
        font: var(--weight-regular) text-size(13.5px) / 1.3 var(--font-sans);
        color: var(--ink-4);
    }

    .creator {
        color: var(--accent);
    }

    .description {
        margin: 0;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .command {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 12px var(--space-16);
    }

    .command-name {
        font: var(--weight-semibold) text-size(15px) / 1.35 var(--font-sans);
        color: var(--ink-1);

        &.blocked {
            color: var(--ink-4);
            text-decoration: line-through;
        }
    }

    .command-about {
        font: var(--weight-regular) text-size(13px) / 1.4 var(--font-sans);
        color: var(--ink-3);
    }

    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .note {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }

    .loading {
        display: flex;
        justify-content: center;
        padding: 24px 0;
    }

    .blocked-note {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 14px var(--space-16);
        border-radius: 16px;
        background: var(--status-chit-soft);
        box-shadow: inset 0 0 0 1px var(--status-chit);
    }

    .blocked-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font: var(--weight-semibold) text-size(15px) / 1.25 var(--font-sans);
        color: var(--ink-1);
    }

    .blocked-icon {
        @include icon(warning, 16px, var(--status-chit));
    }

    .blocked-body {
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-2);
        text-wrap: pretty;
    }

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
