<!-- Picking a chat to share into what another app shared (?share, from /share?title&text&url; 4d,
     #10115): ChatPicker over the default page, listing the chats the user can send text in
     (SharePicker), in sections, searched by name or @username. Picking one opens it with the shared
     text, after the user's message, in its draft: nothing is sent until the user sends it (#10115
     invariant 4). Opening the chat closes the picker in the same navigation, and the share leaves the
     history entry it was in, so Back from the chat doesn't ask again. -->
<script lang="ts">
    import {
        chatListScopeStore,
        routeForChatIdentifier,
        selectedChatIdStore,
        sharedDraftText,
        sharedToChatStore,
        type OpenChat,
    } from "@client";
    import ChatPicker from "@openchat/ui/src/lib/components/ChatPicker.svelte";
    import { chatToLeaveOut } from "@src/logic/share/chatsToShareTo";
    import { navigate } from "@src/utils/navigation";
    import { removeQueryStringParamInPlace } from "@src/utils/urls";
    import { getContext } from "svelte";
    import { _ } from "svelte-i18n";
    import { linkedDialogParam, type DialogProps, type LinkedDialog } from "../app/dialogs";
    import { SharePicker } from "./sharePicker.svelte";

    let { dialog, onClose }: DialogProps<Extract<LinkedDialog, { kind: "share" }>> = $props();

    const client = getContext<OpenChat>("client");
    // the open chat is offered too (#11476)
    // svelte-ignore state_referenced_locally
    const picker = new SharePicker(client, $_, () =>
        chatToLeaveOut("share", selectedChatIdStore.value),
    );

    // what was shared: the text (or title), with the url under it
    const draft = $derived(sharedDraftText(dialog));
    const item = $derived({
        title: dialog.text || dialog.title || dialog.url || "",
        sub: dialog.text || dialog.title ? dialog.url : undefined,
        icon: "share",
    });

    function pick({ chatId, message }: { chatId: string; message: string }) {
        const id = picker.chatId(chatId);
        if (id === undefined) return;
        const content = [message.trim(), draft].filter((part) => part !== "").join("\n");
        // its conversation takes it into the draft (MessageArea), as it opens or at once
        sharedToChatStore.set({ chatId: id, text: content });
        removeQueryStringParamInPlace(linkedDialogParam(dialog));
        navigate(routeForChatIdentifier($chatListScopeStore.kind, id));
    }
</script>

<ChatPicker
    {item}
    chats={picker.chats()}
    filter={(query) => picker.search(query)}
    sendLabel="ui.common.continue"
    onSend={pick}
    {onClose} />
