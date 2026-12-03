<!-- Asks for the user's PIN while the client waits to make a transfer, as the old UIs'
     PinNumberModal: six digits answer straight away, closing gives the transfer up. A wrong PIN isn't
     shown here: the screen that started the transfer shows it (pinNumberErrorMessageStore). -->
<script lang="ts">
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import PinBoxes from "@openchat/ui/src/lib/components/PinBoxes.svelte";
    import { _ } from "svelte-i18n";

    interface Props {
        onEnter: (pin: string) => void;
        onClose: () => void;
        onForgot: () => void;
    }

    let { onEnter, onClose, onForgot }: Props = $props();

    let pin = $state("");
</script>

<!-- TODO(design): no standalone PIN dialog in the design; the boxes are WalletSend's PIN step's -->
<DialogShell title={$_("pinNumber.enterPin")} width={360} height="auto" {onClose}>
    <div class="pin">
        <PinBoxes
            value={pin}
            label={$_("pinNumber.enterPin")}
            onInput={(typed) => (pin = typed)}
            onComplete={onEnter} />
        <Button label={$_("pinNumber.forgotLabel")} variant="ghost" onClick={onForgot} />
    </div>
</DialogShell>

<style lang="scss">
    .pin {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--space-16);
    }
</style>
