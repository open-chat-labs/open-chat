<!-- A group's or channel's quick panel while it loads (#10779): the library's GroupPanel itself, in
     its loading state (its cover with Close or back, the pills and the online card real; the
     picture, the name, the byline, the about and the members shimmering). GroupPanelView shows it
     while its chat isn't known yet, and the right column while the panel's code loads. Library
     parts only. -->
<script lang="ts">
    import GroupPanel from "@openchat/ui/src/features/components/GroupPanel.svelte";
    import type { GroupPanelScope } from "../app/regionSkeleton";

    interface Props {
        scope: GroupPanelScope;
        back?: boolean;
        onClose?: () => void;
    }

    let { scope, back = false, onClose }: Props = $props();
</script>

<GroupPanel
    title=""
    ownerHandle=""
    {scope}
    quick
    loading
    membersLoading
    {back}
    storageKey=""
    {onClose} />
