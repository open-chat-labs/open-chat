<script lang="ts">
    // Tells users on a pre-rename install that their app is a dead end
    // (logic/appUpdate's LegacyInstall says when, and why).
    import { LegacyInstall } from "@src/logic/appUpdate/updateNotices.svelte";
    import { ANDROID_APK_URL } from "@src/utils/urls";
    import { BodySmall, Button, Column, Overview, Sheet } from "component-lib";
    import { onMount } from "svelte";
    import { openUrl } from "tauri-plugin-oc-api";
    import { i18nKey } from "../i18n/i18n";
    import Translatable from "@shared_components/Translatable.svelte";

    const legacy = new LegacyInstall();
    onMount(() => void legacy.check());
    const show = $derived(legacy.show);
</script>

{#if show}
    <Sheet onDismiss={() => legacy.dismiss()}>
        <Column gap={"xl"} padding={"xxl"}>
            <Overview colour={"primary"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.reinstallTitle")} />
            </Overview>
            <BodySmall width={"hug"} fontWeight={"bold"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.reinstallMessage")} />
            </BodySmall>
            <BodySmall width={"hug"}>
                <Translatable resourceKey={i18nKey("nativeUpdate.reinstallUninstallOld")} />
            </BodySmall>

            <Button onClick={() => openUrl({ url: ANDROID_APK_URL })} secondary>
                <Translatable resourceKey={i18nKey("nativeUpdate.reinstallDownload")} />
            </Button>
        </Column>
    </Sheet>
{/if}
