<!-- The apps' updates (#11198), as a sheet over whatever shows, signed in or out, for the shell's
     life: a new website release downloading and then Reload, an update the app can't go on without
     (a major bump: off to the store, or to the website on iOS), a failed download, a newer build that can wait, and an
     Android install from before the package rename. The bundle check is VersionChecker's
     (utils/version.svelte.ts), which does nothing in a browser; the notices are logic/appUpdate's,
     the old mobile app's too. Which shows is appUpdate.adapter's. The required and downloading
     sheets can't be closed: the kit's sheet gets no onClose (no handle, no drag, and the veil and
     Esc do nothing), and they're registered as busy, as useBlockingOverlay's are, so no back
     closes them.
     TODO(design): the download state is plain kit pieces until #10566's design. -->
<script lang="ts">
    import { isAndroidTauriApp } from "@client";
    import Button from "@openchat/ui/src/lib/components/Button.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsMeter from "@openchat/ui/src/native/SettingsMeter.svelte";
    import {
        androidUpgrade,
        LegacyInstall,
        UpdateNotice,
    } from "@src/logic/appUpdate/updateNotices.svelte";
    import { appStoreBuild } from "@src/utils/features";
    import { ANDROID_APK_URL } from "@src/utils/urls";
    import { VersionChecker } from "@src/utils/version.svelte";
    import { onDestroy, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { openUrl } from "tauri-plugin-oc-api";
    import {
        closable,
        failureStaysClosed,
        requiredWayOut,
        updateView,
        type UpdateView,
    } from "./appUpdate.adapter";
    import { useOverlay, type Overlays } from "./overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    // one bundle check for the app; Try again starts another
    let checker = $state.raw(new VersionChecker());
    onDestroy(() => checker.stop());

    const notice = new UpdateNotice(appStoreBuild);
    const legacy = new LegacyInstall();
    onMount(() => {
        void notice.load();
        void legacy.check();
    });

    // a failure's sheet, closed, stays closed while the check tries again by itself
    let failureClosed = $state(false);
    $effect.pre(() => {
        const state = checker.versionState;
        failureClosed = failureStaysClosed(
            untrack(() => failureClosed),
            state,
        );
    });

    const view = $derived(
        updateView({
            state: checker.versionState,
            notice: notice.version(checker.versionState),
            legacyInstall: legacy.show,
            failureClosed,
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
            case "failed":
                failureClosed = true;
                break;
            // required, downloading: the sheet has no onClose then (closable)
        }
    }

    // The check retries by itself a minute after a failure. Try again doesn't wait: a new check
    // asks the shell at once.
    function retry() {
        checker.stop();
        checker = new VersionChecker();
    }

    const titles: Record<Exclude<UpdateView["kind"], "none">, string> = {
        required: "nativeUpdate.requiredTitle",
        downloading: "nativeUpdate.downloadingTitle",
        reinstall: "nativeUpdate.reinstallTitle",
        failed: "nativeUpdate.failedTitle",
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
        {:else if shown.kind === "downloading"}
            <p class="lead">{$_("nativeUpdate.downloadingMessage")}</p>
            <SettingsGroup>
                <SettingsMeter
                    label={shown.version}
                    value="{shown.percent}%"
                    fraction={shown.percent / 100} />
            </SettingsGroup>
            <Button
                label={$_("nativeUpdate.reload")}
                size="lg"
                fullWidth
                disabled={!shown.ready}
                onClick={() => checker.reload()} />
        {:else if shown.kind === "reinstall"}
            <p class="lead">{$_("nativeUpdate.reinstallMessage")}</p>
            <p class="lead">{$_("nativeUpdate.reinstallUninstallOld")}</p>
            <Button
                label={$_("nativeUpdate.reinstallDownload")}
                size="lg"
                fullWidth
                onClick={() => open(ANDROID_APK_URL)} />
        {:else if shown.kind === "failed"}
            <p class="lead">{$_("nativeUpdate.failedMessage")}</p>
            <Button label="ui.common.retry" size="lg" fullWidth onClick={retry} />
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
