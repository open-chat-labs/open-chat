<!-- Welcome back (native design notes §3.1, Welcome Back Options 1a): a pushed page of the ways in,
     14px apart: Sign in with passkey (accent, "Fastest"), Recover account (with the account's recovery
     phrase, RecoverAccount), and Link with existing account; "New to
     OpenChat? Create an account" under them, and "Use the classic interface"
     (ClassicInterface). No Internet Identity or email sign-in in the app; a
     phone's browser also has the website's other methods (#11015, logic/auth/signInWays): the one
     last used first, and the rest behind a last card (OtherWaysScreen). A link whose `?auth=` leaves
     passkeys out has only the ways it names here, and no way on to a sign-up, which makes a passkey:
     someone new signs in and goes on to it.
     A passkey sign-in is the client's (signIn): signed in, the app takes over; a passkey with no account goes on to
     Pick a username; a failure says why. -->
<script lang="ts">
    import Logo from "@openchat/ui/src/lib/components/Logo.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import type { OtherWays } from "@src/logic/auth/otherWays.svelte";
    import { asksFirst, type OtherWay, type SignInWays } from "@src/logic/auth/signInWays";
    import { resumeSignIn } from "@src/logic/auth/signUp";
    import { toastStore } from "@src/stores/toast";
    import { AuthProvider, type OpenChat } from "@client";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import ClassicInterface from "../ClassicInterface.svelte";
    import OtherWayCard from "./OtherWayCard.svelte";
    import OtherWaysStatus from "./OtherWaysStatus.svelte";
    import SignInWay from "./SignInWay.svelte";
    import type { StartStack } from "./startStack.svelte";

    type Props = {
        start: StartStack;
        back: () => void;
        ways: SignInWays;
        /** The website's other methods, in a browser once they've loaded. */
        otherWays: OtherWays | undefined;
    };

    let { start, back, ways, otherWays }: Props = $props();

    const client = getContext<OpenChat>("client");

    let signingIn = $state(false);
    const busy = $derived(signingIn || otherWays?.waiting !== undefined);

    // Internet Identity's and NFID's window opens from this tap; the rest ask something first
    function pickOther(way: OtherWay) {
        if (asksFirst(way)) start.go("other");
        void otherWays?.pick(way);
    }

    async function passkey() {
        if (signingIn) return;
        signingIn = true;
        resumeSignIn();
        client.gaTrack("initiated_signin", "registration", AuthProvider.PASSKEY);
        try {
            const outcome = await client.signIn({ kind: "passkey" });
            switch (outcome.kind) {
                case "needs_account":
                    start.go("sign_up");
                    break;
                case "failed":
                    toastStore.showFailureToast(outcome.reason);
                    break;
                // signed in: the app takes over; a dismissed prompt leaves the choices
            }
        } finally {
            signingIn = false;
        }
    }
</script>

<NativePageHeader title="" onBack={back} />
<div class="body">
    <div class="intro">
        <span class="lockup"><Logo size={24} /><span>OpenChat</span></span>
        <h1>{$_("native.start.welcomeBack.title")}</h1>
        <p>{$_("native.start.welcomeBack.sub")}</p>
    </div>
    <div class="ways">
        {#if ways.first !== undefined}
            {@render other(ways.first)}
        {/if}
        {#if ways.passkey}
            <SignInWay
                label={$_("native.start.welcomeBack.passkey")}
                sub={$_("native.start.welcomeBack.passkeySub")}
                icon="passkey"
                accent
                badge={$_("native.start.welcomeBack.fastest")}
                busy={signingIn}
                disabled={busy}
                onClick={passkey} />
        {/if}
        {#if ways.recoveryPhrase}
            <SignInWay
                label={$_("ui.recoveryPhrase.recover")}
                sub={$_("ui.recoveryPhrase.recoverSub")}
                icon="key"
                disabled={busy}
                onClick={() => start.go("recover")} />
        {/if}
        {#if ways.passkey}
            <SignInWay
                label={$_("native.start.welcomeBack.link")}
                sub={$_("native.start.welcomeBack.linkSub")}
                icon="link"
                disabled={busy}
                onClick={() => start.go("link")} />
            {#if ways.others.length > 0}
                <SignInWay
                    label={$_("loginDialog.showMore")}
                    icon="more"
                    disabled={busy || otherWays === undefined}
                    onClick={() => start.go("other")} />
            {/if}
        {:else}
            {#each ways.others as way (way)}
                {@render other(way)}
            {/each}
        {/if}
        {#if otherWays !== undefined}<OtherWaysStatus ways={otherWays} />{/if}
    </div>
    <ClassicInterface />
</div>
{#if ways.passkey}
    <p class="new">
        {$_("native.start.welcomeBack.newHere")}
        <button type="button" onclick={() => start.go("sign_up")}>
            {$_("native.start.welcomeBack.create")}
        </button>
    </p>
{/if}

{#snippet other(way: OtherWay)}
    <OtherWayCard
        {way}
        busy={otherWays?.waiting === way}
        disabled={busy || otherWays === undefined}
        onClick={() => pickOther(way)} />
{/snippet}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: 28px;
        padding: 20px var(--space-16) var(--space-24);
    }

    .intro {
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: 0 var(--space-6);

        h1 {
            margin: var(--space-14) 0 0;
            font: 800 text-size(32px) / 1.08 var(--font-sans);
            letter-spacing: -0.03em;
        }

        p {
            margin: 0;
            font: var(--weight-medium) text-size(14.5px) / 1.5 var(--font-sans);
            color: var(--ink-3);
        }
    }

    .lockup {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        font: var(--weight-semibold) text-size(17px) / 1 var(--font-sans);
    }

    .ways {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
    }

    .new {
        flex: none;
        margin: 0;
        padding: 0 var(--space-24) calc(var(--bar-end) + var(--space-10));
        text-align: center;
        font: var(--weight-medium) text-size(13px) / 1.45 var(--font-sans);
        color: var(--ink-4);

        button {
            min-height: var(--touch-target);
            padding: 0 var(--space-2);
            border: 0;
            background: none;
            color: var(--accent-bright);
            font: inherit;
            font-weight: var(--weight-bold);
            cursor: pointer;
        }
    }
</style>
