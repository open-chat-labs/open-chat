<!-- You → User stats: what the web's profile shows in its stats (logic/profile/stats), as the
     kit's rows: the minutes online this month and last, the messages sent by type, reactions,
     replies, poll votes and deleted messages, and the messages reported. The client keeps them up
     to date (userMetricsStore, minutesOnlineStore). -->
<script lang="ts">
    import { minutesOnlineStore, userMetricsStore } from "@client";
    import SettingsGroup from "@openchat/ui/src/native/SettingsGroup.svelte";
    import SettingsLink from "@openchat/ui/src/native/SettingsLink.svelte";
    import { statsProps } from "@src/logic/profile/stats";
    import { _, locale } from "svelte-i18n";

    const stats = $derived(statsProps($userMetricsStore, $minutesOnlineStore));
    const sent = $derived(stats.messageMix.reduce((total, m) => total + m.count, 0));

    const number = (n: number) => n.toLocaleString($locale ?? "en");
    const minutes = (n: number) => `${number(n)} ${$_("ui.profileDialog.stats.minutesUnit")}`;
    const none = () => {};
</script>

<SettingsGroup>
    <SettingsLink
        readOnly
        label={$_("ui.profileDialog.stats.onlineThisMonth")}
        help={$_("ui.profileDialog.stats.lastMonth", {
            values: { amount: minutes(stats.onlineMinutesPrev) },
        })}
        value={minutes(stats.onlineMinutes)}
        onClick={none} />
</SettingsGroup>

<SettingsGroup label={$_("ui.profileDialog.stats.messagesSent")}>
    <SettingsLink
        readOnly
        label={$_("ui.profileDialog.stats.messagesSent")}
        value={number(sent)}
        onClick={none} />
    {#each stats.messageMix as type (type.label)}
        <SettingsLink readOnly label={$_(type.label)} value={number(type.count)} onClick={none} />
    {/each}
</SettingsGroup>

<SettingsGroup>
    {#each stats.engagement as kind (kind.label)}
        <SettingsLink readOnly label={$_(kind.label)} value={number(kind.count)} onClick={none} />
    {/each}
</SettingsGroup>

<SettingsGroup note={$_("ui.profileDialog.stats.reportedNote")}>
    <SettingsLink
        readOnly
        label={$_("ui.profileDialog.stats.reported")}
        value={number(stats.reported)}
        onClick={none} />
</SettingsGroup>
