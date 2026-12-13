<!-- A bot to install in a group, a community or the user's direct chat with it, or an installed bot's permissions (N7: Add a bot, and
     a bot's ⋯ → Permissions on Bots and webhooks): what it does, and each permission it asks for
     here as a switch, grouped as the web's bot dialog groups them (botPermissions). What's granted
     is exactly what's switched on (grantedFromDialog), saved through BotInstall, as on the web. A
     new bot starts with all it asks for on, an installed one with what it has. -->
<script lang="ts">
    import {
        directChatBotsStore,
        permissionsToGrant,
        selectedChatBotsStore,
        selectedCommunityBotsStore,
        type OpenChat,
    } from "@client";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { BotInstall } from "@src/logic/bots/botInstall.svelte";
    import { botPermissions, grantedFromDialog, grantedKeys } from "@src/logic/bots/botPermissions";
    import { swatchFor } from "@src/logic/swatch";
    import { toastStore } from "@src/stores/toast";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeScreen } from "../../router/locations";
    import type { ScreenProps } from "../app/screens";
    import { sentenceCase } from "./bots.adapter";

    let { screen, context }: ScreenProps<Extract<NativeScreen, { kind: "bot" }>> = $props();

    const client = getContext<OpenChat>("client");
    const bot = untrack(() => screen.bot);
    const location = untrack(() => screen.location);

    // what it has now, if it's installed here, as the screen opened
    const installed = untrack(() =>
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
                sentenceCase(
                    $_(
                        scope === "message"
                            ? `permissions.messagePermissions.${name}`
                            : `permissions.${name}`,
                    ),
                ),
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

    const toggles = $state<Record<string, boolean>>(
        untrack(() =>
            installed !== undefined
                ? grantedKeys(installed)
                : Object.fromEntries(permissions.map((p) => [p.key, true])),
        ),
    );
    let busy = $state(false);

    async function save() {
        busy = true;
        const flow = new BotInstall(client, bot, location, installed);
        flow.grantedPermissions = grantedFromDialog(
            $state.snapshot(toggles),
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
            {#if bot.definition.description}
                <p class="description">{bot.definition.description}</p>
            {/if}
        </div>

        {#each groups as group (group.heading)}
            <section>
                <ListSectionLabel label={group.heading} />
                <SettingsGroup>
                    {#each group.items as p (p.key)}
                        <SettingsSwitch
                            label={p.label}
                            on={toggles[p.key] ?? false}
                            onChange={(on) => (toggles[p.key] = on)}
                        />
                    {/each}
                </SettingsGroup>
            </section>
        {:else}
            <p class="note">{$_("bots.add.noPermissions")}</p>
        {/each}
    </div>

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

    .description {
        margin: 0;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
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

    .footer {
        flex: none;
        padding: 12px var(--space-16) var(--bar-end);
    }
</style>
