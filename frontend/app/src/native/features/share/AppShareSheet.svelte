<!-- What another app shared for no chat in particular (pendingShareStore: utils/native/share_target),
     components_mobile's chat picker as a sheet: Share to chat, once the chats are in and "/" has
     gone to the chat list (as the router opens a cold start's intents). The chat picked gets it in
     its draft and opens, as a Direct Share does; nothing goes anywhere until one is picked, and
     closing the sheet drops it. -->
<script lang="ts">
    import {
        chatListScopeStore,
        chatsInitialisedStore,
        routeForChatIdentifier,
        routeStore,
        sharedDraftText,
        type ChatIdentifier,
        type OpenChat,
    } from "@client";
    import { i18nKey } from "@src/i18n/i18n";
    import { putShareInDraft } from "@src/logic/share/shareToDraft";
    import { pendingShareStore } from "@stores/pendingShare";
    import { toastStore } from "@src/stores/toast";
    import { navigate } from "@src/utils/navigation";
    import { getContext } from "svelte";
    import { useOverlay, type Overlays } from "../../shell/overlays.svelte";
    import ShareToChatSheet from "./ShareToChatSheet.svelte";

    let { overlays }: { overlays: Overlays } = $props();

    const client = getContext<OpenChat>("client");

    const share = $derived(
        $chatsInitialisedStore && $routeStore.kind !== "home_route"
            ? $pendingShareStore
            : undefined,
    );

    // what's shared, as the sheet names it: its text, else its file's name
    const item = $derived.by(() => {
        if (share === undefined) return undefined;
        const text = sharedDraftText(share);
        const file = share.files[0]?.name ?? "";
        return text !== ""
            ? { title: text, sub: file, icon: "share" as const }
            : { title: file, sub: "", icon: "share" as const };
    });

    useOverlay(overlays, () => share !== undefined, close);

    function close() {
        pendingShareStore.set(undefined);
    }

    function pick(chatId: ChatIdentifier) {
        if (share === undefined) return;
        putShareInDraft(client, chatId, share, (err) =>
            toastStore.showFailureToast(i18nKey(String(err))),
        );
        close();
        navigate(routeForChatIdentifier($chatListScopeStore.kind, chatId));
    }
</script>

<ShareToChatSheet open={share !== undefined} {item} onClose={close} onPick={pick} />
