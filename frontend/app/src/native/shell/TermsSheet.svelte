<!-- The terms have changed since this user accepted them (#11196): a sheet over whatever is
     showing, for the shell's life, until they accept. Who is asked, for which version, and the
     accept with its failure are logic/terms', shared with the web tree and the old UIs, whose
     words these are. It can't be dismissed: the sheet takes no onClose (no handle, no drag, and
     the veil and Esc do nothing), and every back is used up on it (useBlockingOverlay). It goes
     once the acceptance is recorded.
     TODO(design): the design has no terms prompt; a BottomSheet with the old notice's words. -->
<script lang="ts">
    import { currentUserStore, suspendedUserStore, type OpenChat } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import { TermsAcceptance, termsToAccept } from "@src/logic/terms/termsPrompt.svelte";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { openOnWeb, websiteOpener } from "./onWeb";
    import { useBlockingOverlay, type Overlays } from "./overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const client = getContext<OpenChat>("client");
    const acceptance = new TermsAcceptance(client);

    const version = $derived(termsToAccept($currentUserStore, $suspendedUserStore));

    useBlockingOverlay(
        untrack(() => overlays),
        () => version !== undefined,
    );

    const LINKS = [
        { href: "/terms", key: "termsUpdated.link" },
        { href: "/privacy", key: "termsUpdated.privacyLink" },
    ];

    // the website's pages: the apps open them in the default browser (onWeb), and a browser in a
    // new tab, as the old notice did, so the app and this sheet stay where they are
    function openLink(e: MouseEvent, href: string) {
        if (!client.isNativeApp()) return;
        e.preventDefault();
        openOnWeb(href, client.canonicalOrigin(), websiteOpener(true));
    }
</script>

<BottomSheet open={version !== undefined} title={$_("termsUpdated.title")}>
    <div class="body">
        <p class="lead">{$_("termsUpdated.info")}</p>
        {#each LINKS as link (link.href)}
            <a
                href={link.href}
                target="_blank"
                rel="noreferrer noopener"
                onclick={(e) => openLink(e, link.href)}>{$_(link.key)}</a>
        {/each}
        {#if acceptance.failed}
            <p class="lead error">{$_("termsUpdated.failed")}</p>
        {/if}
    </div>
    <div class="action">
        <Button
            label={$_("termsUpdated.agree")}
            size="lg"
            fullWidth
            busy={acceptance.busy}
            onClick={() => {
                if (version !== undefined) void acceptance.accept(version);
            }} />
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    // the words scroll in a short window; the button stays in reach under them
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) 0;
    }

    .lead,
    a {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    a {
        color: var(--accent);
    }

    .error {
        color: var(--status-danger);
    }

    .action {
        flex: none;
        padding: var(--space-16);
    }
</style>
