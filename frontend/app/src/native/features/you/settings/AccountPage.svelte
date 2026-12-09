<!-- You → Account (native design notes §3.11): the sign-in methods linked to the account, Report an
     issue (OpenChat's bug report channel, as the old toasts' "report a bug") and Delete account,
     whose steps are a screen of their own (DeleteAccountScreen). The recovery phrase isn't here:
     the backend has none. A recovery email is added here (RecoveryEmailSheet), offered while no
     email is linked, with a notice while there's only one way to sign in. Linking the other
     sign-in methods, and unlinking any, is on the website's profile for now (#10834). -->
<script lang="ts">
    import {
        AuthProvider,
        currentUserIdStore,
        routeForChatIdentifier,
        signInLastUsed,
        type LinkedAuthenticationPrincipal,
        type OpenChat,
    } from "@client";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { hasOneSignInMethod, recoveryEmailToConfirm } from "@src/logic/auth/recoveryEmail.svelte";
    import { navigate } from "@src/utils/navigation";
    import { BUG_REPORT_CHANNEL } from "@src/utils/support";
    import { getContext, onMount } from "svelte";
    import { _, locale } from "svelte-i18n";
    import type { ScreenContext } from "../../app/screens";
    import { signInMethodRows } from "../you.adapter";
    import RecoveryEmailSheet from "./RecoveryEmailSheet.svelte";

    let { context }: { context: ScreenContext } = $props();

    const client = getContext<OpenChat>("client");

    // the identities linked to the account, loaded as the page opens and once another is linked
    let linked = $state<LinkedAuthenticationPrincipal[]>();
    async function load() {
        try {
            linked = await client.getAuthenticationPrincipals();
        } catch (err) {
            console.warn("Unable to load the sign-in methods", err);
            linked ??= [];
        }
    }
    onMount(load);

    // the sheet confirms with this session's passkey, so it's offered to sessions that have one
    const canAddEmail = $derived(
        linked !== undefined &&
            !linked.some((p) => p.provider === AuthProvider.EMAIL) &&
            linked.some((p) => p.isCurrentIdentity && p.provider === AuthProvider.PASSKEY),
    );

    // adding a recovery email: the one typed at sign-up on this phone, if it's still to confirm
    let adding = $state(false);
    let emailToConfirm = $state<string>();
    function addEmail() {
        emailToConfirm = recoveryEmailToConfirm($currentUserIdStore);
        adding = true;
    }

    const methods = $derived(
        signInMethodRows(
            linked ?? [],
            (key) => $_(key),
            (lastUsed) => interpolateNewUi($_, signInLastUsed(lastUsed, $locale ?? "en")),
        ),
    );
</script>

<SettingsGroup
    label={$_("native.you.account.signedInWith")}
    note={$_(
        hasOneSignInMethod(linked)
            ? "identity.recoveryEmail.oneMethod"
            : "native.you.account.methodsNote",
    )}>
    {#if linked === undefined}
        <div class="settings-row method"><span class="label">…</span></div>
    {:else}
        {#each methods as method (method.id)}
            <div class="settings-row method">
                <span class="label">{method.label}</span>
                {#if method.value !== ""}<span class="value">{method.value}</span>{/if}
            </div>
        {/each}
        {#if canAddEmail}
            <SettingsAction
                icon="mail"
                label={$_("identity.recoveryEmail.add")}
                onClick={addEmail} />
        {/if}
    {/if}
</SettingsGroup>

<SettingsGroup>
    <SettingsAction
        icon="warning"
        label={$_("native.you.account.reportIssue")}
        onClick={() => navigate(routeForChatIdentifier("community", BUG_REPORT_CHANNEL))} />
    <SettingsAction
        icon="trash"
        label={$_("danger.deleteAccount")}
        danger
        onClick={() => context.push({ kind: "delete_account" })} />
</SettingsGroup>

<RecoveryEmailSheet
    overlays={context.overlays}
    open={adding}
    email={emailToConfirm}
    onClose={() => (adding = false)}
    onLinked={load} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .method {
        display: flex;
        align-items: center;
        gap: 14px;
        min-height: 60px;
        padding: 10px 16px;
        box-sizing: border-box;
    }

    .label {
        flex: 1;
        min-width: 0;
        font: var(--weight-medium) text-size(15px) / 1.2 var(--font-sans);
        overflow-wrap: anywhere;
    }

    .value {
        flex: none;
        max-width: 50%;
        font: var(--weight-medium) text-size(13px) / 1.2 var(--font-sans);
        color: var(--ink-3);
        text-align: end;
    }
</style>
