<!-- Offers this browser's notifications to someone signed in who has never been asked (#11203), as
     the old UI's NotificationsBar does. Yes asks the browser for its permission; the × is "no
     thanks", which is kept, so it's offered once, and the profile's switch turns them on after
     that. The rule and both answers are logic/profile/notifications', the profile switch's too. -->
<script lang="ts">
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import {
        askForNotificationPermission,
        notificationStatus,
        setSoftDisabled,
        type OpenChat,
    } from "@client";
    import { offersNotifications, setNotifications } from "@src/logic/profile/notifications";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    const client = getContext<OpenChat>("client");

    function answer(on: boolean) {
        void setNotifications(on, $notificationStatus, {
            ask: askForNotificationPermission,
            softDisable: setSoftDisabled,
        });
    }
</script>

{#if offersNotifications($notificationStatus, client.isNativeApp())}
    <!-- TODO(design): no design for it; the library's Banner floating at the top of the window,
         over the app but under its dialogs, as LayoutSwitchBanner is -->
    <div class="notifications" role="status">
        <Banner
            text={$_("enableNotifications")}
            actionLabel={$_("yesPlease")}
            actionHandler={() => answer(true)}
            onDismiss={() => answer(false)} />
    </div>
{/if}

<style lang="scss">
    .notifications {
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
