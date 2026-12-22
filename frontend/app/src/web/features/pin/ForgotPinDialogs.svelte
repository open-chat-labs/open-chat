<!-- "I've forgotten my pin" (ForgotPin): signing in again, then choosing a new PIN. The transfer
     prompt (PinPromptHost) answers its request with the new PIN; wallet settings just closes.
     Turning the PIN off needs no new one: ForgotPin's onCleared says it's done. -->
<script lang="ts">
    import type { ResourceKey } from "@client";
    import { i18nKey, interpolateNewUi } from "@i18n/i18n";
    import { pinNumberErrorMessageStore } from "@src/stores/pinNumber";
    import { toastStore } from "@src/stores/toast";
    import { _ } from "svelte-i18n";
    import SignInAgainDialog from "../auth/SignInAgainDialog.svelte";
    import type { ForgotPin } from "./forgotPin.svelte";
    import NewPinDialog from "./NewPinDialog.svelte";

    interface Props {
        flow: ForgotPin;
        /** The new PIN is saved. */
        onSaved: (pin: string) => void;
        onClose: () => void;
    }

    let { flow, onSaved, onClose }: Props = $props();

    const translate = (key: ResourceKey) => interpolateNewUi($_, key);

    async function save() {
        const outcome = await flow.save();
        if (outcome.kind !== "saved" || outcome.pin === undefined) return;
        toastStore.showSuccessToast(i18nKey(`pinNumber.${outcome.operation}PinSuccess`));
        onSaved(outcome.pin);
    }

    const saveError = $derived.by(() => {
        const error = flow.form.error ?? $pinNumberErrorMessageStore;
        return error === undefined ? undefined : translate(error);
    });
</script>

{#if !flow.signedIn}
    <SignInAgainDialog flow={flow.signIn} reason={$_("pinNumber.forgotPinMessage")} {onClose} />
{:else}
    <NewPinDialog
        error={saveError}
        canSave={flow.form.valid && !flow.form.busy}
        onInput={(pin) => (flow.form.newPin = pin.split(""))}
        onSave={save}
        {onClose} />
{/if}
