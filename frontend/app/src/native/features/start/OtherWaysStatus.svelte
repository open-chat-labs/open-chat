<!-- Where a sign-in with one of the website's other methods has got to (OtherWays): what to do in its
     window or wallet, or why the last one failed. -->
<script lang="ts">
    import type { OtherWays } from "@src/logic/auth/otherWays.svelte";
    import { _ } from "svelte-i18n";
    import { otherWayWait } from "./start.adapter";

    let { ways }: { ways: OtherWays } = $props();

    // a wallet is only waited on once it's picked: until then its wallets are loading
    const wait = $derived(
        ways.waiting === undefined
            ? undefined
            : otherWayWait(ways.waiting, ways.wallet !== undefined),
    );
</script>

{#if ways.failure !== undefined}
    <p class="error" role="alert">{ways.failure}</p>
{:else if wait !== undefined}
    <p role="status">{$_(wait)}</p>
{/if}

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    p {
        margin: 0;
        padding: 0 var(--space-6);
        font: var(--weight-medium) text-size(13px) / 1.45 var(--font-sans);
        color: var(--ink-3);

        &.error {
            color: var(--status-danger);
        }
    }
</style>
