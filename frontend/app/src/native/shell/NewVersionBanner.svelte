<!-- Tells a browser tab left open across a website release that there's a new version (#11197):
     it counts down and reloads, or reloads at once from its action. The check, the countdown and
     the rule that nothing reloads during a call are logic/version's, shared with the web tree and
     the old ones. Never in the apps, which take new web code over the air: the check doesn't run
     there. -->
<script lang="ts">
    import { interpolateNewUi } from "@i18n/i18n";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import { useNewVersionNotice } from "@src/logic/version/newVersionNotice.svelte";
    import { _ } from "svelte-i18n";

    const notice = useNewVersionNotice();
    const offer = $derived(notice.offer);
</script>

{#if offer !== undefined}
    <!-- TODO(design): no design for it; the library's Banner floating at the top of the window,
         over the screens but under their sheets -->
    <div class="new-version" role="status">
        <Banner
            text={interpolateNewUi($_, offer.message)}
            actionLabel={$_("updateNow")}
            actionHandler={() => notice.reloadNow()} />
    </div>
{/if}

<style lang="scss">
    .new-version {
        position: fixed;
        /* under the status bar and the offline strip, while it's open (Shell) */
        inset: calc(var(--safe-top) + var(--offline-strip, 0px) + var(--space-8)) var(--space-12)
            auto;
        /* over the shell, under the sheets' veil */
        z-index: calc(var(--z-backdrop) - 1);
        /* Banner draws the box; its tint is see-through, so this only puts the page's surface
           under it, in its shape, and lifts it off the shell */
        border-radius: var(--radius-md);
        background: var(--surface-1);
        box-shadow: var(--shadow-menu);
    }
</style>
