<!-- Adding a recovery email (logic/auth/recoveryEmail): straight after a sign-up that typed one
     (the shell's RecoveryEmailPrompt) and from You → Account. Opened with an address it emails the
     link at once; without one it asks for the address first. Then it shows the code the link's
     page shows and waits for the link to be followed, on any device; the passkey this session
     signed in with confirms, and the address is linked. Closing it (the veil, a drag, Android's
     back) gives up, linking nothing; not while the passkey's confirming. -->
<script lang="ts">
    import { currentUserIdStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { forgetRecoveryEmail, RecoveryEmailLinking } from "@src/logic/auth/recoveryEmail.svelte";
    import { recoveryEmailValid } from "@src/logic/auth/signUpForm.svelte";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../../shell/overlays.svelte";
    import { softKeyboard } from "../../../aboveKeyboard.svelte";

    type Props = {
        overlays: Overlays;
        open: boolean;
        /** The address to confirm, where one's known: its link is emailed as the sheet opens. */
        email?: string;
        onClose: () => void;
        /** The address is now a way to sign in. */
        onLinked?: () => void;
    };

    let { overlays, open, email, onClose, onLinked }: Props = $props();

    const client = getContext<OpenChat>("client");

    const linking = new RecoveryEmailLinking(client, () => {
        forgetRecoveryEmail($currentUserIdStore);
        onLinked?.();
    });
    onDestroy(() => linking.cancel());

    let address = $state("");
    // opened with an address: the sheet confirms it, and says so
    let given = $state(false);
    const valid = $derived(address.trim().length > 0 && recoveryEmailValid(address));

    // each opening starts again, sending the link at once to an address it was given
    $effect.pre(() => {
        if (!open) return;
        untrack(() => {
            linking.cancel();
            address = email ?? "";
            given = valid;
            if (valid) void linking.send(address);
        });
    });

    const stage = $derived(linking.stage);
    const error = $derived(
        linking.error !== undefined ? interpolateNewUi($_, linking.error) : undefined,
    );

    function send() {
        if (valid) void linking.send(address);
    }

    function close() {
        if (linking.confirming) return;
        // once linked there's nothing to give up, and the sheet says so as it goes
        if (stage.kind !== "linked") linking.cancel();
        onClose();
    }

    useOverlay(
        untrack(() => overlays),
        () => open,
        close,
        () => linking.confirming,
    );
</script>

<BottomSheet
    {open}
    onClose={close}
    title={$_(given ? "identity.recoveryEmail.confirm" : "identity.recoveryEmail.add")}
    keyboard={softKeyboard.covering}>
    <div class="body">
        {#if stage.kind === "linked"}
            <p class="lead">{$_("identity.recoveryEmail.linked")}</p>
            <Button label={$_("native.you.account.done")} size="lg" fullWidth onClick={close} />
        {:else if stage.kind === "confirm"}
            <p class="lead">{$_("identity.recoveryEmail.followed")}</p>
            <Button
                label={$_("identity.recoveryEmail.confirmWithPasskey")}
                icon="passkey"
                size="lg"
                fullWidth
                disabled={linking.confirming}
                onClick={() => void linking.confirmWithPasskey()} />
        {:else if stage.kind === "sent"}
            <div class="state">
                <Spinner />
                <span>{$_("identity.recoveryEmail.sent", { values: { email: address.trim() } })}</span>
                <span>{$_("native.you.account.recoveryCode")}</span>
                <span class="code">{stage.code}</span>
            </div>
            <Button
                label={$_("native.you.account.sendAgain")}
                variant="secondary"
                size="lg"
                fullWidth
                onClick={send} />
        {:else if stage.kind === "sending"}
            <div class="state"><Spinner /></div>
        {:else}
            <p class="lead">{$_("identity.recoveryEmail.explain")}</p>
            <label class="field">
                <input
                    type="email"
                    value={address}
                    oninput={(e) => (address = e.currentTarget.value)}
                    placeholder={$_("native.you.account.emailPlaceholder")}
                    aria-label={$_("native.you.account.email")}
                    autocomplete="email"
                    autocapitalize="none" />
            </label>
            <Button
                label={$_("native.you.account.sendRecoveryLink")}
                icon="mail"
                size="lg"
                fullWidth
                disabled={!valid}
                onClick={send} />
        {/if}
        {#if error !== undefined}
            <p class="error">{error}</p>
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .lead,
    .error {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .error {
        color: var(--status-danger);
    }

    .state {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-16) 0;
        text-align: center;
        font: var(--weight-medium) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-2);
    }

    .code {
        font: var(--weight-bold) text-size(22px) / 1 var(--font-mono);
        letter-spacing: 0.12em;
        color: var(--ink);
    }

    .field {
        display: flex;
        align-items: center;
        height: 52px;
        padding: 0 var(--space-16);
        border-radius: 14px;
        background: var(--overlay-1);

        &:focus-within {
            box-shadow: inset 0 0 0 1.5px var(--accent);
        }
    }

    input {
        flex: 1;
        min-width: 0;
        height: 100%;
        padding: 0;
        border: 0;
        outline: 0;
        background: transparent;
        color: var(--ink);
        font: var(--weight-medium) text-size(16px) / 1 var(--font-sans);

        &::placeholder {
            color: var(--ink-4);
        }
    }
</style>
