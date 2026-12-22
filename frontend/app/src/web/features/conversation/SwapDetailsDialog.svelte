<!-- A swap offer's details, as the old trees' P2PSwapProgress: how far it got, step by step (who
     took it, the escrow's transfers in and out), and how it ended.
     TODO(design): the design has no swap details dialog; built from DialogShell and
     ProgressTimeline. The old trees link each transfer to its transaction; ProgressTimeline's
     steps are plain text, so these don't. -->
<script lang="ts">
    import DialogShell from "@openchat/ui/src/lib/components/DialogShell.svelte";
    import ProgressTimeline, {
        type TimelineStep,
    } from "@openchat/ui/src/lib/components/ProgressTimeline.svelte";

    interface Props {
        title: string;
        steps: TimelineStep[];
        onClose: () => void;
    }

    let { title, steps, onClose }: Props = $props();
</script>

<DialogShell {title} width={440} height="auto" {onClose}>
    <ProgressTimeline {steps} showBar={false} density="compact" />
</DialogShell>
