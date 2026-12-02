<!-- A conversation still loading (#10705), laid out as MessageArea lays out the real one so nothing
     moves when it comes: the real header in its loading state (the picture's shape from the
     route, the name and the line under it shimmering; no calls, pins or menu until the chat says
     which it has), the message skeleton, and the real composer at its real height, inert until the
     chat is there. Only library parts and the message skeleton: RegionSkeleton shows it while the
     conversation's own code is still loading. -->
<script lang="ts">
    import ComposerBar from "@openchat/ui/src/lib/components/ComposerBar.svelte";
    import ConversationHeader from "@openchat/ui/src/features/components/ConversationHeader.svelte";
    import { interpolateNewUi } from "@src/i18n/i18n";
    import { entryPlaceholder } from "@src/logic/composer/composer";
    import { _ } from "svelte-i18n";
    import MessagesSkeleton from "./MessagesSkeleton.svelte";
    import type { ConversationHeaderKind } from "./conversationChrome";

    interface Props {
        kind: ConversationHeaderKind;
        /** The header's panel toggle, as the real header has it (none where a toolbar draws it). */
        onTogglePanel?: () => void;
        panelOpen?: boolean;
        /** A narrow screen's Back is drawn over the header's start (MiddleToolbar): leave it room. */
        backRoom?: boolean;
    }

    let { kind, onTogglePanel, panelOpen = false, backRoom = false }: Props = $props();

    const placeholder = $derived(
        interpolateNewUi(
            $_,
            entryPlaceholder({ canEnterText: true, attached: false, directBot: false }),
        ),
    );
    const nothing = () => {};
</script>

<div class="area" aria-busy="true">
    <div class="head" class:back-room={backRoom}>
        <ConversationHeader title="" {kind} loading {onTogglePanel} {panelOpen} />
    </div>
    <MessagesSkeleton />
    <!-- the real composer, its "+" and microphone as the chat's will have them, taking nothing in
         (inert: no focus, no clicks) until the chat is there -->
    <div class="composer" inert>
        <ComposerBar
            {placeholder}
            attachKinds={["media", "file"]}
            onAttach={nothing}
            onVoice={nothing} />
    </div>
</div>

<style lang="scss">
    .area {
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 0;
    }

    .head {
        flex: none;
        background: var(--surface-1);

        // the toolbar's Back (at --space-12, --control-header wide) stays clear of the avatar
        &.back-room {
            padding-inline-start: calc(var(--space-12) + var(--control-header));
        }
    }

    .composer {
        flex: none;
    }
</style>
