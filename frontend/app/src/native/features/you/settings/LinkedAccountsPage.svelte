<!-- You → Linked accounts: the user's Telegram and Discord accounts, whose messages through
     OpenChat's bridges show as theirs, as the old trees' linked accounts (utils/bridgedAccounts): a
     row per platform, with the account linked there and Unlink, or Link, or "Coming soon" where
     the build has no bridge for it. Linking goes to the platform's bridge, in the browser from the
     apps; the list loads again as the app comes back. -->
<script lang="ts">
    import {
        BRIDGE_PLATFORM_NAMES,
        bridgedAuthorName,
        bridgedUserId,
        bridgedUserKey,
        type BridgedUserSummary,
        type BridgePlatform,
        type OpenChat,
    } from "@client";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import {
        BRIDGE_PLATFORM_ICONS,
        bridgedAccountRows,
        linkBridgedAccount,
    } from "@src/utils/bridgedAccounts";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import type { ScreenContext } from "../../app/screens";

    let { context }: { context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");

    // unset until they've loaded, so no platform is offered before then
    let accounts = $state<BridgedUserSummary[]>();
    let busy = $state(false);
    const rows = $derived(bridgedAccountRows(accounts));

    onMount(refresh);

    // also as the window gets the focus back: the user links an account in another app
    function refresh() {
        client
            .getLinkedBridgedUsers()
            .then((linked) => (accounts = linked))
            // linking is offered even if they couldn't be loaded
            .catch(() => (accounts ??= []));
    }

    async function link(platform: BridgePlatform) {
        if (busy) return;
        busy = true;
        const sent = await linkBridgedAccount(client, platform).finally(() => (busy = false));
        if (!sent) {
            context.toast(
                $_("bridgedAccounts.linkFailed", {
                    values: { platform: BRIDGE_PLATFORM_NAMES[platform] },
                }),
            );
        }
    }

    async function unlink(account: BridgedUserSummary) {
        if (busy) return;
        busy = true;
        const id = bridgedUserId(account.user);
        const resp = await client
            .unlinkBridgedUser(id)
            .catch(() => undefined)
            .finally(() => (busy = false));
        if (resp?.kind === "success") {
            accounts = accounts?.filter(
                (a) => bridgedUserKey(bridgedUserId(a.user)) !== bridgedUserKey(id),
            );
        } else {
            context.toast($_("bridgedAccounts.unlinkFailed"));
        }
    }
</script>

<svelte:window onfocus={refresh} />

<SettingsGroup note={$_("bridgedAccounts.info")}>
    {#each rows as row (row.platform)}
        {@const name = BRIDGE_PLATFORM_NAMES[row.platform]}
        {#if row.kind === "linked"}
            <div class="settings-row account">
                <img class="logo" src={BRIDGE_PLATFORM_ICONS[row.platform]} alt={name} />
                <span class="name">{bridgedAuthorName(row.account)}</span>
                <button
                    type="button"
                    class="unlink"
                    aria-label={`${$_("bridgedAccounts.unlink")} ${name}`}
                    disabled={busy}
                    onclick={() => unlink(row.account)}>
                    {$_("bridgedAccounts.unlink")}
                </button>
            </div>
        {:else if row.kind === "linkable"}
            <SettingsAction
                icon="link"
                label={$_("bridgedAccounts.link", { values: { platform: name } })}
                onClick={() => void link(row.platform)} />
        {:else}
            <SettingsLink
                readOnly
                label={name}
                value={row.kind === "unavailable" ? $_("bridgedAccounts.comingSoon") : "…"}
                quiet
                onClick={() => {}} />
        {/if}
    {/each}
</SettingsGroup>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .account {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 60px;
        padding: 10px 16px;
        box-sizing: border-box;
    }

    .logo {
        flex: none;
        width: 24px;
        height: 24px;
    }

    .name {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }

    // as Account's Unlink
    .unlink {
        flex: none;
        min-height: var(--touch-target);
        padding: 0 4px;
        border: 0;
        background: none;
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        color: var(--status-danger);
        cursor: pointer;

        &:disabled {
            opacity: 0.45;
            cursor: default;
        }

        &:focus-visible {
            @include focus-ring;
        }
    }
</style>
