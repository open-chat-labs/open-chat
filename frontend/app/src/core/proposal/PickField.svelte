<!-- What a proposal is about, on its form (#11199): a labelled chip that takes the choice back once it's
     made, and until then whatever finds one (children).
     TODO(design): the design has no proposal form; the library's chip. -->
<script lang="ts">
    import UserChip from "@openchat/ui/src/lib/components/UserChip.svelte";
    import type { ComponentProps, Snippet } from "svelte";

    interface Props {
        label: string;
        chosen: Pick<ComponentProps<typeof UserChip>, "label" | "photoUrl" | "color"> | undefined;
        disabled: boolean;
        onClear: () => void;
        children: Snippet;
    }

    let { label, chosen, disabled, onClear, children }: Props = $props();
</script>

<div class="pick">
    <span class="label">{label}</span>
    {#if chosen !== undefined}
        <div class="chosen">
            <UserChip {...chosen} showRemove={!disabled} onRemove={onClear} />
        </div>
    {:else}
        {@render children()}
    {/if}
</div>

<style lang="scss">
    .pick {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .label {
        font: var(--weight-semibold) var(--text-md) / 1.2 var(--font-sans);
        color: var(--ink-2);
    }

    .chosen {
        display: flex;
    }
</style>
