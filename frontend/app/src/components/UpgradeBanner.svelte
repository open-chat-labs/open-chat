<script lang="ts">
    import { useNewVersionNotice } from "@src/logic/version/newVersionNotice.svelte";
    import { i18nKey } from "../i18n/i18n";
    import Translatable from "@shared_components/Translatable.svelte";

    // the check, the countdown and the reload are logic/version's, shared with every tree
    const notice = useNewVersionNotice();
    const offer = $derived(notice.offer);

    function reload(ev: Event) {
        notice.reloadNow();
        ev.preventDefault();
    }
</script>

{#if offer !== undefined}
    <div class="upgrade-banner">
        <div class="inner">
            <span class="message"><Translatable resourceKey={offer.message} /></span>
            <span class="update-now">
                <a href="/" onclick={reload}><Translatable resourceKey={i18nKey("updateNow")} /></a>
            </span>
        </div>
        <div class="versions">
            {notice.current.toText()} -> {offer.available.toText()}
        </div>
    </div>
{/if}

<style lang="scss">
    .upgrade-banner {
        background-color: var(--notificationBar-bg);
        color: var(--notificationBar-txt);
        padding: $sp3;
        text-align: center;
        @include box-shadow(2);
    }

    .inner {
        max-width: 1200px;
        margin: 0 auto;
    }

    .update-now {
        margin-left: $sp4;
    }

    a {
        text-decoration: underline;
        text-underline-offset: $sp1;
        cursor: pointer;
        color: inherit;
    }

    .versions {
        @include font(light, normal, fs-70);
    }
</style>
