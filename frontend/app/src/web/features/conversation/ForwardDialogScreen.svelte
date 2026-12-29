<!-- Forwarding a message (5b): ChatPicker over the conversation, listing the chats the user can send
     text in (SharePicker), the open one left out, as the old pickers did. Several chats are ticked
     (the design's multi-select, web/07), then the message is forwarded to each of them without
     opening them (forwardMessageToChats), with the note written in the picker after it, in a
     pending toast that says how it went. -->
<script lang="ts">
    import {
        allUsersStore,
        selectedChatIdStore,
        userGroupSummariesStore,
        type OpenChat,
    } from "@client";
    import ChatPicker from "@openchat/ui/src/lib/components/ChatPicker.svelte";
    import { getPendingToastHost } from "@openchat/ui/src/lib/toasts.svelte";
    import { forwardOnce } from "@src/logic/conversation/forwardToChats";
    import { typedMentions } from "@src/logic/conversation/typedMentions";
    import { chatToLeaveOut } from "@src/logic/share/chatsToShareTo";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { runInPendingToast } from "../../shell/pendingToast";
    import type { DialogProps, LocalDialog } from "../app/dialogs";
    import { SharePicker } from "../share/sharePicker.svelte";

    let { dialog, onClose }: DialogProps<Extract<LocalDialog, { kind: "forward" }>> = $props();

    const client = getContext<OpenChat>("client");
    // svelte-ignore state_referenced_locally
    const picker = new SharePicker(client, $_, () =>
        chatToLeaveOut("forward", selectedChatIdStore.value),
    );
    // the app's pending toast, which outlasts the picker
    const pendingToasts = getPendingToastHost();

    const item = $derived({
        // its mentions as the @names typed, every community's groups as its rows
        // (conversationContext): a forwarded message can name another community's
        title: typedMentions({
            users: $allUsersStore,
            userGroups: $userGroupSummariesStore,
        })(client.getContentAsText($_, dialog.message.content)),
        icon: "forward",
    });

    // a second Send while the picker closes forwards nothing more
    const once = forwardOnce(client);

    function forward({ chatIds, message }: { chatIds: string[]; message: string }) {
        const action = once(picker.chatIds(chatIds), dialog.message, message);
        if (action === undefined) return;
        onClose();
        void runInPendingToast(pendingToasts, action, $_);
    }
</script>

<ChatPicker
    title={$_("forward")}
    {item}
    chats={picker.chats()}
    filter={(query) => picker.search(query)}
    sendLabel={$_("forward")}
    multi
    onSendMany={forward}
    {onClose} />
