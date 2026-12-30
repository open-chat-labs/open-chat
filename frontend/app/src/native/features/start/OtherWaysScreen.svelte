<!-- The website's other ways to sign in, in a phone's browser (#11015): pushed from Welcome back, on
     the shared steps (logic/auth/otherWays). The methods, then what one asks for: which wallet, or the
     address to email a link to and the code for the page it opens. Back goes to the methods first.
     The apps never load this screen.
     TODO(design): the native design has no screen for these; it's Welcome back's cards and the kit's
     field and buttons. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { emailSendable, type OtherWays } from "@src/logic/auth/otherWays.svelte";
    import type { SignInWays } from "@src/logic/auth/signInWays";
    import { untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";
    import OtherWayCard from "./OtherWayCard.svelte";
    import OtherWaysStatus from "./OtherWaysStatus.svelte";
    import SignInWay from "./SignInWay.svelte";
    import { walletChainName } from "./start.adapter";

    type Props = {
        offered: SignInWays;
        ways: OtherWays;
        overlays: Overlays;
        back: () => void;
    };

    let { offered, ways, overlays, back }: Props = $props();

    const step = $derived(ways.step);
    const list = $derived([...(offered.first === undefined ? [] : [offered.first]), ...offered.others]);
    const busy = $derived(ways.waiting !== undefined);

    // the browser's back, and Android's, as the header's
    useOverlay(
        untrack(() => overlays),
        () => step.kind !== "choose",
        () => ways.back(),
    );
</script>

<NativePageHeader title="" onBack={() => (step.kind === "choose" ? back() : ways.back())} />
<div class="body">
    {#if step.kind === "choose"}
        <h1>{$_("ui.authDialog.signInTitle")}</h1>
        {#each list as way (way)}
            <OtherWayCard
                {way}
                busy={ways.waiting === way}
                disabled={busy}
                onClick={() => void ways.pick(way)} />
        {/each}
    {:else if step.kind === "wallets"}
        <h1>
            {$_("ui.authDialog.chooseWallet", { values: { name: walletChainName(step.chain) } })}
        </h1>
        {#each step.wallets as wallet (wallet.id)}
            <SignInWay
                label={wallet.name}
                icon={step.chain}
                image={wallet.icon}
                busy={ways.wallet === wallet.id}
                disabled={busy}
                onClick={() => void ways.pickWallet(wallet.id)} />
        {/each}
    {:else if step.kind === "email"}
        <h1>{$_("ui.authDialog.emailPlaceholder")}</h1>
        <form
            onsubmit={(e) => {
                e.preventDefault();
                void ways.sendLink();
            }}>
            <input
                type="email"
                inputmode="email"
                value={ways.address}
                oninput={(e) => (ways.address = e.currentTarget.value)}
                placeholder={$_("native.you.account.emailPlaceholder")}
                aria-label={$_("ui.authDialog.emailAddress")}
                autocomplete="email"
                autocapitalize="none"
                disabled={busy} />
            <Button
                label={$_(busy ? "ui.authDialog.sending" : "ui.authDialog.sendLink")}
                icon="mail"
                size="lg"
                fullWidth
                disabled={busy || !emailSendable(ways.address)}
                onClick={() => void ways.sendLink()} />
        </form>
    {:else}
        <h1>{$_("ui.authDialog.checkInbox")}</h1>
        <p>{$_("ui.authDialog.sentWithCode", { values: { address: step.address } })}</p>
        <span class="code">{step.code}</span>
        <Button
            label={$_(busy ? "ui.authDialog.sending" : "ui.authDialog.resendLink")}
            variant="secondary"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={() => void ways.sendLink()} />
    {/if}
    <OtherWaysStatus {ways} />
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: none;
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
        padding: var(--space-8) var(--space-16) calc(var(--bar-end) + var(--space-24));
    }

    h1 {
        margin: 0 0 var(--space-6);
        padding: 0 var(--space-6);
        font: 800 text-size(26px) / 1.1 var(--font-sans);
        letter-spacing: -0.02em;
    }

    p {
        margin: 0;
        padding: 0 var(--space-6);
        font: var(--weight-medium) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    form {
        display: flex;
        flex-direction: column;
        gap: var(--space-14);
    }

    input {
        height: 56px;
        padding: 0 var(--space-16);
        border: 0;
        border-radius: var(--radius-lg);
        outline: 0;
        background: var(--overlay-1);
        color: var(--ink);
        font: var(--weight-medium) text-size(16px) / 1 var(--font-sans);

        &:focus {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }

        &::placeholder {
            color: var(--ink-4);
        }
    }

    .code {
        padding: var(--space-8) 0;
        text-align: center;
        font: var(--weight-bold) text-size(32px) / 1 var(--font-mono);
        letter-spacing: 0.12em;
        user-select: all;
    }
</style>
