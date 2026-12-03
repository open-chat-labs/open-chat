<!-- A DM's panel while its code loads (#10779): the library's DmPanel itself, in its loading state,
     as DmPanelScreen shows it while the profile loads (its cover with a live Close, the pills, the
     cards' labels and This chat real but inert, from the DM's own settings where the chat is known;
     the picture, the name, the handle and Member since shimmering, after the delay). Library parts
     and the adapter only. -->
<script lang="ts">
    import DmPanel from "@openchat/ui/src/features/components/DmPanel.svelte";
    import { dmLoadingProps, type dmChatProps } from "./dm.adapter";

    interface Props {
        /** The DM's own settings (dmChatProps), where the chat is known. */
        settings?: ReturnType<typeof dmChatProps>;
        onClose?: () => void;
    }

    let { settings, onClose }: Props = $props();
    // the pills are inert while loading: Favourite needs a handler only to be there, as it will be
    const nothing = () => {};
</script>

<DmPanel
    {...dmLoadingProps(settings)}
    loading
    coverHandlers={onClose === undefined ? undefined : { close: onClose }}
    onToggleFavourite={nothing} />
