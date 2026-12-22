<!-- A group's owner moves it into a community, from its details' Manage, on the calls the web's
     dialogs make (ConvertGroupDialogScreen, ImportGroupDialogScreen):
     - Convert to community: a small alert that says what happens and that it can't be undone, then
       the conversion (the alert waits, as it can take a while) and on to the new community;
     - Import into community: a sheet of the communities the user owns (importTargets), then an
       alert to confirm the one picked, the import, and on to the community.
     A failure says so in a toast and leaves the group as it was.
     TODO(design): neither is in the design; a picker sheet and small alerts (notes §1). -->
<script lang="ts">
    import {
        communitiesStore,
        defaultChatRules,
        type CommunitySummary,
        type GroupChatSummary,
        type OpenChat,
    } from "@client";
    import Avatar from "@openchat/ui/src/lib/components/Avatar.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import NativeAlert from "@openchat/ui/src/native/NativeAlert.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { importTargets } from "@src/logic/communities/importTargets";
    import { swatchFor } from "@src/logic/swatch";
    import { navigate } from "@src/utils/navigation";
    import { getContext, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import { useOverlay } from "../../shell/overlays.svelte";
    import type { ScreenContext } from "../app/screens";

    type Props = {
        group: GroupChatSummary;
        /** What's under way: none keeps everything closed. */
        moving: "convert" | "import" | undefined;
        context: ScreenContext;
        onClose: () => void;
    };

    let { group, moving, context, onClose }: Props = $props();

    const client = getContext<OpenChat>("client");
    const overlays = untrack(() => context.overlays);

    const owned = $derived(importTargets($communitiesStore.values()));
    // the community picked to import into, confirmed in the alert
    let picked = $state<CommunitySummary>();
    let busy = $state(false);

    const picking = $derived(moving === "import" && picked === undefined);
    useOverlay(overlays, () => moving !== undefined, close);

    function close() {
        if (busy) return;
        picked = undefined;
        onClose();
    }

    async function convert() {
        busy = true;
        const outcome = await client.convertGroupToCommunity(group, defaultChatRules("community"));
        busy = false;
        close();
        if (outcome.kind === "failed") {
            context.toast(interpolateNewUi($_, outcome.message));
            return;
        }
        context.toast($_("native.details.convert.done", { values: { name: group.name } }));
        navigate(`/community/${outcome.channelId.communityId}`);
    }

    async function importInto(community: CommunitySummary) {
        busy = true;
        const outcome = await client.importToCommunity(group.id, community.id);
        busy = false;
        close();
        if (outcome.kind === "failed") {
            context.toast(interpolateNewUi($_, outcome.message));
            return;
        }
        context.toast(
            $_("native.details.import.done", {
                values: { group: group.name, community: community.name },
            }),
        );
        navigate(`/community/${outcome.channelId.communityId}`);
    }
</script>

<NativeAlert
    open={moving === "convert"}
    title={$_("native.details.convert.title", { values: { name: group.name } })}
    message={$_("native.details.convert.message")}
    confirmLabel={$_("native.details.convert.confirm")}
    cancelLabel={$_("cancel")}
    danger
    {busy}
    onConfirm={() => void convert()}
    onClose={close} />

<BottomSheet open={picking} onClose={close} title={$_("native.details.import.title")}>
    <div class="list">
        <span class="label">{$_("native.details.import.pick")}</span>
        {#each owned as community (community.id.communityId)}
            <button type="button" class="row" onclick={() => (picked = community)}>
                <Avatar
                    size={40}
                    shape="squircle"
                    url={community.avatar.blobUrl}
                    color={swatchFor(community.id.communityId)} />
                <span class="name">{community.name}</span>
            </button>
        {/each}
    </div>
</BottomSheet>

<NativeAlert
    open={picked !== undefined}
    title={$_("native.details.import.confirmTitle", {
        values: { group: group.name, community: picked?.name ?? "" },
    })}
    message={$_("native.details.import.message")}
    confirmLabel={$_("native.details.import.confirm")}
    cancelLabel={$_("cancel")}
    danger
    {busy}
    onConfirm={() => picked !== undefined && void importInto(picked)}
    onClose={close} />

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    // picker rows, 6px apart (notes §1 Spacing)
    .list {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
        padding: var(--space-4) var(--space-8) calc(var(--safe-bottom) + 16px);
    }

    .label {
        padding: var(--space-8) var(--space-12) var(--space-4);
        font: var(--weight-semibold) text-size(11.5px) / 1 var(--font-mono);
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: var(--ink-4);
    }

    .row {
        display: flex;
        align-items: center;
        gap: var(--space-12);
        min-height: 60px;
        padding: var(--space-8) var(--space-10);
        border: 0;
        border-radius: 14px;
        background: none;
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active {
            background: var(--overlay-1);
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .name {
        flex: 1;
        min-width: 0;
        font: var(--weight-semibold) text-size(15px) / 1.2 var(--font-sans);
        @include truncate;
    }
</style>
