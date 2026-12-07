<!-- A region's first frame while it waits (#10705): plain shapes in the places the screen's header,
     search, tabs and composer will be, and the shimmering rows, drawn at once from the eager chunk
     (only the library's small Skeleton), until the region's skeleton module (its real chrome) or
     the screen itself is there. Without it the region was blank while those downloaded together
     on a slow network. -->
<script lang="ts">
    import Skeleton from "@openchat/ui/src/lib/components/Skeleton.svelte";
    import MessagesSkeleton from "../conversation/MessagesSkeleton.svelte";
    import type { RegionSkeleton } from "./regionSkeleton";

    let { skeleton }: { skeleton: RegionSkeleton } = $props();
</script>

{#if skeleton.kind === "chats"}
    <div class="column list-column chats" aria-busy="true">
        <div class="head"><span class="bar title oc-loading-part"></span></div>
        <div class="field"></div>
        {#if skeleton.scope.kind !== "community"}<div class="field"></div>{/if}
        <Skeleton variant="chat" count={7} delay={300} />
    </div>
{:else if skeleton.kind === "conversation" || skeleton.kind === "thread"}
    <div class="column conversation" aria-busy="true">
        <div class="conversation-head">
            <span class="circle oc-loading-part"></span>
            <span class="lines"><span class="bar title oc-loading-part"></span><span class="bar sub oc-loading-part"></span></span>
        </div>
        {#if skeleton.kind === "thread"}<div class="root-card"></div>{/if}
        <MessagesSkeleton count={skeleton.kind === "thread" ? 3 : 8} />
        <div class="composer"><div class="composer-box"></div></div>
    </div>
{:else if skeleton.kind === "dmPanel" || skeleton.kind === "groupPanel"}
    <!-- DmPanel's and GroupPanel's quick panel: the cover, the picture over its edge, the name and
         the line under it, then the cards -->
    <div class="column panel-column" aria-busy="true">
        <div class="cover"></div>
        <span
            class="picture oc-loading-part"
            class:large={skeleton.kind === "dmPanel"}
            class:squircle={skeleton.kind === "groupPanel" && skeleton.scope === "group"}></span>
        <span class="bar title oc-loading-part"></span>
        <span class="bar sub oc-loading-part"></span>
        <div class="panel-card"></div>
        <div class="panel-card tall"></div>
    </div>
{:else if skeleton.kind === "wallet"}
    <!-- WalletPanel's: its header, the total's card, All activity's row, then the tokens -->
    <div class="column list-column" aria-busy="true">
        <div class="head"><span class="bar title oc-loading-part"></span></div>
        <div class="card"></div>
        <div class="field"></div>
        <Skeleton variant="token" count={5} delay={300} />
    </div>
{:else if skeleton.kind === "walletMain"}
    <!-- WalletMain's: its header, then the page's column with All activity's tabs and the rows -->
    <div class="column" aria-busy="true">
        <div class="page-head"></div>
        <div class="page">
            {#if skeleton.token === undefined}<div class="field"></div>{/if}
            <Skeleton variant="transaction" count={6} delay={300} />
        </div>
    </div>
{:else}
    <div class="column list-column" aria-busy="true">
        <div class="head"><span class="bar title oc-loading-part"></span></div>
        <div class="field"></div>
        <Skeleton variant="activity" count={7} delay={300} />
    </div>
{/if}

<style lang="scss">
    .column {
        height: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        background: var(--surface-1);
    }

    // ChatListPanel's: its header row, the search field (and the filter tabs), then the rows
    .list-column {
        gap: var(--space-10);
        padding: var(--space-10);
    }

    // the chat list's tabs and rows scroll together, a little further below the search
    // (ChatListPanel's scrollTabs)
    .chats > :global(:nth-child(3)) {
        margin-top: var(--space-8);
    }

    .head {
        display: flex;
        align-items: center;
        min-height: 54px;
        box-sizing: border-box;
        padding: 0 var(--space-10);
    }

    .field {
        flex: none;
        height: var(--control-xl);
        border-radius: var(--radius-md);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
    }

    .bar {
        display: block;
        border-radius: 6px;
        background: var(--skeleton-base);
    }

    .title {
        width: 120px;
        height: 12px;
    }

    .sub {
        width: 90px;
        height: 9px;
    }

    .circle {
        flex: none;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: var(--skeleton-base);
    }

    // ConversationHeader's: the 42px picture and the two lines, the composer at the bottom
    .conversation-head {
        flex: none;
        display: flex;
        align-items: center;
        gap: var(--space-12);
        padding: var(--space-12) var(--space-14);
        border-bottom: 1px solid var(--line-1);
    }

    .lines {
        display: flex;
        flex-direction: column;
        gap: var(--space-6);
    }

    .root-card {
        flex: none;
        height: 88px;
        margin: var(--space-14) var(--space-14) 0;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    .composer {
        flex: none;
        // ComposerBar keeps room over its box (the typing strip's), so the rows end where they will
        padding: var(--space-10) var(--space-12) var(--space-12);
    }

    .card {
        flex: none;
        height: 152px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
    }

    .page-head {
        flex: none;
        height: 66px;
        border-bottom: 1px solid var(--line-1);
    }

    .page {
        width: 100%;
        max-width: 700px;
        align-self: center;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: var(--space-8);
        padding: var(--space-32) var(--space-16) 0;
    }

    // the right column's panels: PanelCover's 118px cover, the picture over its lower edge
    .panel-column {
        align-items: center;
        gap: var(--space-10);
        padding: var(--space-8);
    }

    .cover {
        flex: none;
        align-self: stretch;
        height: 118px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
    }

    // GroupPanel's quick picture (104px, 52px over the cover; a group's 24px corners) and DmPanel's
    // (128px, 64px over it), the tint over an opaque layer so the cover doesn't show through
    .picture {
        flex: none;
        width: 104px;
        height: 104px;
        margin-top: -52px;
        border-radius: 50%;
        background: linear-gradient(var(--skeleton-base), var(--skeleton-base)), var(--surface-1);
        box-shadow: 0 0 0 4px var(--surface-1);

        &.large {
            width: 128px;
            height: 128px;
            margin-top: -64px;
        }

        &.squircle {
            border-radius: 24px;
        }
    }

    .panel-card {
        flex: none;
        align-self: stretch;
        height: 64px;
        margin: 0 var(--space-8);
        border-radius: var(--radius-lg);
        background: var(--overlay-1);

        &.tall {
            height: 96px;
        }
    }

    .composer-box {
        height: 54px;
        border-radius: var(--radius-lg);
        background: var(--overlay-1);
        box-shadow: inset 0 0 0 1px var(--line-1);
    }
</style>
