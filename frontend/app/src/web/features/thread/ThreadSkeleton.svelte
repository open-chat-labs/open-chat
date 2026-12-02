<!-- An open thread still loading (#10705), laid out as ThreadScreen lays out the real one: the
     library's ThreadPanel in its loading state (its header and Back / Close real, the chat's name,
     the root and who's in it shimmering), the message skeleton for the replies, and the real
     composer as the thread has it (`layout="auto"`, one row while empty), inert until the thread is
     there. Library parts and light helpers only: RegionSkeleton shows it while the thread's own code
     is still loading. -->
<script lang="ts">
    import ComposerBar from "@openchat/ui/src/lib/components/ComposerBar.svelte";
    import ThreadPanel from "@openchat/ui/src/features/components/ThreadPanel.svelte";
    import { dialogOpen } from "@openchat/ui/src/lib/behaviours/modal";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { entryPlaceholder } from "@src/logic/composer/composer";
    import { _ } from "svelte-i18n";
    import { currentShellLayout } from "../../shell/viewport.svelte";
    import MessagesSkeleton from "../conversation/MessagesSkeleton.svelte";
    import { messageSkeletonRows } from "../conversation/messagesLoading";

    interface Props {
        /** Closes the thread, as the real panel's Back / Close does, and Esc docked (none: they do
         * nothing yet). */
        onClose?: () => void;
        /** The chat's name where it's known already (the chat selected): drawn, not shimmering. */
        chatName?: string;
    }

    let { onClose, chatName = "" }: Props = $props();

    // below the docking width the column is a modal, with Close in place of Back (ThreadScreen)
    const modal = $derived(currentShellLayout().right === "modal");

    // Esc closes the docked thread, as ThreadScreen's does, unless something over the page takes it
    function keydown(e: KeyboardEvent) {
        if (onClose === undefined || e.key !== "Escape" || e.defaultPrevented) return;
        if (modal || dialogOpen()) return;
        onClose();
    }
    const placeholder = $derived(
        interpolateNewUi(
            $_,
            entryPlaceholder({ canEnterText: true, attached: false, directBot: false }),
        ),
    );
    const nothing = () => {};
</script>

<svelte:window onkeydown={keydown} />

<div class="thread" aria-busy="true">
    <ThreadPanel
        loading
        {chatName}
        root={{ author: "", color: "", text: "", time: "" }}
        asModal={modal}
        {onClose}
        buttonSize="lg">
        {#snippet list()}
            <MessagesSkeleton count={messageSkeletonRows(3)} />
        {/snippet}
        {#snippet composer()}
            <div class="composer" inert>
                <ComposerBar
                    {placeholder}
                    layout="auto"
                    attachKinds={["media", "file"]}
                    onAttach={nothing}
                    onVoice={nothing} />
            </div>
        {/snippet}
    </ThreadPanel>
</div>

<style lang="scss">
    .thread {
        height: 100%;
        // the replies sit closer to the panel's edges than the conversation's (ThreadScreen)
        --message-list-gutter: var(--space-14);
    }
</style>
