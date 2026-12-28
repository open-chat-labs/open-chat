<!-- A conversation's composer (native plan 05): the library's MessageComposer as a pill, its + and
     emoji buttons in the platform's order, opening the attach and emoji panels (06, 07) in the
     keyboard's place (the slot under it, KeyboardSlot, the panel's surface KeyboardPanel; the
     keyboard's space kept, as an empty panel, while it's down for a message's menu), with the
     chat's draft (its text, the reply or edit a swipe set, a file attached), the photos and videos
     picked (MediaPicks: the attach panel's selection, live in the composer), @mentions, a voice
     message, the emoji panel's custom emoji and those suggested for a ":name" typed (one from a
     pack not bought yet offers the pack first: PremiumItemSheet), the bot commands a "/" at the
     start of the text lists (one short of arguments asks for them: BotCommandSheet), and the
     notice over it (the throttle, a video being prepared); where the reader can't send, the old
     footer's reason instead. Its operations are the shared ones the web's composer uses
     (logic/composer, logic/conversation/draftActions, the client's sends). A part of the
     conversation screen, as the web's MessageArea is; a thread's screen takes it too (`thread`:
     it sends there). Keyed by chat by its host, so it starts from that chat's draft. -->
<script lang="ts">
    import {
        allUsersStore,
        anonUserStore,
        audioRecordingMimeType,
        blockedUsersStore,
        botCommandFailure,
        botState,
        chatIdentifiersEqual,
        cryptoLookup,
        currentUserIdStore,
        customEmojis,
        directChatBotsStore,
        draftRestoredStore,
        exchangeRatesLookupStore,
        isDiamondStore,
        localUpdates,
        maxMediaSizes,
        messageContextsEqual,
        messagePermissionsForSelectedChatStore,
        pinNumberRequiredStore,
        premiumItemsStore,
        selectedChatBotsStore,
        selectedChatDraftMessageStore,
        selectedThreadDraftMessageStore,
        selectedChatMembersStore,
        selectedChatRecipientStore,
        usersLoadingStore,
        selectedCommunityBotsStore,
        selectedCommunityMembersStore,
        selectedCommunitySummaryStore,
        selectedCommunityUserGroupsStore,
        subscribe,
        suspendedUserStore,
        threadPermissionsForSelectedChatStore,
        throttleDeadline,
        videoProcessingProgress,
        ownUserAvatarUrl,
        type AttachmentContent,
        type BotCommandResult,
        type ChatSummary,
        type FlattenedCommand,
        type GiphyContent,
        type LazyFile,
        type MessageContext,
        type MultiUserChatIdentifier,
        type OpenChat,
        type PremiumItem,
    } from "@client";
    import { interpolateNewUi } from "@i18n/i18n";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import MessageComposer from "@openchat/ui/src/lib/components/MessageComposer.svelte";
    import type {
        ComposerEditor,
        ComposerEditorArgs,
        PickerEmojiItem,
    } from "@openchat/ui/src/lib/types";
    import ComposerRichText from "@src/core/richText/ComposerRichText.svelte";
    import { mentionedUsers, pickedMention } from "@src/core/richText/composerEditor";
    import { RichTextEditorLoad } from "@src/core/richText/richTextEditorLoad.svelte";
    import { carriesOutCommand } from "@src/logic/bots/builtInCommands";
    import { CommandPicker } from "@src/logic/bots/commandPicker.svelte";
    import { composerCommand, pickComposerCommand } from "@src/logic/bots/composerCommand";
    import {
        attachRefusal,
        canAttachNow,
        canRecordVoice,
        chatEntryState,
        composerBuilders,
        draftAttachment,
        editStartText,
        entryBlock,
        entryBlockBanner,
        entryNotice,
        entryNoticeText,
        entryPermitted,
        entryPlaceholder,
        entryTakesText,
        MemberFinder,
        mentionsFor,
        pickableAttachments,
        composerAnswer,
        sendComposed,
        sendVoiceRecording,
        throttleCountdown,
        TypingNotifier,
        type ComposerBuilder,
        type EntryBlock,
        type EntryPermissions,
    } from "@src/logic/composer/composer";
    import {
        composerAttachment,
        composerContext,
        composerMention,
        composerRestore,
        composerStartText,
    } from "@src/logic/composer/composerProps";
    import { stagedPrize } from "@src/logic/builders/prize";
    import { toastStore } from "@src/stores/toast";
    import { stagedSwapOffer } from "@src/logic/builders/swap";
    import { stagedTransfer } from "@src/logic/builders/transfer";
    import { customEmojiPacks } from "@src/logic/composer/customEmoji";
    import { composerEmojiSuggestions } from "@src/logic/composer/composerEmoji";
    import { EmojiPickerEmoji, pickedReaction } from "@src/logic/composer/emojiPicker.svelte";
    import { EmojiSuggestions } from "@src/logic/composer/emojiSuggestions.svelte";
    import {
        leftMedia,
        MAX_MEDIA,
        MediaPicks,
        picksTray,
        sendMoreMedia,
        type PickOutcome,
        type PickSource,
    } from "@src/logic/composer/mediaPicks.svelte";
    import {
        cancelComposing,
        composingMessageIndex,
        submitEdit,
    } from "@src/logic/conversation/draftActions";
    import type { ConversationContext } from "@src/logic/conversation/messageRow";
    import {
        EphemeralReply,
        ephemeralReplyView,
    } from "@src/logic/conversation/ephemeralReply.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import { enterSend } from "@src/stores/settings";
    import { now500 } from "@src/stores/time";
    import { fileFromDataTransferItems } from "@src/utils/datatransfer";
    import { composerBuildersOff, klipyApiKey } from "@src/utils/features";
    import { microphoneDenied } from "@src/utils/media";
    import { recentMediaFile } from "@src/utils/native/recentMedia";
    import { getContext, onMount, untrack } from "svelte";
    import { _ } from "svelte-i18n";
    import type { NativeOs } from "../../platform";
    import type { BuilderStart } from "../../router/locations";
    import { useOverlayIn, type Overlays } from "../../shell/overlays.svelte";
    import { pinAction, type PinChip } from "../../shell/pinAction.svelte";
    import { holdBuilderHost } from "../builders/builderHost";
    import JoinBar from "../join/JoinBar.svelte";
    import PremiumItemSheet from "../you/PremiumItemSheet.svelte";
    import AttachPanel, { type RecentItem } from "./AttachPanel.svelte";
    import BotCommandSheet from "./BotCommandSheet.svelte";
    import EmojiPanel from "./EmojiPanel.svelte";
    import { HeldWhileLeaving } from "./heldWhileLeaving";
    import KeyboardPanel from "./KeyboardPanel.svelte";
    import { KeyboardPanelState } from "./panelState.svelte";
    import { composerPlacement, type Panel } from "./keyboardSlot";
    import SuspendedSheet from "./SuspendedSheet.svelte";
    import type { KeyboardSlot } from "./keyboardSlot.svelte";

    type Props = {
        /** The chat (the selected one). */
        chat: ChatSummary;
        /**
         * Whether the chat is still the selected one: false from when Back changes the URL, while
         * the screen slides out, when the composer holds what it showed.
         */
        selected: boolean;
        /** The rows' context, for the reply or edit strip's names and text. */
        ctx: ConversationContext;
        slot: KeyboardSlot;
        os: NativeOs;
        /** In the apps, the attach panel's gallery strip and Recents; not on mobile web. */
        gallery: boolean;
        /** Says something went wrong (the native toast). */
        toast: (message: string) => void;
        /** The screen's, where a preview's requirements sheet registers for Android's back. */
        overlays: Overlays;
        /** Opens Diamond over the conversation, for a preview's Diamond requirement. */
        onDiamond: () => void;
        /** A builder picked from the attach panel (a poll, a prize …), or the chip's Edit. */
        onBuild: (builder: ComposerBuilder, start?: BuilderStart) => void;
        /** The /register_webhook command: registering one, for this group or channel. */
        onWebhook: (chatId: MultiUserChatIdentifier) => void;
        /** Goes to a message in the list (the one replied to or edited). */
        onJump: (index: number) => void;
        /**
         * Where toasts sit while the attach panel shows (at its bottom), in CSS pixels from the
         * window's bottom; undefined, above the composer.
         */
        onToastFloor: (px: number | undefined) => void;
        /**
         * A thread's composer (N8a): it sends to the thread whose root is this, and what it may
         * send and why it can't are the thread's. Its placeholder says whom it replies to.
         */
        thread?: { rootIndex: number; rootAuthor: string };
    };

    let {
        chat,
        selected,
        ctx,
        slot,
        os,
        gallery,
        toast,
        overlays,
        onDiamond,
        onBuild,
        onWebhook,
        onJump,
        onToastFloor,
        thread,
    }: Props = $props();

    const client = getContext<OpenChat>("client");

    const me = $derived($currentUserIdStore);
    // where it sends: the chat, or the thread in it
    const inThread = $derived(thread !== undefined);
    const context = $derived<MessageContext>(
        thread === undefined
            ? { chatId: chat.id }
            : { chatId: chat.id, threadRootMessageIndex: thread.rootIndex },
    );
    // What may be sent and why not come from the selected chat's stores, which Back empties at once
    // (no permissions: "This chat is read-only") while the screen is still sliding out: what the
    // composer showed is held until it's gone (HeldWhileLeaving), as the screen holds its chat
    const heldPermissions = new HeldWhileLeaving<EntryPermissions | undefined>(undefined);
    const livePermissions = $derived<EntryPermissions>({
        message: $messagePermissionsForSelectedChatStore,
        thread: $threadPermissionsForSelectedChatStore,
    });
    const permissions = $derived(heldPermissions.of(selected, livePermissions) ?? livePermissions);
    const permitted = $derived(entryPermitted(permissions, inThread));

    // why the reader can't send here, in the old footer's words
    const heldBlock = new HeldWhileLeaving<EntryBlock | undefined>(undefined);
    const block = $derived(
        heldBlock.of(
            selected,
            entryBlock(
                chatEntryState(client, chat, inThread, {
                    suspended: $suspendedUserStore,
                    anonymous: $anonUserStore,
                    blockedUsers: $blockedUsersStore,
                    community: $selectedCommunitySummaryStore,
                    recipient: $selectedChatRecipientStore,
                    permissions,
                    usersLoading: $usersLoadingStore,
                }),
            ),
        ),
    );
    const blocked = $derived(block === undefined ? undefined : entryBlockBanner(block));

    // a suspended user's suspension notice, from the banner (#10716)
    let suspensionOpen = $state(false);
    useOverlayIn(
        untrack(() => overlays),
        () => blocked?.suspension === true,
        () => suspensionOpen,
        () => (suspensionOpen = false),
    );

    // the panels go when the composer does
    $effect(() => {
        if (blocked !== undefined) untrack(() => slot.close());
    });

    // a bot's ephemeral reply to a command run here, over the composer when there's no notice (the
    // composer is keyed by chat, so it listens for its chat or thread once)
    const ephemeral = new EphemeralReply();
    onMount(() => ephemeral.listen(context));
    const ephemeralView = $derived(
        ephemeral.event === undefined
            ? undefined
            : ephemeralReplyView(
                  ephemeral.event,
                  botState.externalBots.get(ephemeral.event.botId)?.name,
                  (content) => client.getContentAsText($_, content),
              ),
    );

    // the throttle's countdown (the clock only ticks once there's a deadline), else a video picked
    // here being prepared
    const countdown = $derived(
        $throttleDeadline > 0 ? throttleCountdown($throttleDeadline, $now500) : undefined,
    );
    const notice = $derived.by(() => {
        const progress = $videoProcessingProgress;
        const shown = entryNotice({
            throttledSeconds: countdown?.seconds,
            videoProgress:
                progress !== undefined && messageContextsEqual(progress.context, context)
                    ? progress.progress
                    : undefined,
        });
        if (shown === undefined) return undefined;
        const words = entryNoticeText(shown);
        return { text: interpolateNewUi($_, words.key), tone: words.tone };
    });

    // the chat's draft: its text, the reply or edit (an edit starts from the message's text with its
    // mentions as typed), and what's attached (a photo, video or file; a builder's payment is N9's)
    const draft = $derived(
        thread === undefined ? $selectedChatDraftMessageStore : $selectedThreadDraftMessageStore,
    );
    const composing = $derived(
        composerContext(
            draft,
            ctx,
            draft?.editingEvent === undefined
                ? undefined
                : editStartText(
                      draft.editingEvent.event.content,
                      $allUsersStore,
                      $selectedCommunityUserGroupsStore,
                  ),
        ),
    );
    // what's attached: the photos and videos picked (the attach panel's selection, 06 "live in the
    // composer"), each in as it's picked and prepared meanwhile; else the draft's attachment (a
    // file, or a photo pasted or attached on another device). They don't mix: a pick takes the
    // draft's attachment's place, and a file the picks'. A file's thumbnail is an object URL, let
    // go of as the pick goes.
    const picks = new MediaPicks((thumb) => URL.revokeObjectURL(thumb));
    $effect(() => () => picks.dispose());
    const first = $derived(draftAttachment(draft));
    const staged = $derived(
        picks.count > 0
            ? picksTray(picks.picks)
            : (composerAttachment(first, ctx) ??
                  stagedTransfer(
                      first,
                      $cryptoLookup,
                      $exchangeRatesLookupStore,
                      $allUsersStore,
                      (key, values) => $_(key, { values }),
                  ) ??
                  stagedPrize(first, $cryptoLookup, (key, values) => $_(key, { values })) ??
                  stagedSwapOffer(first, $cryptoLookup, $exchangeRatesLookupStore, (key, values) =>
                      $_(key, { values }),
                  ) ??
                  null),
    );
    let nextFile = 0;
    const composingIndex = $derived(composingMessageIndex(draft, context));

    // a direct chat with a bot takes text only (its direct-message command)
    const directBot = $derived(client.directChatWithBot(chat) !== undefined);

    // nothing is attached during an edit, or while a voice message is recorded or reviewed
    let voiceActive = $state(false);
    const attachable = $derived(
        !directBot && canAttachNow({ editing: draft?.editingEvent !== undefined, voiceActive }),
    );
    const pickable = $derived(attachable ? pickableAttachments(permitted) : []);
    const builders = $derived(
        attachable ? composerBuilders(permitted, composerBuildersOff) : [],
    );
    // GIFs where they may be sent, as the old composer's (none in a bot's DM)
    const gifs = $derived(
        klipyApiKey !== undefined && !directBot && permitted.has("giphy"),
    );

    // the + opens the attach panel while there's something to attach
    const canPlus = $derived(pickable.length > 0 || builders.length > 0);
    $effect(() => {
        if (!canPlus && slot.panel === "attach") untrack(() => slot.close());
    });

    // a chat that takes no text keeps its composer for what it does take (the +, the mic), without
    // its text box, unless there's an attachment to caption or an edit (the web's too)
    const textDisabled = $derived(
        !entryTakesText({
            textPermitted: permitted.has("text"),
            editing: draft?.editingEvent !== undefined,
            attached: staged !== null,
        }),
    );
    // a thread's says whom it replies to, as the design's thread panel does (the web's too)
    const placeholder = $derived(
        thread !== undefined && !textDisabled
            ? $_("ui.threadPanel.replyTo", { values: { name: thread.rootAuthor } })
            : interpolateNewUi(
                  $_,
                  entryPlaceholder({ canEnterText: !textDisabled, attached: false, directBot }),
              ),
    );

    // a voice message, recorded in a format every device plays, where the reader may send one
    const voiceMimeType =
        typeof MediaRecorder === "undefined" ? undefined : audioRecordingMimeType();
    let micDenied = $state(false);
    onMount(async () => {
        micDenied = await microphoneDenied();
    });
    const canRecord = $derived(
        canRecordVoice({
            audioPermitted: permitted.has("audio"),
            recorderMimeType: voiceMimeType,
            micDenied,
            directBot,
        }),
    );
    const voiceMaxBytes = $derived(maxMediaSizes($isDiamondStore).audio);

    // the rules turned down, the take stays quietly; refused, with an error
    async function sendVoice(recording: Blob, mimeType: string): Promise<false | undefined> {
        return composerAnswer(await sendVoiceRecording(client, context, recording, mimeType));
    }

    // @mentions: who in this chat is offered for the "@word" being typed, and those it doesn't
    // hold looked for once two characters are typed
    let mentionQuery = $state<string>();
    const memberFinder = new MemberFinder((prefix) => client.findMembersToMention(prefix));
    $effect(() => () => memberFinder.cancel());

    function mentionQueried(query: string | undefined) {
        mentionQuery = query;
        memberFinder.typed(query);
    }

    const mentionCandidates = $derived.by(() => {
        if (mentionQuery === undefined) return [];
        // what the lookup reads through `.value`: it changes as members not held are found
        void [$selectedChatMembersStore, $selectedCommunityMembersStore, $allUsersStore];
        return mentionsFor(client, mentionQuery, me);
    });
    const mentions = $derived(
        mentionCandidates.map((candidate) => composerMention(candidate, ownUserAvatarUrl)),
    );

    // bot commands: a "/" at the start of the composer's text lists those the reader may run here
    // (CommandPicker, logic/bots), of the built-in ones those the new trees carry out; a pick runs
    // it, or asks for its arguments first (BotCommandSheet), as the web's does.
    // TODO(design): neither is in the design
    const commandPicker = new CommandPicker(client);
    $effect(() => () => commandPicker.cancel());
    useOverlayIn(
        untrack(() => overlays),
        () => blocked === undefined,
        () => commandPicker.form !== undefined,
        () => commandPicker.cancel(),
    );
    let commandQuery = $state<string>();

    function commandQueried(query: string | undefined) {
        commandQuery = query;
        commandPicker.typed(query);
    }

    // the bots installed where the command would run (a channel's are its community's)
    const installedBots = $derived(
        chat.id.kind === "channel"
            ? $selectedCommunityBotsStore
            : chat.id.kind === "direct_chat"
              ? $directChatBotsStore
              : $selectedChatBotsStore,
    );
    const offeredCommands = $derived.by((): FlattenedCommand[] => {
        if (commandQuery === undefined) return [];
        return commandPicker.offered(
            {
                chatKind: chat.id.kind,
                chat,
                directBotId: client.directChatWithBot(chat),
                permitted,
                installedBots,
            },
            (c) => carriesOutCommand(c.name, { attachKinds: builders, gifs, ownBots: false }),
        );
    });
    const commands = $derived(offeredCommands.map((c) => composerCommand(c, (key) => $_(key))));

    // a command that failed says so
    async function reportCommand(result: Promise<BotCommandResult>) {
        const failure = botCommandFailure(await result);
        if (failure !== undefined) toast(interpolateNewUi($_, failure));
    }

    // The built-in commands' own screens, for one run from this composer: the client publishes what
    // the old trees open for each. A webhook's event names only the chat, and the chat's composer
    // stays mounted under its thread's, so the one that ran it answers. The amount and token typed
    // after /crypto aren't put in the builder, as on the web (#11013)
    let webhookAsked = false;
    function pickCommand(key: string): Promise<boolean> {
        webhookAsked = key === "openchat/register_webhook";
        const at = context;
        return pickComposerCommand(commandPicker, at, offeredCommands, key, (result) => {
            // /search takes the composer away before it can say its text went
            localUpdates.draftMessages.setTextContent(at, undefined);
            void reportCommand(result);
        });
    }
    $effect(() =>
        subscribe("createPoll", (at) => {
            if (messageContextsEqual(at, context)) build("poll");
        }),
    );
    $effect(() =>
        subscribe("tokenTransfer", ({ context: at }) => {
            if (messageContextsEqual(at, context)) build("crypto");
        }),
    );
    $effect(() =>
        subscribe("attachGif", ([at, words]) => {
            if (messageContextsEqual(at, context)) openGifs(words);
        }),
    );
    $effect(() =>
        subscribe("registerWebhook", (group) => {
            if (!webhookAsked || !chatIdentifiersEqual(group.id, chat.id)) return;
            webhookAsked = false;
            onWebhook(group.id);
        }),
    );

    // the rich-text editor in the composer's text box, once its chunk is here (warmed by App)
    const richText = new RichTextEditorLoad();
    // the others hear while the reader types; leaving, their "typing" runs out by itself
    const typing = new TypingNotifier(
        () => client.startTyping(chat.id, me, thread?.rootIndex),
        () => client.stopTyping(chat.id, me, thread?.rootIndex),
    );
    $effect(() => () => typing.cancel());

    function onInput(text: string) {
        // an empty or blank draft is no draft
        localUpdates.draftMessages.setTextContent(
            context,
            text.trim() === "" ? undefined : text,
        );
        typing.input(text);
    }

    // done once the message shows; the rules (or the PIN) turned down, the composer keeps the draft
    // quietly (false); refused, it rejects and the composer keeps the draft and says so. With
    // photos and videos picked: those picked as it's sent, once they're prepared, the first with
    // the caption, the others a message each after it, and the panel goes (06); any picked
    // meanwhile stay for the next. None could be prepared (each has said so): the caption alone.
    async function send(text: string): Promise<false | undefined> {
        typing.stopped();
        // those picked from the mention list, written as @UserId by the editor
        const mentioned = mentionedUsers(text, $allUsersStore);
        const ids = picks.ids();
        if (ids.length > 0) {
            const taken = await picks.take(ids);
            const { contents } = taken;
            if (contents.length > 0) {
                const sent = await sendComposed(
                    client,
                    chat,
                    context,
                    text,
                    { content: contents[0], shown: true },
                    permitted,
                    mentioned,
                );
                if (sent.kind !== "posted") return composerAnswer(sent);
                picks.removeSent(taken.picks);
                slot.close();
                if (contents.length > 1) void sendAfter(contents.slice(1));
                return undefined;
            }
            if (text.trim() === "") throw new Error("nothing prepared");
        }
        const sending = () =>
            sendComposed(
                client,
                chat,
                context,
                text,
                { content: draftAttachment(draft), shown: staged !== null },
                permitted,
                mentioned,
            );
        const chip = pinChip();
        const sent = await (chip === undefined
            ? sending()
            : pinAction.during(chip, sending, pinNumberRequiredStore.value !== false));
        if (sent.notice !== undefined) toastStore.showFailureToast(sent.notice);
        return composerAnswer(sent);
    }

    // what a staged payment's PIN sheet says it confirms ("Send 0.5 ICP to Lucy", "Fund a 10.5 ICP
    // prize": its fund with every fee)
    function pinChip(): PinChip | undefined {
        if (staged === null || staged.type === "media" || staged.type === "file") return undefined;
        if (staged.type === "transfer") {
            return {
                text: $_("native.walletFlows.pinSend", {
                    values: { amount: staged.amountText, name: staged.recipient.name },
                }),
                amount: staged.amountText,
                token: { symbol: staged.token.symbol, mark: staged.token.mark, grad: staged.token.gradient },
            };
        }
        if (staged.type === "swap") {
            const [token] = staged.pair;
            const amount = `${staged.give.amount} ${token.symbol}`;
            return {
                text: $_("native.builders.swap.pinOffer", {
                    values: { amount, symbol: staged.pair[1].symbol },
                }),
                amount,
                token: { symbol: token.symbol, mark: token.mark, grad: token.gradient },
            };
        }
        if (staged.type === "prize") {
            return {
                text: $_("native.builders.prize.pinFund", { values: { amount: staged.totalText } }),
                amount: staged.totalText,
                token: { symbol: staged.token.symbol, mark: staged.token.mark, grad: staged.token.gradient },
            };
        }
        return undefined;
    }

    // the photos and videos after the first, a message each; refused, those left are picked again,
    // ahead of any picked since, as many as there's room for (those there isn't are said)
    async function sendAfter(after: readonly AttachmentContent[]) {
        const sent = await sendMoreMedia(client, context, after);
        if (sent.kind === "posted") return;
        const dropped = picks.restore(sent.left.map((c) => leftMedia(`left:${nextFile++}`, c)));
        toast(
            dropped === 0
                ? $_("native.composer.attach.notAllSent")
                : $_("native.composer.attach.notAllKept", { values: { count: dropped } }),
        );
    }

    async function saveEdit(text: string) {
        if (!(await submitEdit(client, context, draft, text))) {
            toast($_("errorEditingMessage"));
        }
    }

    // a file picked or pasted goes to the draft, in place of what's attached, if it may be sent here
    async function attachFile(file: File) {
        const outcome = await client.attachFile(file, context);
        if (outcome.kind !== "attached") toast(interpolateNewUi($_, attachRefusal(outcome, $_)));
        else picks.clear();
    }

    // one picked: into the composer at once, prepared meanwhile (in the chat it was picked in);
    // one that can't be is put back, and said. False when ten are picked already
    function mediaPicked(
        outcome: PickOutcome,
        source: PickSource,
        file: () => Promise<File | LazyFile>,
    ): boolean {
        if (outcome === "full") {
            toast($_("native.composer.attach.max"));
            return false;
        }
        if (outcome === "unpicked") return true;
        // they don't mix: a photo takes a file's place
        if (first !== undefined) localUpdates.draftMessages.setAttachment(context, undefined);
        const to = context;
        // this pick's own: the same tile put back and picked again is a new pick, with its own job
        const key = picks.keyOf(source.id);
        if (key === undefined) return true;
        const job = (async () => {
            try {
                const prepared = await client.prepareAttachment(await file(), to);
                if (prepared.kind === "prepared") {
                    picks.prepared(key, prepared.content);
                    return;
                }
                if (picks.unprepared(key)) toast(interpolateNewUi($_, attachRefusal(prepared, $_)));
            } catch (err) {
                console.warn("Couldn't read a photo or video picked", err);
                if (picks.unprepared(key)) toast($_("attachFileFailed"));
            }
        })();
        picks.preparing(key, job);
        return true;
    }

    // a tile tapped in the attach panel: picked, or put back
    function toggleRecent(item: RecentItem, duration: string | undefined) {
        const source = { id: item.id, video: item.video, thumb: item.thumb, duration };
        mediaPicked(picks.toggle(source), source, () => recentMediaFile(item.media));
    }

    // photos and videos from the camera or the browser's picker (a photo's thumbnail made once
    // it's in)
    function attachMedia(files: File[]) {
        for (const file of files) {
            const video = file.type.startsWith("video/");
            const source = { id: `file:${nextFile++}`, video };
            const outcome = picks.add(source, video ? undefined : () => URL.createObjectURL(file));
            if (!mediaPicked(outcome, source, async () => file)) break;
        }
    }

    function removeMedia(index: number) {
        if (picks.count > 0) picks.removeAt(index);
        else localUpdates.draftMessages.setAttachment(context, undefined);
    }

    function removeAttachment() {
        picks.clear();
        localUpdates.draftMessages.setAttachment(context, undefined);
    }

    function paste(e: ClipboardEvent) {
        if (!attachable || e.clipboardData === null) return;
        const file = fileFromDataTransferItems([...e.clipboardData.items]);
        if (file === undefined) return;
        e.preventDefault();
        void attachFile(file);
    }

    // ---- the panels in the keyboard's place

    let composer: MessageComposer | undefined = $state();
    const placement = $derived(composerPlacement(os));

    // what the emoji panel opens its GIFs on, opened by /gif (else it opens on the emoji)
    let gifSearch = $state.raw<{ words: string }>();

    function openGifs(words: string) {
        if (slot.panel !== "emoji") toggle("emoji");
        gifSearch = { words };
    }

    function toggle(which: Panel) {
        gifSearch = undefined;
        switch (slot.toggle(which)) {
            case "blur":
                // the keyboard goes down as the panel takes its place
                if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
                break;
            case "focus":
                composer?.focus();
                break;
        }
    }

    // the emoji panel types into the draft without focusing it (no keyboard): "\b" deletes, and a
    // custom emoji goes in as one
    type CustomPick = PickerEmojiItem & { kind: "image" };
    let inserted = $state<{ key: number; text: string } | { key: number; emoji: CustomPick }>();
    function insert(text: string) {
        inserted = { key: (inserted?.key ?? 0) + 1, text };
    }

    // the custom emoji packs; one picked from a pack not bought yet offers the pack (as the web's
    // composer), then goes in once it's paid for. Nothing else checks the pack is owned, so this
    // goes by the reaction sheet's rule (pickedReaction): locked, it's offered, never used
    const emojiPacks = $derived(customEmojiPacks(customEmojis, $premiumItemsStore));
    let buyingEmoji = $state<{ emoji: CustomPick; item: PremiumItem; suggested: boolean }>();
    useOverlayIn(
        untrack(() => overlays),
        () => blocked === undefined,
        () => buyingEmoji !== undefined,
        () => (buyingEmoji = undefined),
    );

    function putIn(emoji: CustomPick) {
        inserted = { key: (inserted?.key ?? 0) + 1, emoji };
    }

    function customEmoji(emoji: CustomPick) {
        const picked = pickedReaction(emoji, customEmojis);
        if (picked.kind === "buy") {
            buyingEmoji = { emoji, item: picked.item, suggested: false };
        } else if (picked.kind === "react") putIn(emoji);
    }

    function boughtEmoji() {
        const bought = buyingEmoji;
        buyingEmoji = undefined;
        if (bought === undefined) return;
        // one suggested goes in the ":name"'s place
        if (bought.suggested && textEditor?.pickEmoji !== undefined) {
            textEditor.pickEmoji({ kind: "image", code: bought.emoji.code });
        } else putIn({ ...bought.emoji, locked: false });
    }

    // the emoji suggested for the ":name" being typed, found as each name comes (the web's); one
    // picked goes to the front of Recent, as the panel's do
    const suggestions = new EmojiSuggestions();
    $effect(() => () => suggestions.dispose());
    const emojiSuggestions = $derived(
        composerEmojiSuggestions(suggestions.found, emojiPacks, (chit) =>
            $_("premiumItem.priceTooltip", { values: { price: chit.toLocaleString() } }),
        ),
    );
    const pickerEmoji = new EmojiPickerEmoji(untrack(() => me));
    $effect(() => () => pickerEmoji.dispose());

    function lockedSuggestion(emoji: CustomPick) {
        const picked = pickedReaction(emoji, customEmojis);
        if (picked.kind === "buy") buyingEmoji = { emoji, item: picked.item, suggested: true };
    }

    // the editor in the text box, while it's there, for an emoji suggested and bought to go in
    let textEditor: ComposerEditor | undefined;
    function withEditorHandle(args: ComposerEditorArgs): ComposerEditorArgs {
        return {
            ...args,
            register: (ed) => {
                textEditor = ed;
                const unregister = args.register(ed);
                return () => {
                    if (textEditor === ed) textEditor = undefined;
                    unregister();
                };
            },
        };
    }

    // a GIF is sent as it's tapped, as a reply to the draft's reply, and the panel goes (07);
    // refused for rules changed since the last sync, the client asks for them and sends again
    function sendGif(content: GiphyContent) {
        slot.close();
        void client.sendMessageWithContent(
            context,
            content,
            false,
            [],
            false,
            undefined,
            undefined,
            undefined,
            "prompt",
        );
    }

    // the attach panel's pickers: photos and videos (several), the camera, any file; the system's
    // picker closes the panel (what's picked comes back to the composer)
    let mediaInput = $state<HTMLInputElement>();
    let cameraInput = $state<HTMLInputElement>();
    let fileInput = $state<HTMLInputElement>();

    function pick(kind: "media" | "camera" | "file") {
        slot.close();
        if (kind === "media") mediaInput?.click();
        else if (kind === "camera") cameraInput?.click();
        else fileInput?.click();
    }

    // a builder is pushed over the chat; the panel stays as it is under it, for when it's back,
    // unless the builder published (a poll) or attached (a transfer), and then it goes. A transfer
    // goes to the one the draft replies to unless the user picks someone else.
    let releaseHost = () => {};
    $effect(() => () => releaseHost());

    function build(builder: ComposerBuilder, start: BuilderStart = {}) {
        releaseHost();
        releaseHost = holdBuilderHost({ done: () => slot.close() });
        onBuild(builder, { defaultReceiver: draft?.replyingTo?.sender?.userId, ...start });
    }

    // the chip's Edit opens the staged transfer's or prize's builder again, with what it holds
    function editStaged() {
        if (first?.kind === "crypto_content") build("crypto", { editing: first });
        else if (first?.kind === "prize_content_initial") build("prize", { editing: first });
        else if (first?.kind === "p2p_swap_content_initial") build("swap", { editing: first });
    }

    function picked(e: { currentTarget: HTMLInputElement }) {
        const file = e.currentTarget.files?.[0];
        // so picking the same file again is a change too
        e.currentTarget.value = "";
        if (file !== undefined) void attachFile(file);
    }

    function pickedMedia(e: { currentTarget: HTMLInputElement }) {
        const files = [...(e.currentTarget.files ?? [])];
        e.currentTarget.value = "";
        if (files.length > 0) void attachMedia(files);
    }

    // the panel in the slot: dragged, grown, shrunk; made again as it opens or the other takes
    // its place (so that one starts at rest); attach grows to Recents in the apps only
    const panelKind = $derived(slot.panel);
    const panel = $derived(
        panelKind === undefined
            ? undefined
            : new KeyboardPanelState(panelKind === "emoji" || gallery),
    );

    // the composer's text box: the rich-text editor, or the textarea until it's here
    function isComposerField(el: Element | null): el is HTMLElement {
        return (
            el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable)
        );
    }

    // the keyboard asked for (the emoji panel's keyboard glyph) hasn't come: Android drops a focus's
    // keyboard while the last is still going down, so the field is focused afresh, once
    $effect(() => {
        slot.onMissed = () => {
            const field = document.activeElement;
            if (!isComposerField(field) || composer === undefined) return false;
            field.blur();
            composer.focus();
            return true;
        };
        return () => (slot.onMissed = undefined);
    });

    // a message's menu has closed, the keyboard's space held for it: the text box is focused
    // again, so the keyboard comes back up into it
    $effect(() => {
        slot.onRefocus = () => {
            composer?.focus();
            const field = document.activeElement;
            return isComposerField(field) && field.closest(".pill") !== null;
        };
        return () => (slot.onRefocus = undefined);
    });

    // the sheet knows the emoji panel's search (its backdrop, its handle's rules)
    $effect(() => {
        panel?.setSearch(slot.search);
    });

    const handleLabel = $derived.by(() => {
        const grown = (panel?.f ?? 0) > 0.5;
        if (slot.search === "strip") return $_("native.composer.emoji.searchHandle");
        if (slot.search === "grown") return $_("native.composer.gif.searchHandle");
        if (slot.panel === "emoji") {
            return $_(grown ? "native.composer.emoji.shrink" : "native.composer.emoji.expand");
        }
        if (!gallery) return $_("native.composer.attach.dragToClose");
        return $_(grown ? "native.composer.attach.dragBack" : "native.composer.attach.drag");
    });

    // the safe area under the slot, for a panel's resting height
    let safeBottom = $state(0);
    $effect(() => {
        slot.safeBottom = safeBottom;
    });

    // while the attach panel shows, toasts ("Up to 10 photos or videos") pop up at its bottom
    $effect(() => {
        onToastFloor(slot.panel === "attach" ? safeBottom : undefined);
    });
    $effect(() => () => onToastFloor(undefined));
