<!-- A region's screen (screens.ts): loaded the first time it shows (a spinner meanwhile) and kept, an
     error with a retry if it doesn't load, or a placeholder for a kind whose screen isn't built yet. -->
<script lang="ts" generics="R extends { kind: string }">
    import EmptyState from "@openchat/ui/src/lib/components/EmptyState.svelte";
    import Spinner from "@openchat/ui/src/lib/components/Spinner.svelte";
    import { getContext, untrack, type Component, type Snippet } from "svelte";
    import type { OpenChat } from "@client";
    import { _ } from "svelte-i18n";
    import Placeholder from "./Placeholder.svelte";
    import RegionSkeleton from "./RegionSkeleton.svelte";
    import { regionSkeleton, skeletonClosesPanel, skeletonDrawsOwnBack } from "./regionSkeleton";
    import { closeRightColumn, panelCloseAction } from "./rightPanel";
    import { CARRY_MS, carriedWait } from "./skeletonWait";
    import {
        regionSummary,
        screenLoader,
        type ScreenContext,
        type ScreenProps,
        type Screens,
    } from "./screens";

    type Props = {
        region: R;
        screens: Screens<R>;
        context: ScreenContext;
        /** Which column, so placeholders can be told apart (both can be "wallet"). */
        column: "left" | "middle" | "right";
        /**
         * Shown over a placeholder, and over a screen loading or that failed to load: the buttons
         * the screen will have (Back, the panel toggle), so there's a way out meanwhile.
         */
        toolbar?: Snippet;
    };

    let { region, screens, context, column, toolbar }: Props = $props();

    const client = getContext<OpenChat>("client");

    // a right-column panel's skeleton keeps its Close / back live while the panel's code loads,
    // doing what the panel's does (panelCloseAction): on a narrow window it's the only way out
    function closePanel() {
        const back = "back" in region && region.back === true;
        if (panelCloseAction(back) === "back") client.popRightPanelHistory();
        else closeRightColumn(context.rightColumn);
    }

    type Loaded = { default: Component<ScreenProps<R>> };
    const load = $derived(screens[region.kind as R["kind"]] as (() => Promise<Loaded>) | undefined);
    const loader = $derived(load && screenLoader(load));
    const skeleton = $derived(
        regionSkeleton(column, region, { narrow: context.narrow, back: context.back }),
    );

    $effect(() => {
        const wanted = loader;
        untrack(() => wanted?.want());
    });

    // A screen that comes after its region's skeleton carries on its wait for a moment (its own
    // skeleton shows at once if the region's was showing, rather than going blank for the delay
    // again: skeletonWait); after that its own loads (another chat) wait as usual. The carry
    // always goes: after CARRY_MS, as the region's kind changes (a screen already loaded
    // carries nothing, carriedWait) and as the column goes. A skeleton keeps the wait it
    // mounted with (the library's pinSkeletonWait), so clearing it restarts none.
    // when the region (of this kind) started waiting: noted as it comes, not as it's read
    let waitStart = performance.now();
    let carry = $state("");
    // before the screen's DOM, so its first skeleton mounts with the carry
    $effect.pre(() => {
        void region.kind;
        waitStart = performance.now();
    });
    $effect.pre(() => {
        if (!loader?.module) return;
        const style = carriedWait(untrack(() => performance.now() - waitStart));
        carry = style;
        if (style === "") return;
        const timer = setTimeout(() => (carry = ""), CARRY_MS);
        return () => {
            clearTimeout(timer);
            carry = "";
        };
    });
</script>

<!-- a new kind is a new screen: the old one goes before the new region reaches it -->
{#key region.kind}
    {#if loader?.module}
        <div class="carry" style={carry}>
            <loader.module.default {region} {context} />
        </div>
    {:else}
        <div class="state">
            {#if !(loader !== undefined && !loader.failed && skeletonDrawsOwnBack(skeleton))}
                {@render toolbar?.()}
            {/if}
            {#if !loader}
                <Placeholder title="{column}: {region.kind}" detail={regionSummary(region)} />
            {:else if loader.failed}
                <!-- the chunk didn't load (a flaky network, or a deploy since the page loaded). The
                     browser keeps a failed import failed for the page's lifetime (importing it
                     again doesn't fetch it), so the retry reloads the page -->
                <div class="centred">
                    <EmptyState
                        preset="error"
                        title={$_("unexpectedError")}
                        body={$_("regionLoadFailed")}
                        actionLabel="ui.common.retry"
                        actionHandler={() => location.reload()} />
                </div>
            {:else if skeleton !== undefined}
                <!-- the list the screen will show, after the skeletons' delay (#10705) -->
                <RegionSkeleton
                    {skeleton}
                    onClose={skeletonClosesPanel(skeleton) ? closePanel : undefined} />
            {:else}
                <!-- a chunk that loads within a second (the usual case) shows no spinner -->
                <div class="centred"><Spinner delay={1000} /></div>
            {/if}
        </div>
    {/if}
{/key}

<style lang="scss">
    // lays nothing out: only carries the wait's custom properties down
    .carry {
        display: contents;
    }

    .state {
        position: relative;
        height: 100%;
    }

    .centred {
        display: grid;
        place-items: center;
        height: 100%;
    }
</style>
