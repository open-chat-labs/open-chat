<!-- A public poll's who-voted list (the library's PollVotesList), in a sheet, as the web's
     PollVotesDialog shows it.
     TODO(design): the design has no who-voted list. -->
<script lang="ts">
    import PollVotesList from "@openchat/ui/src/features/components/PollVotesList.svelte";
    import BottomSheet from "@openchat/ui/src/native/BottomSheet.svelte";
    import type { PollVotesList as PollVotes } from "@src/logic/conversation/pollVote";
    import { _ } from "svelte-i18n";

    type Props = {
        /** None keeps the sheet closed. */
        votes: PollVotes | undefined;
        onClose: () => void;
    };

    let { votes, onClose }: Props = $props();

    // the last votes shown stay while the sheet slides away
    let lastShown: PollVotes | undefined;
    const shown = $derived.by(() => {
        if (votes !== undefined) lastShown = votes;
        return lastShown;
    });

    const answers = $derived(
        (shown?.answers ?? []).map((answer) => ({
            ...answer,
            count: $_("poll.totalVotes", { values: { total: answer.votes.toString() } }),
        })),
    );
</script>

<BottomSheet open={votes !== undefined} {onClose} title={$_("poll.app.viewPollVotesTitle")}>
    <div class="body">
        <PollVotesList question={shown?.question} {answers} />
    </div>
</BottomSheet>

<style lang="scss">
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding-bottom: calc(var(--safe-bottom) + 16px);
    }
</style>
