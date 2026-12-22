<!-- Tells a suspended user so as the app starts (#11206), as the old UI does: the notice the
     composer's "Account suspended" opens (SuspendedSheet), over whatever is showing. When it shows
     is logic/moderation's SuspendedAtStart. -->
<script lang="ts">
    import { suspendedUserStore } from "@client";
    import { SuspendedAtStart } from "@src/logic/moderation/suspension.svelte";
    import { untrack } from "svelte";
    import SuspendedSheet from "../features/conversation/SuspendedSheet.svelte";
    import { useOverlay, type Overlays } from "./overlays.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const notice = new SuspendedAtStart();
    const open = $derived(notice.shows($suspendedUserStore));

    useOverlay(
        untrack(() => overlays),
        () => open,
        () => notice.close(),
    );
</script>

<SuspendedSheet {open} onClose={() => notice.close()} />
