<!-- A DM's panel while the other person's details load (#10779): the library's DmPanel itself, in its
     loading state (its cover with Close, the pills, the cards' labels and This chat real, from the
     DM's own settings where they're known; the picture, the name, the handle and the cards' values
     shimmering). DmPanelScreen shows it while the profile loads, and the right column while the
     panel's code loads. Library parts only. -->
<script lang="ts">
    import DmPanel from "@openchat/ui/src/features/components/DmPanel.svelte";
    import type { ComponentProps } from "svelte";

    type Panel = ComponentProps<typeof DmPanel>;

    interface Props {
        /** The DM's own settings (dmChatProps), once the chat is known. */
        settings?: Pick<Panel, "fav" | "muted" | "disappearOn" | "disappearAfter" | "blocked">;
        onClose?: () => void;
        onMuteChange?: Panel["onMuteChange"];
        onToggleFavourite?: Panel["onToggleFavourite"];
        onDisappearChange?: Panel["onDisappearChange"];
    }

    let { settings, onClose, onMuteChange, onToggleFavourite, onDisappearChange }: Props =
        $props();
</script>

<DmPanel
    title=""
    memberSince=""
    loading
    {...settings}
    coverHandlers={onClose === undefined ? undefined : { close: onClose }}
    onToggleFavourite={onToggleFavourite ?? (() => {})}
    {onMuteChange}
    {onDisappearChange} />
