<!-- One of the start's ways in, as a card (native design notes §3.1, Welcome Back Options 1a): an icon
     tile, what it is, and a line about it when there's one; a wallet's own logo for its icon. A
     spinner in place of the chevron while its sign-in is under way. -->
<script lang="ts">
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";

    type Props = {
        label: string;
        sub?: string;
        /** An icon of the library's. */
        icon: string;
        /** An image in place of the icon. */
        image?: string;
        /** The main way in: its tile in the accent colour. */
        accent?: boolean;
        /** A word beside the label. */
        badge?: string;
        busy?: boolean;
        disabled?: boolean;
        onClick: () => void;
    };

    let {
        label,
        sub,
        icon,
        image,
        accent = false,
        badge,
        busy = false,
        disabled = false,
        onClick,
    }: Props = $props();
</script>

<button type="button" class="way" {disabled} aria-busy={busy} onclick={onClick}>
    <span class="tile" class:accent>
        {#if image !== undefined}
            <img src={image} alt="" />
        {:else}
            <span class="glyph" style:mask="var(--icon-{icon}) center/contain no-repeat"></span>
        {/if}
    </span>
    <span class="text">
        <span class="label">
            {label}
            {#if badge !== undefined}<span class="badge">{badge}</span>{/if}
        </span>
        {#if sub !== undefined}<span class="sub">{sub}</span>{/if}
    </span>
    {#if busy}
        <span class="busy"><Spinner /></span>
    {:else}
        <span class="chevron"></span>
    {/if}
</button>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .way {
        display: flex;
        align-items: center;
        gap: var(--space-14);
        padding: var(--space-16);
        border: 0;
        border-radius: 20px;
        background: var(--overlay-1);
        color: var(--ink);
        text-align: start;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;

        &:active:not(:disabled) {
            background: var(--overlay-2);
        }

        &:disabled {
            cursor: default;
            opacity: 0.6;
        }

        &:focus-visible {
            @include focus-ring;
        }
    }

    .tile {
        flex: none;
        width: 48px;
        height: 48px;
        border-radius: var(--radius-lg);
        @include flex-center;
        background: var(--overlay-2);
        color: var(--ink);

        &.accent {
            background: var(--accent);
            color: var(--on-accent);
        }
    }

    .glyph {
        width: 22px;
        height: 22px;
        background: currentColor;
    }

    img {
        width: 28px;
        height: 28px;
    }

    .text {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    .label {
        display: flex;
        align-items: center;
        gap: var(--space-8);
        font: var(--weight-bold) text-size(16px) / 1.2 var(--font-sans);
    }

    .badge {
        height: 20px;
        padding: 0 7px;
        border-radius: var(--radius-pill);
        display: inline-flex;
        align-items: center;
        background: var(--accent-soft);
        color: var(--accent-bright);
        font: var(--weight-semibold) text-size(11px) / 1 var(--font-sans);
    }

    .sub {
        font: var(--weight-medium) text-size(13px) / 1.45 var(--font-sans);
        color: var(--ink-3);
        text-wrap: pretty;
    }

    .chevron {
        @include icon(chevron-right, 14px, var(--ink-4));

        &:dir(rtl) {
            transform: scaleX(-1);
        }
    }

    .busy {
        flex: none;
        display: flex;
        width: 20px;
        height: 20px;
    }
</style>
