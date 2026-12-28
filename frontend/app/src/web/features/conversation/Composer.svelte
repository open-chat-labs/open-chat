<!-- The conversation's composer: who's typing, and the message being written, with a photo, video
     or file attached (picked from its + menu, pasted, or dropped on the conversation), or a voice
     message recorded. The screen reads the chat's draft, typers, throttle and whether the reader
     can send, and does the sending (with mentions and markdown, as the old UI's MessageEntry did)
     and the attaching; the composer tells it while the reader types, and hands it the files picked
     or pasted and the voice recorded. Where the reader can't send, the old footer's reason shows
     instead (with Sign in for a guest), and for a preview its bar (CommunityPreviewBar: Join, or
     Sign in to join for a guest, and Back; 8b); a notice (the
     throttle countdown, a video being prepared) shows over it, else a bot's ephemeral reply to a
     command run here, with a × (#10805). The emoji picker's GIF tab searches
     Klipy (GifFeed), where GIFs may be sent here and the build has a Klipy key; a GIF picked is
     the draft's attachment, sent with Send, the text its caption (the user's decision of
     2026-11-19, not 06's "Picking sends the GIF"). A "/" at the start of the text lists the bot
     commands the screen offers for it; a pick runs it, or asks for its arguments first (the
     screen's). The text box is the old trees' rich-text editor (core/richText, #10576), once its
     chunk is here (App warms it): formatting shows as it's typed, a mention picked goes in as one
     (sent as `@UserId`), and the draft is its markdown. The emoji picker offers Recent, OpenChat's
     custom emoji packs and every emoji the device draws, by category, with a search (the old
     picker's, from the same emoji data: logic/composer's emojiPicker and composerEmoji, the
     native tree's too); a custom emoji goes
     in as one, and one from a pack not bought yet offers to buy it (PremiumItemDialog), then goes
     in. A ":name" typed suggests emoji in a strip over it (#10704: EmojiSuggestions, with the
     picker's search; composerEmoji); a locked one picked there offers to buy its pack too,
     then goes in the name's place. Mount it once per chat (keyed). -->
<script lang="ts">
    import CommunityPreviewBar from "@openchat/ui/src/features/components/CommunityPreviewBar.svelte";
    import Banner from "@openchat/ui/src/lib/components/Banner.svelte";
    import Markdown from "@src/core/Markdown.svelte";
    import type { EphemeralReplyView } from "@src/logic/conversation/ephemeralReply.svelte";
    import ComposerBar from "@openchat/ui/src/lib/components/ComposerBar.svelte";
    import type {
        ComposerAttachKind,
        ComposerAttachment,
        ComposerCommand,
        ComposerContext,
        ComposerEditorArgs,
        ComposerGif,
        ComposerMention,
        ComposerEditor,
        PickerEmojiItem,
    } from "@openchat/ui/src/lib/types";
    import {
        customEmojis,
        type GiphyContent,
        type PremiumItem,
        type UserOrUserGroup,
    } from "@client";
    import ComposerRichText from "@src/core/richText/ComposerRichText.svelte";
    import { customEmojiPacks } from "@src/logic/composer/customEmoji";
    import { EmojiSuggestions } from "@src/logic/composer/emojiSuggestions.svelte";
    import { EmojiPickerEmoji } from "@src/logic/composer/emojiPicker.svelte";
    import PremiumItemDialog from "../profile/PremiumItemDialog.svelte";
    import { composerEmojiSuggestions } from "@src/logic/composer/composerEmoji";
    import { RichTextEditorLoad } from "@src/core/richText/richTextEditorLoad.svelte";
    import { untrack, type ComponentProps } from "svelte";
    import { _ } from "svelte-i18n";
    import {
        entryBlockBanner,
        TypingNotifier,
        type ComposerBuilder,
        type EntryBlock,
    } from "@src/logic/composer/composer";
    import { GifFeed } from "@src/logic/composer/gifFeed.svelte";
    import { gifContent, POWERED_BY_KLIPY } from "@src/logic/composer/gifs";
    import { composerGifs } from "@src/logic/composer/composerProps";
    import { fileFromDataTransferItems } from "@src/utils/datatransfer";
    import { klipyApiKey } from "@src/utils/features";

    let {
        block,
        preview,
        draft,
        restore,
        typingNames,
        notice,
        ephemeral,
        onCloseEphemeral,
        placeholder,
        textDisabled,
        enterSends,
        convertEmoticons,
        autofocus,
        onDraft,
        onStartTyping,
        onStopTyping,
        onSend,
        context,
        onCancelContext,
        onSubmitEdit,
        onJumpContext,
        attachment,
        attachKinds,
        onFile,
        onBuild,
        onEditAttachment,
        onRemoveAttachment,
        onVoice,
        voiceMimeType,
        voiceMaxBytes,
        onMentionQuery,
        mentions,
        resolveMention,
        onVoiceActive,
        onGif,
        gifSearch,
        onCommandQuery,
        commands,
        onPickCommand,
        onSignIn,
        onSuspension,
        userId,
        premiumItems,
        chitBalance,
        layout = "inline",
    }: {
        // whose Recent emoji the picker shows
        userId: string;
        // the premium items the user has bought (the custom emoji packs among them), and their CHIT
        // balance, to buy one with
        premiumItems: ReadonlySet<PremiumItem>;
        chitBalance: number;
        // one row (the chat's), or stacked once the text needs a second line (a thread's: the
        // panel is narrow)
        layout?: "inline" | "auto";
        // what stands in for the composer where the reader can't send
        block: EntryBlock | undefined;
        // a guest's Sign in, where that's why they can't send
        onSignIn: () => void;
        // a suspended user's suspension notice, where that's why they can't send
        onSuspension: () => void;
        // a preview's bar (Join, Back), shown for a "preview" block (8b)
        preview: ComponentProps<typeof CommunityPreviewBar> | undefined;
        // the chat's draft, read once when the composer mounts
        draft: string;
        // text put back in the box, the composer mounted (a send turned down after it went:
        // logic/composer's composerRestore)
        restore?: { key: number; text: string };
        // the others in this chat who are typing
        typingNames: string[];
        // shown over the composer: the throttle countdown, a video being prepared
        notice: { text: string; tone: "info" | "warning" } | undefined;
        // a bot's ephemeral reply, over the composer when there's no notice
        ephemeral: EphemeralReplyView | undefined;
        onCloseEphemeral: () => void;
        placeholder: string;
        // the chat takes no text: the text box can't be written in (the + menu and the mic stay)
        textDisabled: boolean;
        enterSends: boolean;
        // text emoticons typed ("<3", ":)") turn into emoji (the user's setting)
        convertEmoticons: boolean;
        // the text box takes focus as the composer mounts (it's keyed by chat, so on each chat opened)
        autofocus: boolean;
        // an empty or blank draft is no draft
        onDraft: (text: string | undefined) => void;
        onStartTyping: () => void;
        onStopTyping: () => void;
        // settles once the message shows in the chat; rejects if it was refused, and the composer
        // keeps the draft and says it couldn't send; false (the rules or the PIN turned down) keeps
        // it without a word (logic/composer's composerAnswer)
        onSend: (text: string) => Promise<false | undefined>;
        // the message being replied to or edited (the draft's), shown above the text
        context: ComposerContext | null;
        onCancelContext: () => void;
        onSubmitEdit: (text: string) => void;
        // goes to the message replied to or edited; none where it isn't in this chat
        onJumpContext: (() => void) | undefined;
        // the draft's attachment, staged above the text
        attachment: ComposerAttachment | null;
        // what the + menu offers: to pick from the device, and the builders (no + with none)
        attachKinds: ComposerAttachKind[];
        // a file picked, pasted or dropped; none where nothing can be attached
        onFile: ((file: File) => void) | undefined;
        // a builder picked from the + menu (a poll, a prize …)
        onBuild: (builder: ComposerBuilder) => void;
        // the staged payment's chip's Edit: its builder again
        onEditAttachment: () => void;
        onRemoveAttachment: () => void;
        // sends a voice message recorded here; none where the reader can't record one (no mic
        // then); rejects if it wasn't sent, and the take stays to send again (without a word for
        // false, the rules turned down)
        onVoice: ((recording: Blob) => Promise<false | undefined>) | undefined;
        // what a recording is made in, and the most it may hold
        voiceMimeType: string | undefined;
        voiceMaxBytes: number;
        // the "@word" being typed, and who's offered for it
        onMentionQuery: (query: string | undefined) => void;
        mentions: ComposerMention[];
        // who a mention picked from the list is (the editor puts them in as a mention)
        resolveMention: (mention: ComposerMention) => UserOrUserGroup | undefined;
        // a voice message is being recorded or reviewed, or that's over (nothing can be attached
        // meanwhile: sending it posts the draft)
        onVoiceActive: (active: boolean) => void;
        // takes a GIF picked from the emoji picker's GIF tab (the draft's attachment, sent with
        // Send); none where no GIF may be attached now (no GIF tab then)
        onGif: ((content: GiphyContent) => void) | undefined;
        // opens the GIF tab on a search (the /gif command's), at each new key
        gifSearch: { key: number; query: string } | undefined;
        // the bot command being typed (the text's first line, while it starts with "/"), the
        // commands offered for it, and one picked: resolves true once it's sent (the text goes),
        // false if it was dropped (the text stays)
        onCommandQuery: (query: string | undefined) => void;
        commands: ComposerCommand[];
        onPickCommand: (command: ComposerCommand) => Promise<boolean>;
    } = $props();

    // the rich-text editor in the text box, once its chunk is here
    const richText = new RichTextEditorLoad();

    // the GIF tab's search (Klipy's: trending, or what's typed), in a build with a Klipy key
    const feed = klipyApiKey === undefined ? undefined : new GifFeed(klipyApiKey);
    const gifs = $derived(
        feed === undefined || onGif === undefined
            ? undefined
            : {
                  ...composerGifs(feed, $_("ui.messageComposer.gif")),
                  credit: {
                      ...POWERED_BY_KLIPY,
                      searchPlaceholder: $_("native.composer.gif.searchKlipy"),
                  },
              },
    );

    function pickGif(picked: ComposerGif) {
        const gif = feed?.gifs.find((g) => g.id === picked.key);
        if (gif !== undefined) onGif?.(gifContent(gif));
    }

    // ---- the emoji picker's emoji (the message menu's reaction picker offers the same)

    const pickerEmoji = new EmojiPickerEmoji(untrack(() => userId));
    $effect(() => () => pickerEmoji.dispose());

    const emojiPacks = $derived(customEmojiPacks(customEmojis, premiumItems));
    const emoji = $derived(pickerEmoji.source(emojiPacks, $_));

    // ---- the emoji suggested for the ":name" being typed, found as each name comes

    const suggestions = new EmojiSuggestions();
    $effect(() => () => suggestions.dispose());
    const emojiSuggestions = $derived(
        composerEmojiSuggestions(suggestions.found, emojiPacks, (chit) =>
            $_("premiumItem.priceTooltip", { values: { price: chit.toLocaleString() } }),
        ),
    );

    // a custom emoji from a pack not bought yet: buy the pack, then it goes in
    // (picked from the suggestions, it goes in the ":name"'s place)
    let buyingEmoji = $state<{ code: string; item: PremiumItem; suggested: boolean }>();
    // the editor in the text box, while it's there, for an emoji bought to go in
    let textEditor: ComposerEditor | undefined;

    function lockedEmoji(item: PickerEmojiItem & { kind: "image" }, from: "picker" | "suggestion") {
        const custom = customEmojis.get(item.code);
        if (custom !== undefined)
            buyingEmoji = {
                code: custom.code,
                item: custom.premiumItem,
                suggested: from === "suggestion",
            };
    }

    function boughtEmoji() {
        const bought = buyingEmoji;
        buyingEmoji = undefined;
        if (bought === undefined) return;
        if (bought.suggested && textEditor?.pickEmoji !== undefined)
            textEditor.pickEmoji({ kind: "image", code: bought.code });
        else textEditor?.insertEmoji?.(bought.code, true);
    }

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

    let mediaInput = $state<HTMLInputElement>();
    let fileInput = $state<HTMLInputElement>();

    // the + menu's photo / video and file items open the device's picker, the others their builder
    function pick(kind: ComposerAttachKind) {
        if (kind === "media") mediaInput?.click();
        else if (kind === "file") fileInput?.click();
        else onBuild(kind);
    }

    function picked(e: { currentTarget: HTMLInputElement }) {
        const file = e.currentTarget.files?.[0];
        // so picking the same file again is a change too
        e.currentTarget.value = "";
        if (file !== undefined) onFile?.(file);
    }

    // a file pasted into the text box is attached, not pasted as text
    function paste(e: ClipboardEvent) {
        if (onFile === undefined || e.clipboardData === null) return;
        const file = fileFromDataTransferItems([...e.clipboardData.items]);
        if (file === undefined) return;
        e.preventDefault();
        onFile(file);
    }

    // what stands in for the composer, as a banner in the old footer's words (a preview's bar
    // shows instead, below, once it's known)
    const blocked = $derived(block === undefined ? undefined : entryBlockBanner(block));

    // the chat's draft when the composer mounts (it's keyed by chat)
    const text = untrack(() => draft);

    const typing = new TypingNotifier(
        () => onStartTyping(),
        () => onStopTyping(),
    );
    // leaving, "stopped typing" would go to the chat selected next, so the others' "typing" is left
    // to run out by itself
    $effect(() => () => typing.cancel());
    // leaving, no "@word" or command is being typed here any more
    $effect(() => () => untrack(() => onMentionQuery(undefined)));
    $effect(() => () => untrack(() => onCommandQuery(undefined)));

    function onInput(text: string) {
        // an empty or blank draft is no draft (as the old composer)
        onDraft(text.trim() === "" ? undefined : text);
        typing.input(text);
    }

    function send(text: string): Promise<false | undefined> {
        typing.stopped();
        return onSend(text);
    }
</script>

{#snippet ephemeralBody()}
    {#if ephemeral !== undefined}
        <strong class="ephemeral-title">{ephemeral.title}</strong>
        <Markdown text={ephemeral.text} inline={ephemeral.inline} />
    {/if}
{/snippet}

{#if block?.kind === "preview" && preview !== undefined}
    <!-- the gap above it the composer has (its top padding), off the messages -->
    <div class="preview">
        <CommunityPreviewBar {...preview} />
    </div>
{:else if blocked !== undefined}
    <div class="blocked">
        <!-- a guest's offers to sign in (the design's "Composer → Sign in prompt"); a suspended
             user's opens their suspension notice -->
        <Banner
            tone={blocked.tone}
            text={$_(blocked.key)}
            actionLabel={blocked.signIn
                ? $_("login")
                : blocked.suspension
                  ? $_("suspendedNotice.seeWhy")
                  : ""}
            actionHandler={blocked.signIn
                ? onSignIn
                : blocked.suspension
                  ? onSuspension
                  : undefined} />
    </div>
{:else}
    <div class="entry" onpaste={paste}>
        <ComposerBar
            {text}
            {restore}
            {typingNames}
            bannerText={notice?.text ?? ephemeral?.title ?? ""}
            bannerTone={notice?.tone ?? "info"}
            bannerBody={notice === undefined && ephemeral !== undefined ? ephemeralBody : undefined}
            onBannerDismiss={notice === undefined && ephemeral !== undefined
                ? onCloseEphemeral
                : undefined}
            {placeholder}
            {textDisabled}
            {enterSends}
            {convertEmoticons}
            {autofocus}
            {onInput}
            onSend={send}
            {context}
            {onCancelContext}
            {onSubmitEdit}
            {onJumpContext}
            {attachment}
            onAttach={attachKinds.length === 0 ? undefined : pick}
            {attachKinds}
            {onEditAttachment}
            {onRemoveAttachment}
            onRemoveMediaItem={() => onRemoveAttachment()}
            onVoice={onVoice === undefined ? undefined : ({ blob }) => onVoice(blob)}
            {voiceMimeType}
            {voiceMaxBytes}
            {onMentionQuery}
            {onVoiceActive}
            {mentions}
            {gifs}
            {gifSearch}
            onGifSearch={gifs === undefined ? undefined : (query) => void feed?.search(query)}
            onMoreGifs={gifs === undefined ? undefined : () => void feed?.more()}
            onPickGif={gifs === undefined ? undefined : pickGif}
            {onCommandQuery}
            {commands}
            {onPickCommand}
            {emoji}
            onEmojiPicked={(item) => pickerEmoji.picked(item)}
            onLockedEmoji={lockedEmoji}
            onEmojiQuery={(query) => void suggestions.search(query)}
            {emojiSuggestions}
            {layout}
            editor={richText.component === undefined ? undefined : richTextField} />
        {#snippet richTextField(args: ComposerEditorArgs)}
            {#if richText.component !== undefined}
                <ComposerRichText
                    Editor={richText.component}
                    args={withEditorHandle(args)}
                    {resolveMention} />
            {/if}
        {/snippet}
    </div>
    {#if buyingEmoji !== undefined}
        <PremiumItemDialog
            item={buyingEmoji.item}
            balance={chitBalance}
            onUse={boughtEmoji}
            onClose={() => (buyingEmoji = undefined)} />
    {/if}
    {#if onFile !== undefined}
        <input
            bind:this={mediaInput}
            hidden
            type="file"
            accept="image/*,video/*"
            onchange={picked} />
        <input bind:this={fileInput} hidden type="file" onchange={picked} />
    {/if}
{/if}

<style lang="scss">
    .preview {
        display: flex;
        flex-direction: column;
        padding-top: var(--space-12);
    }

    .blocked {
        padding: var(--space-12) var(--space-14);
    }

    // only there to hear a paste: lays nothing out
    .entry {
        display: contents;
    }

    // the bot and command over a bot's ephemeral reply
    .ephemeral-title {
        display: block;
        font-weight: var(--weight-semibold);
    }
</style>
