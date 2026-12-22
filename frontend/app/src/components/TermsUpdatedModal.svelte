<script lang="ts">
    import { currentUserStore, type OpenChat } from "@client";
    import { TermsAcceptance, termsToAccept } from "@src/logic/terms/termsPrompt.svelte";
    import { getContext } from "svelte";
    import { i18nKey } from "../i18n/i18n";
    import Button from "./Button.svelte";
    import ModalContent from "./ModalContent.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    const client = getContext<OpenChat>("client");

    // Deliberately undismissible: the only way past is the affirmative accept, which is
    // recorded (with version and timestamp) against the user record. The modal only closes
    // when the acceptance is recorded server-side (the store is patched on success). The
    // accept and its failure are logic/terms', shared with the v3 trees.
    const acceptance = new TermsAcceptance(client);
    // the version to accept: the one the canister reports. Home shows this only while it asks,
    // which isn't while its suspension notice is up
    const version = $derived(termsToAccept($currentUserStore, false));
</script>

<ModalContent hideHeader={false}>
    {#snippet header()}
        <Translatable resourceKey={i18nKey("termsUpdated.title")} />
    {/snippet}
    {#snippet body()}
        <div class="terms-updated">
            <p><Translatable resourceKey={i18nKey("termsUpdated.info")} /></p>
            <p>
                <a href="/terms" target="_blank" rel="noreferrer noopener">
                    <Translatable resourceKey={i18nKey("termsUpdated.link")} />
                </a>
            </p>
            <p>
                <a href="/privacy" target="_blank" rel="noreferrer noopener">
                    <Translatable resourceKey={i18nKey("termsUpdated.privacyLink")} />
                </a>
            </p>
            {#if acceptance.failed}
                <p class="failed"><Translatable resourceKey={i18nKey("termsUpdated.failed")} /></p>
            {/if}
        </div>
    {/snippet}
    {#snippet footer()}
        <Button
            loading={acceptance.busy}
            disabled={acceptance.busy}
            onClick={() => version !== undefined && acceptance.accept(version)}>
            <Translatable resourceKey={i18nKey("termsUpdated.agree")} />
        </Button>
    {/snippet}
</ModalContent>

<style lang="scss">
    .terms-updated {
        display: flex;
        flex-direction: column;
        gap: $sp4;
    }

    .failed {
        color: var(--error);
    }
</style>
