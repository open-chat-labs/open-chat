<!-- Adding a recovery email (logic/auth/recoveryEmail): straight after a sign-up that typed one
     (the shell's RecoveryEmailPrompt) and from You → Account. Opened with an address it emails the
     link at once; without one it asks for the address first. Then it shows the code the link's
     page shows and waits for the link to be followed, on any device; the passkey sign-in this
     session has confirms as it's followed, and the address is linked (a session without one is
     asked for its passkey, or in a phone's browser to sign in again the way it did: SignInAgainSheet,
     #11015). Closing it (the veil, a drag, Android's back) gives up, linking
     nothing; not while it's confirming. After a sign-up (`later`) it can be left for later, and
     leaving it unlinked says first that the address isn't in use. -->
<script lang="ts">
    import { currentUserIdStore, type AuthProvider, type OpenChat, type ResourceKey } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { i18nKey, interpolateNewUi } from "@src/i18n/i18n";
    import { forgetRecoveryEmail, RecoveryEmailLinking } from "@src/logic/auth/recoveryEmail.svelte";
    import type { ReAuthSuccess } from "@src/logic/auth/reAuthentication.svelte";
    import { recoveryEmailValid } from "@src/logic/auth/signUpForm.svelte";
    import { toastStore } from "@src/stores/toast";
    import { getContext, onDestroy, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../../shell/overlays.svelte";
    import { softKeyboard } from "../../../aboveKeyboard.svelte";
    import type SignInAgainSheet from "./SignInAgainSheet.svelte";

    type Props = {
        overlays: Overlays;
        open: boolean;
        /** The address to confirm, where one's known: its link is emailed as the sheet opens. */
        email?: string;
        /** After a sign-up: it can be left for later, and leaving it unlinked warns first. */
        later?: boolean;
        onClose: () => void;
        /** The address is now a way to sign in. */
        onLinked?: () => void;
    };

    let { overlays, open, email, later = false, onClose, onLinked }: Props = $props();

    const client = getContext<OpenChat>("client");

    const linking = new RecoveryEmailLinking(
        client,
        () => {
            forgetRecoveryEmail($currentUserIdStore);
            onLinked?.();
        },
        () => forgetRecoveryEmail($currentUserIdStore),
    );
    onDestroy(() => linking.cancel());

    let address = $state("");
    // opened with an address: the sheet confirms it, and says so
    let given = $state(false);
    // left for later: the sheet says the address isn't in use, before it goes
    let warned = $state(false);
    const valid = $derived(address.trim().length > 0 && recoveryEmailValid(address));

    // each opening starts again, sending the link at once to an address it was given
    $effect.pre(() => {
        if (!open) return;
        untrack(() => {
            linking.cancel();
            warned = false;
            address = email ?? "";
            given = valid;
            if (valid) void linking.send(address);
        });
    });

    const stage = $derived(linking.stage);

    // the address couldn't be added: back to asking for one
    function tryAnother() {
        linking.cancel();
        address = "";
        given = false;
    }
    const error = $derived(
        linking.error !== undefined ? interpolateNewUi($_, linking.error) : undefined,
    );

    function send() {
        if (valid) void linking.send(address);
    }

    // a browser's session that didn't sign in with a passkey signs in again the way it did, which
    // links the address. Closing that sheet leaves the address to confirm. It's loaded here: this
    // sheet is in the apps' startup (RecoveryEmailPrompt), and they never need that one
    let signingInAgain = $state.raw<{ only: AuthProvider; Sheet: typeof SignInAgainSheet }>();
    let signInAgainSheet: ReturnType<typeof SignInAgainSheet> | undefined = $state();

    async function confirm() {
        if (client.isNativeApp() || stage.kind !== "confirm" || stage.passkey) {
            await linking.confirmWithPasskey();
            return;
        }
        try {
            const [only, { default: Sheet }] = await Promise.all([
                linking.confirmingProvider(),
                import("./SignInAgainSheet.svelte"),
            ]);
            // or given up meanwhile
            if (only !== undefined && linking.stage.kind === "confirm") {
                signingInAgain = { only, Sheet };
            }
        } catch (err) {
            console.warn("Couldn't load signing in again", err);
            toastStore.showFailureToast(i18nKey("unexpectedError"));
        }
    }

    async function confirmWith(approver: ReAuthSuccess): Promise<ResourceKey | undefined> {
        const confirmed = await linking.confirm(approver);
        // not this session's sign-in: the user can try again
        if (!confirmed && linking.stage.kind === "confirm") return linking.error;
        signingInAgain = undefined;
    }

    function close() {
        if (linking.confirming) return;
        // once linked there's nothing to give up, and the sheet says so as it goes
        if (!linking.done) {
            linking.cancel();
            if (later && !warned) {
                warned = true;
                return;
            }
        }
        onClose();
    }

    useOverlay(
        untrack(() => overlays),
        () => open,
        close,
        () => linking.confirming,
    );
    // over the sheet, so back closes it first
    useOverlay(
        untrack(() => overlays),
        () => signingInAgain !== undefined,
        () => signInAgainSheet?.close(),
        () => signInAgainSheet?.isBusy() ?? false,
    );
</script>

<BottomSheet
    {open}
    onClose={close}
    title={$_(
        stage.kind === "taken"
            ? "identity.recoveryEmail.takenTitle"
            : given
              ? "identity.recoveryEmail.confirm"
              : "identity.recoveryEmail.add",
    )}
    keyboard={softKeyboard.covering}>
    <div class="body">
        {#if warned}
            <p class="lead">{$_("identity.recoveryEmail.notSaved")}</p>
            <Button label={$_("native.you.account.done")} size="lg" fullWidth onClick={close} />
        {:else if stage.kind === "linked"}
            <p class="lead">{$_("identity.recoveryEmail.linked")}</p>
            <Button label={$_("native.you.account.done")} size="lg" fullWidth onClick={close} />
        {:else if stage.kind === "taken"}
            <p class="lead">{$_("identity.recoveryEmail.taken")}</p>
            <Button
                label={$_("identity.recoveryEmail.tryAnother")}
                size="lg"
                fullWidth
                onClick={tryAnother} />
            <Button
                label={$_("native.you.account.done")}
                variant="ghost"
                size="lg"
                fullWidth
                onClick={close} />
        {:else if stage.kind === "linking"}
            <div class="state">
                <Spinner />
                <span>{$_("identity.recoveryEmail.linking")}</span>
            </div>
        {:else if stage.kind === "confirm"}
            <p class="lead">{$_("identity.recoveryEmail.followed")}</p>
            <Button
                label={$_(
                    stage.passkey || client.isNativeApp()
                        ? "identity.recoveryEmail.confirmWithPasskey"
                        : "loginDialog.signin",
                )}
                icon={stage.passkey || client.isNativeApp() ? "passkey" : "key"}
                size="lg"
                fullWidth
                disabled={linking.confirming}
                onClick={() => void confirm()} />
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
            {#if later}
                <Button
                    label={$_("identity.recoveryEmail.later")}
                    variant="ghost"
                    size="lg"
                    fullWidth
                    onClick={close} />
            {/if}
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
        {#if error !== undefined && !warned && stage.kind !== "taken"}
            <p class="error">{error}</p>
        {/if}
    </div>
</BottomSheet>

{#if signingInAgain !== undefined}
    <signingInAgain.Sheet
        bind:this={signInAgainSheet}
        open
        title={$_("ui.authDialog.confirmTitle")}
        lead={$_("identity.recoveryEmail.followed")}
        busyLabel={$_("identity.recoveryEmail.linking")}
        noSignIn={$_("identity.failure.loginApprover")}
        only={signingInAgain.only}
        sessionsOwn
        onSignedIn={confirmWith}
        onClose={() => (signingInAgain = undefined)} />
{/if}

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
