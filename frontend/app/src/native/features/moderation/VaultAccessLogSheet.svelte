<!-- The vault access log of a moderation report's media, from its card (#11014): who quarantined,
     viewed and decided, in order of time, every page of it (logic/moderation's VaultAccessLog, as
     the web dialog). Readable by designated vault reviewers only: anyone else gets the failure
     line.
     TODO(design): the design has no access log; a sheet (notes §1) with the web dialog's words. -->
<script lang="ts">
    import { allUsersStore, type OpenChat } from "@client";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import type { ReportCardDialog } from "@src/logic/moderation/moderationReportCard.svelte";
    import { VaultAccessLog } from "@src/logic/moderation/vaultAccessLog.svelte";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";

    type Props = {
        /** The log to show; none keeps the sheet closed. */
        sheet: Extract<ReportCardDialog, { kind: "vault_access_log" }> | undefined;
        onClose: () => void;
    };

    let { sheet, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");

    // loaded afresh each opening, kept while the sheet slides away
    let accessLog = $state<VaultAccessLog>();
    $effect.pre(() => {
        if (sheet === undefined) return;
        const log = new VaultAccessLog(client, sheet.blobReferences);
        accessLog = log;
        void log.load();
    });
</script>

<BottomSheet open={sheet !== undefined} {onClose} title={$_("vaultLog.title")}>
    {#if accessLog !== undefined}
        <div class="body">
            {#if accessLog.loading}
                <p class="text">{$_("vaultLog.loading")}</p>
            {:else if accessLog.failed}
                <p class="text error">{$_("vaultLog.failed")}</p>
            {:else if accessLog.entries.length === 0}
                <p class="text">{$_("vaultLog.empty")}</p>
            {:else}
                <ol class="entries">
                    {#each accessLog.entries as entry (`${entry.canisterId}-${entry.index}`)}
                        <li class="entry">
                            <span class="time">
                                {new Date(Number(entry.timestamp)).toLocaleString()}
                            </span>
                            <span class="text">
                                {entry.event}
                                {#if entry.userId !== undefined}
                                    ({$allUsersStore.get(entry.userId)?.username ??
                                        $_("vaultLog.unknownUser")})
                                {/if}
                            </span>
                        </li>
                    {/each}
                </ol>
            {/if}
        </div>
    {/if}
</BottomSheet>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: var(--space-4) var(--space-16) calc(var(--safe-bottom) + 16px);
    }

    .entries {
        display: flex;
        flex-direction: column;
        gap: var(--space-12);
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .entry {
        display: flex;
        flex-direction: column;
        gap: var(--space-2);
    }

    .time {
        font: var(--weight-regular) text-size(12px) / 1.4 var(--font-sans);
        color: var(--ink-4);
    }

    .text {
        margin: 0;
        font: var(--weight-regular) text-size(15px) / 1.45 var(--font-sans);
        color: var(--ink-2);
        overflow-wrap: anywhere;
    }

    .error {
        color: var(--status-danger);
    }
</style>
