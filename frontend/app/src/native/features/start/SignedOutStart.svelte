<!-- The signed-out start (native design notes §3.1): Welcome, and the screens pushed from it (Pick a
     username, Welcome back, Link to your account), on their own small stack (startStack.svelte.ts),
     with the tabs' push motion: going deeper the new screen slides in from the inline end and the
     one under it moves out to the other side (.34s), Back reverses it, quicker (.24s: motion.ts's
     PUSH_MS and POP_MS), and Welcome first shows without motion. Android's system back goes
     through it too (shell/back.ts). In a phone's browser it has the website's other sign-in methods
     too (#11015), whose code loads as Welcome back opens; the apps never load it. -->
<script lang="ts">
    import { querystringStore, selectedAuthProviderStore, type OpenChat } from "@client";
    import type { OtherWays } from "@src/logic/auth/otherWays.svelte";
    import { signInWays } from "@src/logic/auth/signInWays";
    import { i18nKey } from "@src/i18n/i18n";
    import { toastStore } from "@src/stores/toast";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { Overlays } from "../../shell/overlays.svelte";
    import { popOut, pushIn } from "../../shell/motion";
    import LinkAccount from "./LinkAccount.svelte";
    import RecoverAccount from "./RecoverAccount.svelte";
    import SignUp from "./SignUp.svelte";
    import type OtherWaysScreen from "./OtherWaysScreen.svelte";
    import type { StartStack } from "./startStack.svelte";
    import Welcome from "./Welcome.svelte";
    import WelcomeBack from "./WelcomeBack.svelte";

    type Props = {
        start: StartStack;
        /** Where the start's sheets register, so Android's back closes them first. */
        overlays: Overlays;
    };

    let { start, overlays }: Props = $props();

    const client = getContext<OpenChat>("client");
    const back = () => start.back();

    // the method last used, read as Welcome shows rather than live: starting one mustn't move the cards
    let last = $state(selectedAuthProviderStore.value);
    const ways = $derived(
        signInWays({
            native: client.isNativeApp(),
            webAuthn: "PublicKeyCredential" in window,
            restrictTo: $querystringStore.getAll("auth"),
            last,
        }),
    );

    // the other methods and their screen, in a browser
    let other = $state.raw<{ ways: OtherWays; Screen: typeof OtherWaysScreen }>();
    let loading = false;
    async function loadOther() {
        if (client.isNativeApp() || other !== undefined || loading) return;
        loading = true;
        try {
            const [{ OtherWays }, { default: Screen }] = await Promise.all([
                import("@src/logic/auth/otherWays.svelte"),
                import("./OtherWaysScreen.svelte"),
            ]);
            other = {
                ways: new OtherWays(
                    client,
                    (key) => $_(key),
                    // with an account, the app takes over
                    (outcome) => {
                        if (outcome === "registering") start.go("sign_up");
                    },
                ),
                Screen,
            };
        } catch (err) {
            console.warn("Couldn't load the other ways to sign in", err);
            toastStore.showFailureToast(i18nKey("unexpectedError"));
        } finally {
            loading = false;
        }
    }

    $effect(() => {
        const top = start.top;
        untrack(() => {
            if (top === "welcome_back") void loadOther();
            if (top === "welcome") last = selectedAuthProviderStore.value;
            // Back, or on to another way in: a sign-in still going on is given up
            if (top !== "other") other?.ways.leave();
        });
    });
    onDestroy(() => other?.ways.leave());
</script>

<div class="start" data-fills-window class:popping={start.change === "pop"}>
    {#each start.steps as step, i (step)}
        {@const below = i < start.steps.length - 1}
        <section
            class="screen"
            class:below
            inert={below}
            in:pushIn={{ play: () => start.change !== "pop" && start.change !== "none" }}
            out:popOut={{ play: () => start.change === "pop" }}>
            {#if step === "welcome"}
                <Welcome
                    {start}
                    {overlays}
                    createAccount={ways.passkey ? "sign_up" : "welcome_back"} />
            {:else if step === "welcome_back"}
                <WelcomeBack {start} {back} {ways} otherWays={other?.ways} />
            {:else if step === "sign_up"}
                <SignUp {back} {overlays} />
            {:else if step === "recover"}
                <RecoverAccount {back} />
            {:else if step === "other"}
                {#if other !== undefined}
                    <other.Screen offered={ways} ways={other.ways} {overlays} {back} />
                {/if}
            {:else}
                <LinkAccount {back} />
            {/if}
        </section>
    {/each}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .start {
        position: fixed;
        inset: 0;
        overflow: hidden;
        background: var(--surface-0);
        color: var(--ink);
        font-family: var(--font-sans);
    }

    .screen {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        background: var(--surface-0);
        box-shadow: var(--shadow-push);
        transition: transform 0.34s var(--ease-out);

        &:first-child {
            box-shadow: none;
        }

        // the one under coming back as Back slides the top one off, with it (motion.ts's POP_MS)
        .popping & {
            transition-duration: 0.24s;
        }

        &.below {
            transform: translateX(-28%);
            box-shadow: none;

            :global([dir="rtl"]) & {
                transform: translateX(28%);
            }
        }
    }

    @include reduced-motion {
        .screen {
            transition: none;
        }
    }
</style>
