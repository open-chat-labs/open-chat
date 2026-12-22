<!-- A builder's choice chip (the prototype's pill chips): a length, a price, a claim restriction.
     Picked, it takes the accent. `fit`: as wide as its label (a row that wraps), else as wide as its
     grid cell. -->
<script lang="ts">
    import type { Snippet } from "svelte";

    type Props = {
        on: boolean;
        /** One of a group (a radio), or any number (a checkbox). */
        role?: "radio" | "checkbox";
        fit?: boolean;
        disabled?: boolean;
        onClick: () => void;
        children: Snippet;
    };

    let { on, role = "radio", fit = false, disabled = false, onClick, children }: Props = $props();
</script>

<button
    type="button"
    class="chip"
    class:on
    class:fit
    {role}
    aria-checked={on}
    {disabled}
    onclick={onClick}
>
    {@render children()}
</button>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .chip {
        all: unset;
        display: flex;
        align-items: center;
        justify-content: center;
        height: 40px;
        padding: 0 var(--space-4);
        white-space: nowrap;
        border-radius: var(--radius-pill);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
        font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
        letter-spacing: -0.01em;
        color: var(--ink-2);
        cursor: pointer;
        user-select: none;

        &.fit {
            height: 38px;
            padding: 0 13px;
        }

        &.on {
            background: var(--accent-soft);
            box-shadow: inset 0 0 0 1.5px var(--accent);
            color: var(--accent-bright);
        }

        &:disabled {
            opacity: 0.4;
            cursor: default;
        }

        &:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }
    }
</style>
