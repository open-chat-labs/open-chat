<script lang="ts">
    import { currentUserStore, type OpenChat } from "@client";
    import { Body, Button, Column, H2, Sheet } from "component-lib";
    import { TermsAcceptance, termsToAccept } from "@src/logic/terms/termsPrompt.svelte";
    import { getContext } from "svelte";
    import { i18nKey } from "../i18n/i18n";
    import Translatable from "@shared_components/Translatable.svelte";

    const client = getContext<OpenChat>("client");

    // Deliberately undismissible: the only way past is the affirmative accept, which is
    // recorded (with version and timestamp) against the user record. The sheet only closes
    // when the acceptance is recorded server-side (the store is patched on success). The
    // accept and its failure are logic/terms', shared with the v3 trees.
    const acceptance = new TermsAcceptance(client);
    // the version to accept: the one the canister reports. Home shows this only while it asks,
    // which isn't while its suspension notice is up
    const version = $derived(termsToAccept($currentUserStore, false));
</script>

<!-- No onDismiss: a truthy handler enables the drag handle, backdrop-tap and Escape
     collapse paths, any of which would let the "undismissible" notice slide away -->
<Sheet>
    <Column crossAxisAlignment={"center"} gap={"xl"} padding={"xl"}>
        <H2 width={"hug"} fontWeight={"bold"} colour={"primary"}>
            <Translatable resourceKey={i18nKey("termsUpdated.title")} />
        </H2>
        <Body><Translatable resourceKey={i18nKey("termsUpdated.info")} /></Body>
        <Body>
            <a href="/terms" target="_blank" rel="noreferrer noopener">
                <Translatable resourceKey={i18nKey("termsUpdated.link")} />
            </a>
        </Body>
        <Body>
            <a href="/privacy" target="_blank" rel="noreferrer noopener">
                <Translatable resourceKey={i18nKey("termsUpdated.privacyLink")} />
            </a>
        </Body>
        {#if acceptance.failed}
            <Body colour={"validationError"}
                ><Translatable resourceKey={i18nKey("termsUpdated.failed")} /></Body
            >
        {/if}
        <Button
            loading={acceptance.busy}
            disabled={acceptance.busy}
            onClick={() => version !== undefined && acceptance.accept(version)}>
            <Translatable resourceKey={i18nKey("termsUpdated.agree")} />
        </Button>
    </Column>
</Sheet>
