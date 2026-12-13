<!-- A public poll's who-voted list (the library's PollVotesList), as the old mobile tree's
     PollPublicVotes. TODO(design): the design has no who-voted list. -->
<script lang="ts">
    import PollVotesList from "@openchat/ui/src/features/components/PollVotesList.svelte";
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import type { PollVotesList as PollVotes } from "@src/logic/conversation/pollVote";
    import { _ } from "svelte-i18n";

    interface Props {
        votes: PollVotes;
        onClose: () => void;
    }

    let { votes, onClose }: Props = $props();

    const answers = $derived(
        votes.answers.map((answer) => ({
            ...answer,
            count: $_("poll.totalVotes", { values: { total: answer.votes.toString() } }),
        })),
    );
</script>

<DialogShell title={$_("poll.app.viewPollVotesTitle")} width={440} flush {onClose}>
    <PollVotesList question={votes.question} {answers} />
</DialogShell>
