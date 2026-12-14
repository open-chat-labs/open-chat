<script lang="ts">
    import {
        currentUserIdStore,
        iconSize,
        OpenChat,
        shortSignInPrincipal,
        signInLastUsed,
        type LinkedAuthenticationPrincipal,
    } from "@client";
    import { hasOneSignInMethod, recoveryEmailToConfirm } from "@src/logic/auth/recoveryEmail.svelte";
    import { getContext, onMount } from "svelte";
    import { locale } from "svelte-i18n";
    import Account from "svelte-material-icons/Account.svelte";
    import LinkOff from "svelte-material-icons/LinkOff.svelte";
    import Tooltip from "../../../components/tooltip/Tooltip.svelte";
    import { i18nKey } from "../../../i18n/i18n";
    import Button from "../../Button.svelte";
    import HoverIcon from "../../HoverIcon.svelte";
    import Overlay from "../../Overlay.svelte";
    import Translatable from "@shared_components/Translatable.svelte";
    import TruncatedAccount from "../TruncatedAccount.svelte";
    import AddRecoveryEmail from "./AddRecoveryEmail.svelte";
    import AuthProviderLogo from "./AuthProviderLogo.svelte";
    import LinkAccounts from "./LinkAccounts.svelte";
    import LinkAccountsModal from "./LinkAccountsModal.svelte";
    import UnlinkAccounts from "./UnlinkAccounts.svelte";

    const client = getContext<OpenChat>("client");

    let accounts: LinkedAuthenticationPrincipal[] = $state([]);
    let linking = $state(false);
    let addingRecoveryEmail = $state(false);
    let unlinking: LinkedAuthenticationPrincipal | null = $state(null);

    onMount(() => refresh());

    async function refresh() {
        linking = false;
        addingRecoveryEmail = false;
        unlinking = null;
        accounts = await client.getAuthenticationPrincipals();
    }
</script>

{#if linking}
    <Overlay onClose={refresh}>
        <LinkAccountsModal onClose={refresh}>
            <LinkAccounts
                explanations={[i18nKey("identity.linkedAccounts.linkAdvice")]}
                iiPrincipal={undefined}
                linkInternetIdentity={false}
                onProceed={refresh}
                onClose={refresh} />
        </LinkAccountsModal>
    </Overlay>
{/if}

{#if addingRecoveryEmail}
    <AddRecoveryEmail email={recoveryEmailToConfirm($currentUserIdStore)} onClose={refresh} />
{/if}

{#if unlinking != null}
    <Overlay onClose={refresh}>
        <LinkAccountsModal onClose={refresh}>
            <UnlinkAccounts account={unlinking} onClose={refresh} />
        </LinkAccountsModal>
    </Overlay>
{/if}

<div class="accounts">
    {#each accounts as account}
        <div class="account">
            <TruncatedAccount account={shortSignInPrincipal(account.principal)} disableCopy={true}>
                <AuthProviderLogo square provider={account.provider} />
            </TruncatedAccount>
            {#if account.passkeyProvider !== undefined || account.lastUsed !== undefined}
                <div class="details">
                    {#if account.passkeyProvider !== undefined}
                        <div class="provider-name" title={account.passkeyProvider}>
                            {account.passkeyProvider}
                        </div>
                    {/if}
                    {#if account.lastUsed !== undefined}
                        <div class="last-used">
                            <Translatable
                                resourceKey={signInLastUsed(account.lastUsed, $locale ?? "en")} />
                        </div>
                    {/if}
                </div>
            {/if}
            {#if account.isCurrentIdentity}
                <div class="current">
                    <Tooltip position="top" align="end">
                        <Account size={$iconSize} color={"var(--icon-txt)"} />
                        {#snippet popupTemplate()}
                            <Translatable
                                resourceKey={i18nKey("identity.linkedAccounts.currentAccount")} />
                        {/snippet}
                    </Tooltip>
                </div>
            {:else}
                <div class="unlink">
                    <Tooltip position="top" align="end">
                        <HoverIcon onclick={() => (unlinking = account)}>
                            <LinkOff size={$iconSize} color={"var(--icon-txt)"} />
                        </HoverIcon>
                        {#snippet popupTemplate()}
                            <Translatable resourceKey={i18nKey("identity.linkedAccounts.unlink")} />
                        {/snippet}
                    </Tooltip>
                </div>
            {/if}
        </div>
    {/each}
</div>

{#if hasOneSignInMethod(accounts)}
    <p class="one-method">
        <Translatable resourceKey={i18nKey("identity.recoveryEmail.oneMethod")} />
    </p>
    <Button onClick={() => (addingRecoveryEmail = true)}>
        <Translatable resourceKey={i18nKey("identity.recoveryEmail.add")} />
    </Button>
{/if}

<Button secondary={hasOneSignInMethod(accounts)} onClick={() => (linking = true)}>
    <Translatable resourceKey={i18nKey("identity.linkedAccounts.linkAnother")} />
</Button>

<style lang="scss">
    .one-method {
        @include font(book, normal, fs-80);
        color: var(--txt-light);
        margin-bottom: $sp3;
    }

    // one grid for every row, so each row's details start after the longest principal
    .accounts {
        display: grid;
        grid-template-columns: auto minmax(0, 1fr) auto;
        align-items: center;
        gap: $sp3;
        margin-bottom: $sp3;
    }

    .account {
        display: contents;

        .details {
            display: flex;
            flex-direction: column;
            min-width: 0;
        }

        .provider-name,
        .last-used {
            @include font(book, normal, fs-80);
            @include ellipsis();
            color: var(--txt-light);
        }

        .current,
        .unlink {
            // the last column, also in a row with no details, centred under the padded unlink icons
            grid-column: 3;
            justify-self: center;
        }
    }
</style>
