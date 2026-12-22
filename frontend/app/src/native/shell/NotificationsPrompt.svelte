<!-- Offers this browser's notifications to someone signed in who has never been asked (#11203), as
     the old UI's NotificationsBar does: the kit's alert over the first screen. Yes asks the browser
     for its permission; No thanks (and the veil, Esc and back) is kept, so it's offered once, and
     You → Notifications turns them on after that. Never in the apps, whose notifications are the
     phone's own. The rule and both answers are logic/profile/notifications', the settings
     switch's too. -->
<script lang="ts">
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import {
        askForNotificationPermission,
        notificationStatus,
        setSoftDisabled,
        type OpenChat,
    } from "@client";
    import { offersNotifications, setNotifications } from "@src/logic/profile/notifications";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "./overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const client = getContext<OpenChat>("client");

    const open = $derived(offersNotifications($notificationStatus, client.isNativeApp()));

    function answer(on: boolean) {
        void setNotifications(on, $notificationStatus, {
            ask: askForNotificationPermission,
            softDisable: setSoftDisabled,
        });
    }

    useOverlay(
        overlays,
        () => open,
        () => answer(false),
    );
</script>

<NativeAlert
    {open}
    title={$_("native.you.notifications.title")}
    message={$_("enableNotifications")}
    cancelLabel={$_("noThanks")}
    confirmLabel={$_("yesPlease")}
    onConfirm={() => answer(true)}
    onClose={() => answer(false)} />
