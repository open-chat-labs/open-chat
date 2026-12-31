<!-- Signing in again (SignInAgain) in the sign-in dialog, with why it's asked: before resetting a
     forgotten pin, before deleting the account, to confirm linking another sign-in method. -->
<script lang="ts">
    import {
        selectedAuthProviderStore,
        signInOptions,
        type AuthProvider,
        type OpenChat,
    } from "@client";
    import AuthDialog from "@openchat/ui/src/features/components/AuthDialog.svelte";
    import { getContext, onMount } from "svelte";
    import { OPTIONS } from "@src/logic/auth/signInMethods";
    import { AUTH_WALLETS } from "@src/logic/auth/signIn";
    import type { SignInAgain } from "./signInAgain.svelte";

    interface Props {
        flow: SignInAgain;
        // why the user is asked to sign in again
        reason: string;
        // the only way offered, when it has to be the way this session signed in
        only?: AuthProvider;
        onClose: () => void;
    }

    let { flow, reason, only, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    onMount(() => {
        if (only === undefined) flow.loadProviders();
        flow.loadPhrase();
    });

    // the ways to sign in again, the last one used first: `only`, or those linked to the account,
    // when this platform offers them. Otherwise all it does (the client still refuses another
    // account), not none
    const methods = $derived.by(() => {
        if (flow.phrase === "only") return [];
        const platform = {
            webAuthn: "PublicKeyCredential" in window,
            native: client.isNativeApp(),
        };
        const last = selectedAuthProviderStore.value;
        const restrictTo = only === undefined ? [...flow.providers] : [only];
        const offered = signInOptions(restrictTo, platform, last);
        return (offered.length > 0 ? offered : signInOptions([], platform, last)).map(
            (o) => OPTIONS[o],
        );
    });
</script>

{#key flow.attempt}
    <!-- TODO(design): signing in again has no design; the sign-in dialog, with why it's asked -->
    <AuthDialog
        kind="login"
        confirming
        reason={flow.linkFailure ?? reason}
        {methods}
        passkeySignup={false}
        email={flow.lastEmail()}
        wallets={AUTH_WALLETS}
        onMethod={flow.onMethod}
        onRecoveryPhrase={flow.phrase === "none" ? undefined : flow.onRecoveryPhrase}
        onRequestEmailLink={flow.onRequestEmailLink}
        onCancelEmailLink={flow.dispose}
        {onClose} />
{/key}
