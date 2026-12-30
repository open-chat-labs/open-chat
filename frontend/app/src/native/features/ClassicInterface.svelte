<!-- "Use the classic interface" (#11530, logic/layout/siteSwitch), in You → Appearance and, for someone
     who can't sign in with what this UI offers, on Welcome back. -->
<script lang="ts">
    import SettingsAction from "@openchat/ui/src/native/SettingsAction.svelte";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import { switchInterface, useInterfaceSwitch } from "@src/logic/layout/siteSwitch";
    import { _ } from "svelte-i18n";
    import { releaseSystemBack } from "../shell/systemBack";

    const offered = useInterfaceSwitch();
</script>

{#if offered === "classic"}
    <!-- TODO(design): the design has no row for it -->
    <SettingsGroup>
        <SettingsAction
            label={$_("layoutSwitch.toClassic")}
            help={$_("layoutSwitch.toClassicHelp")}
            icon="device"
            onClick={() => switchInterface("classic", releaseSystemBack)} />
    </SettingsGroup>
{/if}
