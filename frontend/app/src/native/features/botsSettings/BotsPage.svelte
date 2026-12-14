<!-- Manage → Bots and webhooks (native plan 11; the prototype's page), for a group or channel
     (`chat`) or a community: its installed bots (a channel's are its community's), each with what
     it may do and a ⋯ with Permissions and Remove bot (gone at once, with Undo), and Add a bot; then
     a group's or channel's webhooks, each with its URL and a copy button, opening to edit, and Add
     webhook, under the line on keeping the URL private. A community has no webhooks. Changing bots
     needs the bot rights there (canManageBots), webhooks the group's (canRegisterWebhook). The
     client holds a chat's bots and webhooks only while it's selected (a channel's bots while its
     community is): until then the page says to open it, rather than show another's. While their
     details load, a spinner shows in place of a list, or an error with Retry if they didn't
     (botsPageState). -->
<script lang="ts">
    import {
        botState,
        chatIdentifiersEqual,
        hydrateBots,
        selectedChatBotsStore,
        selectedChatDetailsFailedStore,
        selectedChatWebhooksStore,
        selectedCommunityBotsStore,
        selectedCommunityDetailsFailedStore,
        selectedServerChatStore,
        selectedServerCommunityStore,
        type BotInstallationLocation,
        type MultiUserChat,
        type OpenChat,
    } from "@client";
    import { copyText } from "@openchat/ui/src/lib/clipboard";
    import ListSectionLabel from "@openchat/ui/src/lib/components/ListSectionLabel.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import AnchoredMenu from "@openchat/ui/src/native/AnchoredMenu.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import type { NativeMenuItem } from "@openchat/ui/src/native/types";
    import { swatchFor } from "@src/logic/swatch";
    import { AVATAR_GRADIENTS } from "@openchat/ui/src/lib/components/Avatar.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../app/screens";
    import DetailsFailed from "../communitySettings/DetailsFailed.svelte";
    import { detailsState } from "../communitySettings/communitySettings.adapter";
    import {
        botRows,
        botsPageState,
        removeBotKey,
        removeBotWithUndo,
        sentenceCase,
        webhookRows,
        webhookUrls as urls,
        type BotRow,
    } from "./bots.adapter";

    type Props = {
        title: string;
        /** A group or channel; none for a community's page. */
        chat?: MultiUserChat;
        /** Where its bots are installed: the group, or the community (a channel's too). */
        location: BotInstallationLocation;
        /** Whether the client holds its bots: the group, or the community, is selected. */
        botsHere: boolean;
        /** Whether the client holds the group's or channel's webhooks: it's selected. */
        webhooksHere: boolean;
        context: ScreenContext;
    };

    let { title, chat, location, botsHere, webhooksHere, context }: Props = $props();

    const client = getContext<OpenChat>("client");

    const granted = $derived(
        location.kind === "community" ? $selectedCommunityBotsStore : $selectedChatBotsStore,
    );
    const installed = $derived(hydrateBots(granted, botState.externalBots));
    const lists = $derived(
        botsPageState(
            location.kind === "community"
                ? detailsState(
                      botsHere,
                      $selectedServerCommunityStore?.communityId.communityId ===
                          location.communityId,
                      $selectedCommunityDetailsFailedStore,
                  )
                : undefined,
            chat === undefined
                ? undefined
                : detailsState(
                      webhooksHere,
                      chatIdentifiersEqual($selectedServerChatStore?.chatId, chat.id),
                      $selectedChatDetailsFailedStore,
                  ),
            granted.size === 0 || botState.externalBots.size > 0,
        ),
    );
    const bots = $derived(
        botRows(
            installed,
            (scope, name) =>
                sentenceCase(
                    $_(
                        scope === "message"
                            ? `permissions.messagePermissions.${name}`
                            : `permissions.${name}`,
                    ),
                ),
            (id) => context.removals.has(removeBotKey(location, id)),
        ),
    );
    const canManageBots = $derived(botsHere && client.canManageBots(location));

    const webhooks = $derived(
        chat === undefined || !webhooksHere ? [] : webhookRows($selectedChatWebhooksStore.values()),
    );
    const canManageWebhooks = $derived(
        chat !== undefined && webhooksHere && client.canRegisterWebhook(chat.id),
    );

    // each webhook's URL holds its secret, which only the chat hands out: fetched once, and kept
    // up to date by the webhook's screen (webhookUrls)
    $effect(() => {
        if (chat === undefined || !canManageWebhooks) return;
        const chatId = chat.id;
        for (const hook of webhooks) {
            if (urls.has(hook.id)) continue;
            urls.set(hook.id, "");
            void client.getWebhook(chatId, hook.id).then((secret) => {
                if (secret === undefined) return;
                urls.set(hook.id, client.webhookUrl({ id: hook.id, secret }, chatId) ?? "");
            });
        }
    });

    // ---- a bot's ⋯

    let menuFor = $state<BotRow | undefined>();
    let menuAnchor = $state<HTMLElement | null>(null);
    const menuItems = $derived<NativeMenuItem[]>([
        { id: "permissions", label: $_("native.botsSettings.permissions"), icon: "shield" },
        {
            id: "remove",
            label: $_("bots.manage.remove"),
            icon: "trash",
            danger: true,
            separator: true,
        },
    ]);

    function openMenu(row: BotRow, anchor: HTMLElement) {
        menuFor = row;
        menuAnchor = anchor;
    }

    function onMenu(id: string) {
        const row = menuFor;
        menuAnchor = null;
        if (row === undefined) return;
        if (id === "permissions") {
            const bot = installed.find((b) => b.id === row.id);
            if (bot !== undefined) context.push({ kind: "bot", location, bot });
        } else if (id === "remove") {
            removeBotWithUndo(
                client,
                context,
                location,
                row.id,
                $_("native.botsSettings.removed", { values: { name: row.name } }),
            );
        }
    }

    async function copy(hookId: string) {
        const url = urls.get(hookId);
        if (url && (await copyText(url))) context.toast($_("native.botsSettings.urlCopied"));
    }
</script>

{#snippet loading()}
    <div class="loading"><Spinner /></div>
{/snippet}

<div class="page">
    <NativePageHeader {title} onBack={context.back} />

    <div class="body">
        <section>
            <ListSectionLabel label={$_("native.botsSettings.bots")} />
            {#if lists.bots === "not_selected"}
                <p class="help">
                    {$_(
                        chat === undefined
                            ? "native.botsSettings.openCommunity"
                            : "native.botsSettings.openChat",
                    )}
                </p>
            {:else if lists.bots === "failed"}
                <DetailsFailed
                    onRetry={() =>
                        location.kind === "community"
                            ? client.retryCommunityDetails()
                            : client.retryChatDetails()}
                />
            {:else if lists.bots === "loading"}
                {@render loading()}
            {:else}
                <SettingsGroup>
                    {#each bots as row (row.id)}
                        <div class="settings-row row">
                            {#if row.avatarUrl}
                                <img class="avatar" src={row.avatarUrl} alt="" />
                            {:else}
                                <span
                                    class="avatar tile"
                                    style:background={AVATAR_GRADIENTS[swatchFor(row.id)]}
                                    aria-hidden="true"><span class="bot-icon"></span></span
                                >
                            {/if}
                            <span class="text">
                                <span class="name">{row.name}</span>
                                {#if row.can !== ""}<span class="sub">{row.can}</span>{/if}
                            </span>
                            {#if canManageBots}
                                <button
                                    type="button"
                                    class="more"
                                    aria-label={$_("native.botsSettings.botOptions", {
                                        values: { name: row.name },
                                    })}
                                    aria-haspopup="menu"
                                    onclick={(e) => openMenu(row, e.currentTarget)}
                                >
                                    <span class="more-icon" aria-hidden="true"></span>
                                </button>
                            {/if}
                        </div>
                    {:else}
                        <p class="none">{$_("native.botsSettings.noBots")}</p>
                    {/each}
                    {#if canManageBots}
                        <button
                            type="button"
                            class="settings-row row add"
                            onclick={() => context.push({ kind: "bot_add", location })}
                        >
                            <span class="add-icon" aria-hidden="true"></span>
                            <span class="name">{$_("native.botsSettings.addBot")}</span>
                        </button>
                    {/if}
                </SettingsGroup>
            {/if}
        </section>

        {#if chat !== undefined && canManageWebhooks && lists.webhooks !== undefined}
            {@const chatId = chat.id}
            <section>
                <ListSectionLabel label={$_("bots.member.webhooks")} />
                {#if lists.webhooks === "failed"}
                    <DetailsFailed onRetry={() => client.retryChatDetails()} />
                {:else if lists.webhooks === "loading"}
                    {@render loading()}
                {:else}
                    <SettingsGroup>
                        {#each webhooks as hook (hook.id)}
                            <div class="settings-row row">
                                <button
                                    type="button"
                                    class="open"
                                    onclick={() =>
                                        context.push({ kind: "webhook", chatId, webhookId: hook.id })}
                                >
                                    <span class="text">
                                        <span class="name">{hook.name}</span>
                                        <span class="sub url">{urls.get(hook.id) || "…"}</span>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    class="more"
                                    aria-label={$_("native.botsSettings.copyUrl", {
                                        values: { name: hook.name },
                                    })}
                                    disabled={!urls.get(hook.id)}
                                    onclick={() => copy(hook.id)}
                                >
                                    <span class="copy-icon" aria-hidden="true"></span>
                                </button>
                            </div>
                        {:else}
                            <p class="none">{$_("native.botsSettings.noWebhooks")}</p>
                        {/each}
                        <button
                            type="button"
                            class="settings-row row add"
                            onclick={() =>
                                context.push({ kind: "webhook", chatId, webhookId: undefined })}
                        >
                            <span class="add-icon" aria-hidden="true"></span>
                            <span class="name">{$_("native.botsSettings.addWebhook")}</span>
                        </button>
                    </SettingsGroup>
                    <p class="help">
                        {$_(
                            chat.kind === "channel"
                                ? "native.botsSettings.webhooksHelpChannel"
                                : "native.botsSettings.webhooksHelpGroup",
                        )}
                    </p>
                {/if}
            </section>
        {/if}
    </div>
</div>

<AnchoredMenu
    anchor={menuAnchor}
    items={menuItems}
    label={menuFor === undefined
        ? ""
        : $_("native.botsSettings.botOptions", { values: { name: menuFor.name } })}
    onSelect={onMenu}
    onClose={() => (menuAnchor = null)}
/>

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
        padding: 8px var(--space-16) var(--scroll-end);
    }

    section {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .row {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 56px;
        padding: 8px var(--space-4) 8px var(--space-16);
        box-sizing: border-box;
        border: 0;
        background: none;
        color: var(--ink);
        text-align: start;

        &.add {
            padding-inline-end: var(--space-16);
            cursor: pointer;
            -webkit-tap-highlight-color: transparent;

            &:active {
                background: var(--overlay-1);
            }

            .name {
                color: var(--accent-bright);
            }
        }
    }

    .avatar {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 12px;
        object-fit: cover;
    }

    .tile {
        @include flex-center;
    }

    .bot-icon {
        @include icon(bot, 20px, #fff);
    }

    .open {
        all: unset;
        flex: 1;
        min-width: 0;
        display: flex;
        align-self: stretch;
        align-items: center;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .name {
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    .sub {
        font: var(--weight-medium) text-size(12.5px) / 1.3 var(--font-sans);
        color: var(--ink-4);
        @include truncate;
    }

    .url {
        font-family: var(--font-mono);
    }

    .more {
        all: unset;
        flex: none;
        width: 44px;
        height: 44px;
        @include flex-center;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:disabled {
            opacity: 0.4;
            cursor: default;
        }
    }

    .more-icon {
        @include icon(more, 20px, var(--ink-3));
    }

    .copy-icon {
        @include icon(copy, 18px, var(--ink-3));
    }

    .add-icon {
        flex: none;
        width: 40px;
        height: 40px;
        border-radius: 12px;
        background: var(--accent-soft);
        @include flex-center;

        &::before {
            content: "";
            @include icon(plus, 18px, var(--accent-bright));
        }
    }

    .loading {
        display: flex;
        justify-content: center;
        padding: 28px 0;
    }

    .none {
        margin: 0;
        padding: 16px;
        font: var(--weight-regular) text-size(13.5px) / 1.5 var(--font-sans);
        color: var(--ink-4);
    }

    .help {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(12.5px) / 1.45 var(--font-sans);
        color: var(--ink-4);
        text-wrap: pretty;
    }
</style>
