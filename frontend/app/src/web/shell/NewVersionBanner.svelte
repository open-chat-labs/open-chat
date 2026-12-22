<!-- Tells a tab left open across a website release that there's a new version (#11197): it counts
     down and reloads, or reloads at once from its action. The check, the countdown and the rule
     that nothing reloads during a call are logic/version's, shared with the old trees. -->
<script lang="ts">
    import { interpolateNewUi } from "@i18n/i18n";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import { useNewVersionNotice } from "@src/logic/version/newVersionNotice.svelte";
    import { _ } from "svelte-i18n";

    const notice = useNewVersionNotice();
    const offer = $derived(notice.offer);
</script>

{#if offer !== undefined}
    <!-- TODO(design): no design for it; the library's Banner floating at the top of the window as
         the layout switch's does (LayoutSwitchBanner), and over it for the seconds both show -->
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
        /* under the offline strip, while it's open (OfflineBanner) */
        top: calc(var(--offline-strip, 0px) + var(--space-8));
        left: 50%;
        transform: translateX(-50%);
        width: min(640px, calc(100vw - 2 * var(--space-16)));
        /* over the shell, under the dialogs' veil */
        z-index: calc(var(--z-backdrop) - 1);
        /* Banner draws the box; its tint is see-through, so this only puts the page's surface
           under it, in its shape, and lifts it off the shell */
        border-radius: var(--radius-md);
        background: var(--surface-1);
        box-shadow: var(--shadow-menu);
    }
</style>
