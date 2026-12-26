<!-- Recover account (native design notes §3.1): the account's 12 words, typed or pasted, sign in to it.
     The words are only in this field: they go when the screen does. -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import NativePageHeader from "@openchat/ui/src/native/NativePageHeader.svelte";
    import { resumeSignIn } from "@src/logic/auth/signUp";
    import { isRecoveryPhrase, type OpenChat } from "@client";
    import { getContext, onDestroy } from "svelte";
    import { _ } from "svelte-i18n";

    let { back }: { back: () => void } = $props();

    const client = getContext<OpenChat>("client");

    let phrase = $state("");
    let busy = $state(false);
    let refused = $state<string>();

    // going back gives the sign-in up
    const leaving = new AbortController();
    onDestroy(() => leaving.abort());

    const words = $derived(phrase.trim() === "" ? 0 : phrase.trim().split(/\s+/).length);

    async function recover() {
        if (busy || words !== 12) return;
        if (!isRecoveryPhrase(phrase)) {
            refused = "identity.recoveryPhrase.invalid";
            return;
        }
        busy = true;
        refused = undefined;
        resumeSignIn();
        try {
            const outcome = await client.signIn(
                { kind: "recovery_phrase", phrase },
                leaving.signal,
            );
            if (outcome.kind === "failed") refused = outcome.reason.key;
            else if (outcome.kind === "logged_in") phrase = "";
            else if (outcome.kind !== "cancelled") refused = "loginDialog.unexpectedError";
        } finally {
            busy = false;
        }
    }
</script>

<NativePageHeader title="" onBack={back} />
<div class="body">
    <h1>{$_("ui.recoveryPhrase.recoverTitle")}</h1>
    <p>{$_("ui.recoveryPhrase.recoverSub")}</p>
    <textarea
        rows="4"
        bind:value={phrase}
        oninput={() => (refused = undefined)}
        aria-label={$_("ui.recoveryPhrase.name")}
        placeholder={$_("ui.recoveryPhrase.placeholder")}
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        {...{ autocorrect: "off" }}></textarea>
    {#if refused !== undefined}
        <p class="error" role="alert">{$_(refused)}</p>
    {/if}
</div>
<div class="footer">
    <Button
        label={$_("ui.recoveryPhrase.recover")}
        icon="key"
        size="lg"
        fullWidth
        disabled={busy || words !== 12}
        onClick={recover} />
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-8) var(--space-16) var(--space-24);
    }

    h1 {
        margin: 0;
        font: 800 text-size(26px) / 1.1 var(--font-sans);
        letter-spacing: -0.02em;
    }

    p {
        margin: 0;
        font: var(--weight-medium) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
    }

    .error {
        color: var(--status-danger);
    }

    textarea {
        padding: var(--space-16);
        border: 0;
        outline: 0;
        resize: none;
        border-radius: var(--radius-xl);
        background: var(--overlay-1);
        color: var(--ink);
        font: var(--weight-medium) text-size(16px) / 1.6 var(--font-sans);

        &:focus {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }
    }

    .footer {
        flex: none;
        padding: var(--space-12) var(--space-16) calc(var(--bar-end) + var(--space-10));
    }
</style>
