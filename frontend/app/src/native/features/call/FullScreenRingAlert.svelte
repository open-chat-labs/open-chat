<!-- Why a locked phone rings with a heads-up rather than full screen, and the way to the settings
     toggle that changes it: Android 14+ without the full-screen-intent grant, once per launch
     (utils/native/fullScreenIntent), as components_mobile's FullScreenIntentPrompt. -->
<script lang="ts">
    import { isAndroidTauriApp } from "@client";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import {
        openFullScreenIntentSettings,
        shouldAskForFullScreenIntent,
    } from "@utils/native/fullScreenIntent";
    import { onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    let show = $state(false);

    onMount(async () => {
        show = await shouldAskForFullScreenIntent(isAndroidTauriApp());
    });

    useOverlay(
        overlays,
        () => show,
        () => (show = false),
    );

    function openSettings() {
        show = false;
        void openFullScreenIntentSettings();
    }
</script>

<NativeAlert
    open={show}
    title={$_("fullScreenCalls.title")}
    message={$_("fullScreenCalls.message")}
    confirmLabel={$_("fullScreenCalls.openSettings")}
    cancelLabel={$_("fullScreenCalls.notNow")}
    onConfirm={openSettings}
    onClose={() => (show = false)} />
