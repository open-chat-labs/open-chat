<!-- The recovery email a sign-up typed, asked to be confirmed once the account's made
     (recoveryEmailPrompt): the sheet over the first screen, for the shell's life, as the signed-out
     screens are gone by then. It can be left for later, which says the address isn't in use yet.
     Closing it clears the prompt, so it's offered once; You → Account offers it after that. -->
<script lang="ts">
    import { recoveryEmailPrompt } from "@src/logic/auth/recoveryEmail.svelte";
    import RecoveryEmailSheet from "../features/you/settings/RecoveryEmailSheet.svelte";
    import type { Overlays } from "./overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    // kept while the sheet's open: linking the address clears the prompt, and the sheet still says so
    let email = $state<string>();
    $effect.pre(() => {
        if (recoveryEmailPrompt.email !== undefined) email = recoveryEmailPrompt.email;
    });

    function close() {
        email = undefined;
        recoveryEmailPrompt.email = undefined;
    }
</script>

<RecoveryEmailSheet {overlays} open={email !== undefined} {email} later onClose={close} />
