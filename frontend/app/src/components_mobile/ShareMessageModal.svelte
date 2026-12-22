<script lang="ts">
    import type { ChatIdentifier, OpenChat } from "@client";
    import { putShareInDraft } from "@src/logic/share/shareToDraft";
    import { getContext } from "svelte";
    import { i18nKey } from "../i18n/i18n";
    import type { Share } from "../utils/share";
    import { toastStore } from "../stores/toast";
    import SelectChatModal from "./SelectChatModal.svelte";

    interface Props {
        share: Share;
        /** Called when the user backs out of the picker without choosing a chat. */
        onClose: () => void;
        /**
         * Called when the user has picked a chat. The caller is responsible
         * for both closing the modal *and* navigating to the chat — keeping
         * those atomic from the caller's side avoids the popstate race that
         * arises if the modal calls onClose (history.back) and then tries
         * to navigate independently.
         */
        onShare: (chatId: ChatIdentifier) => void;
    }

    let { onClose, onShare, share }: Props = $props();

    const client = getContext<OpenChat>("client");

    function shareMessage(chatId: ChatIdentifier) {
        putShareInDraft(client, chatId, share, (err) =>
            toastStore.showFailureToast(i18nKey(String(err))),
        );
        onShare(chatId);
    }
</script>

<!-- A share from another app is for any chat, the one that happens to be open included -->
<SelectChatModal {onClose} onSelect={shareMessage} excludeCurrent={false} />
