<!-- The terms have changed since this user accepted them (#11196): a dialog over the app until
     they accept. Who is asked, for which version, and the accept with its failure are
     logic/terms', shared with the native tree and the old UIs, whose words these are. It can't be
     dismissed: the dialog takes no onClose, so the backdrop and Esc do nothing, and it has no
     close button. It goes once the acceptance is recorded. The terms and the privacy notice open
     in a new tab, where the website's pages show without it.
     TODO(design): the design has no terms prompt; DialogShell with the old notice's words. -->
<script lang="ts">
    import { currentUserStore, suspendedUserStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import { TermsAcceptance, termsToAccept } from "@src/logic/terms/termsPrompt.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    const client = getContext<OpenChat>("client");
    const acceptance = new TermsAcceptance(client);

    const version = $derived(termsToAccept($currentUserStore, $suspendedUserStore));
</script>

{#if version !== undefined}
    <DialogShell title={$_("termsUpdated.title")} width={460} height="auto" closeButton={false}>
        <div class="body">
            <p>{$_("termsUpdated.info")}</p>
            <a href="/terms" target="_blank" rel="noreferrer noopener">
                {$_("termsUpdated.link")}
            </a>
            <a href="/privacy" target="_blank" rel="noreferrer noopener">
                {$_("termsUpdated.privacyLink")}
            </a>
            {#if acceptance.failed}
                <p class="error">{$_("termsUpdated.failed")}</p>
            {/if}
            <div class="actions">
                <Button
                    label={$_("termsUpdated.agree")}
                    busy={acceptance.busy}
                    onClick={() => void acceptance.accept(version)} />
            </div>
        </div>
    </DialogShell>
{/if}

<style lang="scss">
    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-16);
        overflow-y: auto;
        font: var(--weight-regular) var(--text-md) / 1.5 var(--font-sans);
        color: var(--ink);
    }

    p {
        margin: 0;
    }

    a {
        align-self: flex-start;
        color: var(--accent);
    }

    .error {
        color: var(--status-danger);
    }

    .actions {
        display: flex;
        justify-content: flex-end;
    }
</style>
