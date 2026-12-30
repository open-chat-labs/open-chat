<!-- You → Appearance (native design notes §3.11): Mode (Light, Dark, System), the accent, the
     text size and the app's language. The same stored settings as Welcome's Appearance menu and
     language sheet and the web's profile (themeType, accentStore, fontScaleStore, setLocale), so each shows what the others picked; System follows
     the phone's light and dark live. The text size scales every size in the app (--text-scale),
     on top of the phone's own text size (#11006: the design's "Chat text size"). In a browser,
     "Switch to desktop site" stores that choice on this device and reloads (logic/layout/siteSwitch),
     and so does "Use the classic interface", in the apps too. -->
<script lang="ts">
    import { fontScaleStore } from "@client";
    import { languageCode, setLocale, supportedLanguagesByCode } from "@i18n/i18n";
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import SettingsSegmented from "@openchat/ui/src/native/SettingsSegmented.svelte";
    import SettingsSwatches from "@openchat/ui/src/native/SettingsSwatches.svelte";
    import { PAGE_ACCENTS } from "@openchat/ui/src/pages/types";
    import {
        FONT_SIZES,
        fontScaleFor,
        fontSizeOf,
        THEME_PREFS,
        themePrefOf,
    } from "@src/logic/profile/appearance";
    import { switchSite, useSiteSwitch } from "@src/logic/layout/siteSwitch";
    import { accentStore } from "@theme/accent";
    import { themeType } from "@theme/themes";
    import { _, locale } from "svelte-i18n";
    import { useOverlay } from "../../../shell/overlays.svelte";
    import type { ScreenContext } from "../../app/screens";
    import ClassicInterface from "../../ClassicInterface.svelte";
    import LanguageSheet from "../../start/LanguageSheet.svelte";

    let { context }: { context: ScreenContext } = $props();

    const modes = $derived(THEME_PREFS.map((mode) => $_(`native.start.appearance.${mode}`)));
    const mode = $derived(THEME_PREFS.indexOf(themePrefOf($themeType)));

    const swatches = $derived(
        PAGE_ACCENTS.map((accent) => ({
            id: accent,
            label: $_(`native.start.appearance.accents.${accent}`),
            colour: `var(--swatch-${accent})`,
        })),
    );

    const sizes = $derived(FONT_SIZES.map((size) => $_(`native.you.appearance.sizes.${size}`)));
    const size = $derived(FONT_SIZES.indexOf(fontSizeOf($fontScaleStore)));

    const language = $derived(languageCode($locale));
    let pickingLanguage = $state(false);
    const closeLanguage = () => (pickingLanguage = false);
    useOverlay(context.overlays, () => pickingLanguage, closeLanguage);

    // none in the apps
    const siteSwitch = useSiteSwitch();
</script>

<SettingsGroup label={$_("native.start.appearance.theme")}>
    <SettingsSegmented
        label={$_("native.you.appearance.mode")}
        options={modes}
        selected={mode}
        onSelect={(i) => themeType.set(THEME_PREFS[i])} />
    <SettingsSwatches
        label={$_("native.start.appearance.accent")}
        {swatches}
        selected={$accentStore}
        onSelect={(id) => accentStore.set(PAGE_ACCENTS.find((a) => a === id) ?? $accentStore)} />
</SettingsGroup>

<SettingsGroup label={$_("native.you.appearance.text")} note={$_("native.you.appearance.textNote")}>
    <SettingsSegmented
        label={$_("native.you.appearance.textSize")}
        options={sizes}
        selected={size}
        onSelect={(i) => fontScaleStore.set(fontScaleFor(FONT_SIZES[i], $fontScaleStore))} />
</SettingsGroup>

<!-- TODO(design): the design has no row for it -->
<SettingsGroup>
    <SettingsLink
        label={$_("native.start.language.title")}
        value={supportedLanguagesByCode[language]?.name}
        onClick={() => (pickingLanguage = true)} />
</SettingsGroup>

{#if siteSwitch === "desktop"}
    <!-- TODO(design): the design has no row for it -->
    <SettingsGroup>
        <SettingsAction
            label={$_("layoutSwitch.toDesktopSite")}
            help={$_("layoutSwitch.toDesktopSiteHelp")}
            icon="device"
            onClick={() => switchSite("desktop")} />
    </SettingsGroup>
{/if}

<ClassicInterface />

<LanguageSheet
    open={pickingLanguage}
    onClose={closeLanguage}
    title={$_("native.start.language.title")}
    selected={(code) => code === language}
    onPick={(code) => {
        void setLocale(code);
        closeLanguage();
    }} />
