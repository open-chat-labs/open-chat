<!-- You → Notifications (native design notes §3.11). In the apps, the master switch is this device's
     push (utils/native/push_device): off unregisters this device, and it stays unregistered through
     sign-out and sign-in until it's switched back on. In a phone's browser, it's web push's, as the
     web's profile has it (logic/profile/notifications): on asks for the browser's permission, off
     stops offering them. The backend has no per-kind choices (direct chats, groups, communities,
     mentions only) nor lock-screen options, so those aren't here. -->
<script lang="ts">
    import {
        askForNotificationPermission,
        notificationStatus,
        setSoftDisabled,
        type OpenChat,
    } from "@client";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsSwitch from "@openchat/ui/src/native/SettingsSwitch.svelte";
    import { notificationSwitch, setNotifications } from "@src/logic/profile/notifications";
    import { pushOff, switchPush } from "@src/utils/native/push_device";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    const client = getContext<OpenChat>("client");
    const app = client.isNativeApp();

    const shown = $derived(notificationSwitch($notificationStatus));

    function change(on: boolean) {
        void setNotifications(on, $notificationStatus, {
            ask: askForNotificationPermission,
            softDisable: setSoftDisabled,
        });
    }
</script>

{#if app}
    <SettingsGroup>
        <SettingsSwitch
            label={$_("native.you.notifications.title")}
            help={$_("native.you.notifications.help")}
            on={!$pushOff}
            onChange={(on) => void switchPush(client, on)} />
    </SettingsGroup>
{:else if shown.kind === "switch"}
    <SettingsGroup>
        <SettingsSwitch
            label={$_("native.you.notifications.title")}
            help={$_("native.you.notifications.help")}
            on={shown.on}
            onChange={change} />
    </SettingsGroup>
{:else}
    <SettingsGroup
        note={$_(
            shown.kind === "blocked"
                ? "native.you.notifications.blocked"
                : "native.you.notifications.phone",
        )}>
        <SettingsSwitch
            label={$_("native.you.notifications.title")}
            help={$_("native.you.notifications.help")}
            on={false}
            disabled
            onChange={() => {}} />
    </SettingsGroup>
{/if}