</script>

{#if block?.kind === "preview" && chat.kind !== "direct_chat"}
    <JoinBar {chat} {overlays} {toast} {onDiamond} />
{:else if blocked !== undefined}
    <div class="blocked">
        <Banner
            tone={blocked.tone}
            text={$_(blocked.key)}
            actionLabel={blocked.suspension ? $_("suspendedNotice.seeWhy") : ""}
            actionHandler={blocked.suspension ? () => (suspensionOpen = true) : undefined} />
    </div>
    {#if blocked.suspension}
        <SuspendedSheet open={suspensionOpen} onClose={() => (suspensionOpen = false)} />
    {/if}
{:else}
    {#if notice !== undefined}
        <div class="notice">
            <Banner tone={notice.tone} text={notice.text} />
        </div>
    {:else if ephemeralView !== undefined}
        {@const reply = ephemeralView}
        {#snippet replyBody()}
            <strong class="ephemeral-title">{reply.title}</strong>
            <Markdown text={reply.text} inline={reply.inline} />
        {/snippet}
        <div class="notice">
            <Banner
                tone="info"
                text={reply.title}
                body={replyBody}
                onDismiss={() => ephemeral.close()} />
        </div>
    {/if}
    <!-- only there to hear a paste: lays nothing out -->
    <div class="pill" onpaste={paste}>
        <MessageComposer
            bind:this={composer}
            text={composerStartText(draft)}
            restore={composerRestore($draftRestoredStore, context)}
            {placeholder}
            {textDisabled}
            enterSends={$enterSend}
            {onInput}
            onSend={send}
            context={composing}
            onCancelContext={() => cancelComposing(context, draft)}
            onSubmitEdit={saveEdit}
            onJumpContext={composingIndex === undefined ? undefined : () => onJump(composingIndex)}
            attachment={staged}
            attachedPlaceholder={picks.count > 0
                ? $_("native.composer.attach.caption")
                : undefined}
            sendCount={picks.count}
            mediaLabel={staged?.type === "media"
                ? $_("native.composer.attach.ofMax", {
                      values: { count: Math.max(picks.count, 1), max: MAX_MEDIA },
                  })
                : undefined}
            onClearMedia={removeAttachment}
            clearMediaLabel={$_("native.composer.attach.clear")}
            onRemoveAttachment={removeAttachment}
            onEditAttachment={editStaged}
            onRemoveMediaItem={removeMedia}
            onAddMedia={attachable && picks.count > 0 && picks.room > 0
                ? () => {
                      if (slot.panel !== "attach") toggle("attach");
                  }
                : undefined}
            onVoice={canRecord && voiceMimeType !== undefined
                ? ({ blob }) => sendVoice(blob, voiceMimeType)
                : undefined}
            {voiceMimeType}
            {voiceMaxBytes}
            onVoiceActive={(active) => (voiceActive = active)}
            onMentionQuery={mentionQueried}
            {mentions}
            onCommandQuery={commandQueried}
            {commands}
            onPickCommand={(command) => pickCommand(command.key)}
            onEmojiQuery={(query) => void suggestions.search(query)}
            {emojiSuggestions}
            onEmojiPicked={(item) => pickerEmoji.picked(item)}
            onLockedEmoji={lockedSuggestion}
            plusPlacement={placement.plus}
            emojiPlacement={placement.emoji}
            onPlus={canPlus ? () => toggle("attach") : undefined}
            plusActive={slot.panel === "attach"}
            onEmoji={() => toggle("emoji")}
            emojiActive={slot.panel === "emoji"}
            onInputFocus={() => slot.inputFocused()}
            insert={inserted}
            editor={richText.component === undefined ? undefined : richTextField}
        />
        {#snippet richTextField(args: ComposerEditorArgs)}
            {#if richText.component !== undefined}
                <ComposerRichText
                    Editor={richText.component}
                    args={withEditorHandle(args)}
                    resolveMention={(mention) => pickedMention(mentionCandidates, mention)} />
            {/if}
        {/snippet}
    </div>
    {#if attachable}
        <input
            bind:this={mediaInput}
            hidden
            type="file"
            accept="image/*,video/*"
            multiple
            onchange={pickedMedia}
        />
        <input
            bind:this={cameraInput}
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            onchange={pickedMedia}
        />
        <input bind:this={fileInput} hidden type="file" onchange={picked} />
    {/if}
    <PremiumItemSheet
        item={buyingEmoji?.item}
        onUse={boughtEmoji}
        onFailed={toast}
        onClose={() => (buyingEmoji = undefined)} />
    <BotCommandSheet
        picker={commandPicker}
        {me}
        userName={(userId) => ctx.userName(userId)}
        onSent={(result) => void reportCommand(result)} />
{/if}

<!-- under the composer: the safe area, or the keyboard or a panel in its place -->
<div class="end" class:raised={slot.height > 0} class:voice={voiceActive}></div>
<span class="safe-bottom" bind:clientHeight={safeBottom} aria-hidden="true"></span>
<div class="slot" style:height="{slot.height}px">
    {#if slot.held}
        <!-- the keyboard's space, kept while it's down for a message's menu: an empty panel -->
        <div class="held" aria-hidden="true"></div>
    {/if}
    {#if panel !== undefined}
        <KeyboardPanel
            {panel}
            rest={slot.panelRest}
            covered={slot.covered}
            {handleLabel}
            handle
            onClose={() => slot.close()}
        >
            {#if slot.panel === "emoji"}
                <EmojiPanel
                    {panel}
                    userId={me}
                    packs={emojiPacks}
                    {gifs}
                    {gifSearch}
                    search={slot.search}
                    onInsert={insert}
                    onCustom={customEmoji}
                    onGif={sendGif}
                    onSearch={(search) => slot.searchChanged(search)}
                />
            {:else}
                <AttachPanel
                    {panel}
                    {gallery}
                    media={pickable.includes("media")}
                    file={pickable.includes("file")}
                    {builders}
                    {picks}
                    onToggle={toggleRecent}
                    onCamera={() => pick("camera")}
                    onPickMedia={() => pick("media")}
                    onPickFile={() => pick("file")}
                    onBuild={build}
                />
            {/if}
        </KeyboardPanel>
    {/if}
</div>

<style lang="scss">
    @use "@openchat/ui/src/lib/styles/mixins" as *;

    .blocked,
    .notice,
    .pill {
        padding-inline: 10px;
    }

    .notice {
        padding-block-end: var(--space-8);
    }

    // the bot and command over a bot's ephemeral reply
    .ephemeral-title {
        display: block;
        font-weight: var(--weight-semibold);
    }

    // the design's pill (notes §3.3): 30px radius, 44px round buttons, at least 52px, 4px inside
    .pill {
        --composer-radius: 30px;
        --composer-btn: 44px;
        --composer-btn-radius: var(--radius-circle);
        --composer-min-h: 52px;
        --composer-pad: 4px;
    }

    // the safe area under the composer; just a gap above the keyboard or a panel
    .end {
        flex: none;
        height: max(var(--safe-bottom), var(--space-12));
        transition: height 0.25s var(--ease-out);

        &.raised {
            height: var(--space-8);
        }

        // room for the line under a voice message being recorded or reviewed
        &.voice {
            height: max(var(--safe-bottom), var(--space-24));
        }
    }

    // the spacer a panel rests over (06), the panel itself at the bottom of the screen
    .slot {
        position: relative;
        flex: none;
        transition: height 0.25s var(--ease-out);
    }

    // the keyboard's space held for a message's menu, as an empty keyboard-area panel at rest
    // (KeyboardPanel's surface, top corners and line)
    .held {
        position: absolute;
        inset: 0;
        border-radius: var(--radius-xl) var(--radius-xl) 0 0;
        background: var(--surface-1);
        box-shadow: inset 0 1px 0 var(--sheet-edge);
    }

    .safe-bottom {
        position: absolute;
        visibility: hidden;
        height: var(--safe-bottom);
    }

    @include reduced-motion {
        .end,
        .slot {
            transition: none;
        }
    }
</style>
