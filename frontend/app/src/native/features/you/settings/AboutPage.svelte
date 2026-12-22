<!-- You → About OpenChat: the version running (on Android also the installed app's, which differs
     once an update has been downloaded, as the old native app's About shows it), and the website's
     About pages in the web profile's groups, which the apps open in the browser (shell/onWeb). -->
<script lang="ts">
    import { isAndroidTauriApp, isIosTauriApp, type OpenChat } from "@client";
    import {
        ABOUT_GROUPS,
        ABOUT_LINKS,
    } from "@openchat/ui/src/features/components/ProfileDialog.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import { ABOUT_PAGES } from "@src/logic/profile/aboutPages";
    import { websiteVersion } from "@src/utils/openchatClient";
    import { getContext, onMount } from "svelte";
    import { _ } from "svelte-i18n";
    import { getShellVersion } from "tauri-plugin-oc-api";
    import { openOnWeb, websiteOpener } from "../../../shell/onWeb";

    const client = getContext<OpenChat>("client");

    const platform = isAndroidTauriApp() ? "Android" : isIosTauriApp() ? "iOS" : "Web";
    let shellVersion = $state<string>();
    onMount(() => {
        if (!isAndroidTauriApp()) return;
        getShellVersion()
            .then((v) => (shellVersion = v))
            .catch((err) => console.warn("Unable to get the app's version", err));
    });

    const groups = ABOUT_GROUPS.map((g) => ({
        ...g,
        keys: g.keys.filter((k) => ABOUT_PAGES.includes(k)),
    })).filter((g) => g.keys.length > 0);

    function open(page: string) {
        openOnWeb(`/${page}`, client.canonicalOrigin(), websiteOpener(client.isNativeApp()));
    }
</script>

<SettingsGroup>
    <SettingsLink readOnly label={platform} value={`v${websiteVersion}`} onClick={() => {}} />
    {#if shellVersion !== undefined}
        <SettingsLink readOnly label="Shell" value={`v${shellVersion}`} onClick={() => {}} />
    {/if}
</SettingsGroup>

{#each groups as group (group.label)}
    <SettingsGroup label={$_(group.label)}>
        {#each group.keys as page (page)}
            <SettingsLink
                icon={ABOUT_LINKS[page][1]}
                label={$_(ABOUT_LINKS[page][0])}
                onClick={() => open(page)} />
        {/each}
    </SettingsGroup>
{/each}
