<!-- The apps' updates that need the user (#11198), as a sheet over whatever shows, signed in or out,
     for the shell's life: an update the app can't go on without (a major bump: off to the store, or
     to the website on iOS), a newer build that can wait, and an Android install from before the
     package rename. An update that comes over the air isn't here: it's the row above the tab bar
     (UpdateRow, in Shell: #10566). The bundle check is the shell's (logic/appUpdate's BundleUpdate);
     the notices are logic/appUpdate's, the old mobile app's too. Which shows is appUpdate.adapter's.
     The required sheet can't be closed: the kit's sheet gets no onClose (no handle, no drag, and the
     veil and Esc do nothing), and it's registered as busy, as useBlockingOverlay's are, so no back
     closes it. -->
<script lang="ts">
    import { isAndroidTauriApp } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import {
        androidUpgrade,
        LegacyInstall,
        UpdateNotice,
    } from "@src/logic/appUpdate/updateNotices.svelte";
    import { appStoreBuild } from "@src/utils/features";
    import { ANDROID_APK_URL } from "@src/utils/urls";
    import type { VersionState } from "@src/utils/version.svelte";
    import { onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { openUrl } from "tauri-plugin-oc-api";
    import { closable, requiredWayOut, updateView, type UpdateView } from "./appUpdate.adapter";
    import { useOverlay, type Overlays } from "./overlays.svelte";

    type Props = {
        overlays: Overlays;
        /** What the app's bundle check found, a try after a failed download still failed
            (BundleUpdate.noticeState). */
        versionState: VersionState;
    };

    let { overlays, versionState }: Props = $props();

    const notice = new UpdateNotice(appStoreBuild);
    const legacy = new LegacyInstall();
    onMount(() => {
        void notice.load();
        void legacy.check();
    });

    const view = $derived(
        updateView({
            state: versionState,
            notice: notice.version(versionState),
            legacyInstall: legacy.show,
        }),
    );
    // what it last showed stays while the sheet slides away
    let shown = $state.raw<UpdateView>({ kind: "none" });
    $effect.pre(() => {
        if (view.kind !== "none") shown = view;
    });

    // Where a newer build comes from. Android's only: the repo has no App Store link for the iOS
    // app yet (#11277), so there a newer build that can wait has no button, and a required one
    // opens the website.
    const upgrade = isAndroidTauriApp() ? androidUpgrade(appStoreBuild) : undefined;
    const wayOut = requiredWayOut(isAndroidTauriApp(), appStoreBuild);

    function open(url: string) {
        openUrl({ url }).catch((e) => console.error("Couldn't open the update's page", e));
    }

    function close() {
        switch (view.kind) {
            case "available":
                notice.dismiss(view.version);
                break;
            case "reinstall":
                legacy.dismiss();
                break;
            // required: the sheet has no onClose then (closable)
        }
    }

    const titles: Record<Exclude<UpdateView["kind"], "none">, string> = {
        required: "nativeUpdate.requiredTitle",
        reinstall: "nativeUpdate.reinstallTitle",
        available: "nativeUpdate.availableTitle",
    };

    useOverlay(
        untrack(() => overlays),
        () => view.kind !== "none",
        close,
        () => !closable(view),
    );
</script>

<BottomSheet
    open={view.kind !== "none"}
    onClose={closable(shown) ? close : undefined}
    title={shown.kind === "none" ? "" : $_(titles[shown.kind])}>
    <div class="body">
        {#if shown.kind === "required"}
            <p class="lead">
                {$_("nativeUpdate.requiredMessage", { values: { version: shown.version } })}
            </p>
            <Button
                label={$_(wayOut.label)}
                size="lg"
                fullWidth
                onClick={() => open(wayOut.url)} />
        {:else if shown.kind === "reinstall"}
            <p class="lead">{$_("nativeUpdate.reinstallMessage")}</p>
            <p class="lead">{$_("nativeUpdate.reinstallUninstallOld")}</p>
            <Button
                label={$_("nativeUpdate.reinstallDownload")}
                size="lg"
                fullWidth
                onClick={() => open(ANDROID_APK_URL)} />
        {:else if shown.kind === "available"}
            <p class="lead">
                {$_("nativeUpdate.availableMessage", { values: { version: shown.version } })}
            </p>
            {#if upgrade !== undefined}
                <Button
                    label={$_(upgrade.label)}
                    size="lg"
                    fullWidth
                    onClick={() => open(upgrade.url)} />
            {/if}
        {/if}
    </div>
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        padding: var(--space-4) var(--space-16) var(--space-16);
    }

    .lead {
        margin: 0;
        padding: 0 4px;
        font: var(--weight-regular) text-size(14px) / 1.5 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }
</style>
