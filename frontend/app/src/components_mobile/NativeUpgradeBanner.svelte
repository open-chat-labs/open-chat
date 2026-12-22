<script lang="ts">
    import { androidUpgrade, UpdateNotice } from "@src/logic/appUpdate/updateNotices.svelte";
    import { VersionChecker } from "@src/utils/version.svelte";
    import { appStoreBuild } from "@utils/features";
    import { BodySmall, Button, ColourVars, Column, Overview, Sheet } from "component-lib";
    import { onDestroy, onMount } from "svelte";
    import { openUrl } from "tauri-plugin-oc-api";
    import { i18nKey } from "../i18n/i18n";
    import Progress from "./Progress.svelte";
    import Translatable from "@shared_components/Translatable.svelte";

    const checker = new VersionChecker();

    onDestroy(() => checker.stop());

    // What Play offers, a newer shell, and the version dismissed (logic/appUpdate)
    const notice = new UpdateNotice(appStoreBuild);
    onMount(() => void notice.load());

    // One dismissible sheet for both reasons a newer version may be waiting.
    let available = $derived(notice.version(checker.versionState));

    const upgrade = androidUpgrade(appStoreBuild);
</script>

<!--
    A major bump: this shell cannot run the new bundle, so there is nothing to
    dismiss to. Safe to block only because the release-train runbook requires
    the store update to be live and rolled out BEFORE the website announces a
    major, so the button always leads somewhere.
-->
{#if checker.versionState.kind === "incompatible"}
    <Sheet>
        <Column gap={"xl"} padding={"xxl"}>
            <Overview colour={"primary"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.requiredTitle")} />
            </Overview>
            <BodySmall width={"hug"} fontWeight={"bold"}>
                <Translatable
                    resourceKey={i18nKey("nativeUpdate.requiredMessage", {
                        version: checker.versionState.available.toText(),
                    })} />
            </BodySmall>

            <Button onClick={() => openUrl({ url: upgrade.url })} secondary>
                <Translatable resourceKey={i18nKey(upgrade.label)} />
            </Button>
        </Column>
    </Sheet>
{/if}

<!--
    A minor bump that Play now offers to this store build, or a release with
    native changes this shell lacks. The app works perfectly well on what it
    has, so this is dismissible. Passing onDismiss is what makes SheetWrapper
    honour the drag handle, backdrop and Escape.
-->
{#if available !== undefined}
    {@const version = available}
    <Sheet onDismiss={() => notice.dismiss(version)}>
        <Column gap={"xl"} padding={"xxl"}>
            <Overview colour={"primary"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.availableTitle")} />
            </Overview>
            <BodySmall width={"hug"} fontWeight={"bold"}>
                <Translatable
                    resourceKey={i18nKey("nativeUpdate.availableMessage", {
                        version,
                    })} />
            </BodySmall>

            <Button onClick={() => openUrl({ url: upgrade.url })} secondary>
                <Translatable resourceKey={i18nKey(upgrade.label)} />
            </Button>
        </Column>
    </Sheet>
{/if}

{#if checker.versionState.kind === "out_of_date"}
    <Sheet>
        <Column gap={"xl"} padding={"xxl"}>
            <Overview colour={"primary"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.downloadingTitle")} />
            </Overview>
            <BodySmall width={"hug"} fontWeight={"bold"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.downloadingMessage")} />
            </BodySmall>

            <Progress
                colour={ColourVars.primary}
                size={"1rem"}
                percent={checker.versionState.downloadProgress} />

            <Button
                disabled={checker.versionState.downloadProgress < 100}
                onClick={() => checker.reload()}
                secondary>
                <Translatable resourceKey={i18nKey("nativeUpdate.reload")} />
            </Button>
        </Column>
    </Sheet>
{/if}
