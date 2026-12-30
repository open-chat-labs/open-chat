<!-- Message composer: + menu (photo/video, file, poll, prize, send / swap crypto, Meme Fighter), emoji/GIF picker, auto-growing text,
     mic ↔ send swap, and a voice flow: recording (live waveform + timer) → review (play back, seek) → send or delete.
     Optional reply / edit strip (context) and a staged attachment (chip or media tray). Esc closes menus, cancels the
     reply/edit, or deletes a recording. `demo` forces a state for docs/screenshots; otherwise fully interactive.
     Sending: when onSend returns a promise the draft stays until it resolves (and stays, with an error, if it rejects;
     resolving `false` keeps it without one: the user backed out, as of a prompt to accept a chat's rules).
     Voice is real: the mic records with MediaRecorder (live levels from the microphone) and onVoice gets the audio Blob;
     the mic only shows with onVoice and a browser that can record. Forced demo states are visual only and never send.
     Native hosts: the + and emoji buttons can sit after the text (plusPlacement / emojiPlacement), the host can own the
     + and emoji surfaces (onPlus / plusActive, onEmoji / emojiActive: keyboard-area panels instead of the popovers), type
     into the draft without focusing it (insert), and size the bar with --composer-radius, --composer-min-h,
     --composer-pad, --composer-btn and --composer-btn-radius.
     A host's own editor (a rich-text one) can stand in for the textarea (`editor`): the composer drives it through
     ComposerEditor and keeps the draft as the text it gives; without one, or until it's given, the textarea.
     The emoji picker shows the host's emoji where it gives them (`emoji`: every emoji, its custom ones), else its own set.
     A ":name" typed (two characters or more, not mid-word, in a URL or in code) asks the host for emoji
     (`onEmojiQuery`), suggested in a strip over the ":" (`emojiSuggestions`; ← → or ↑ ↓ to move, Enter or Tab to
     pick, Esc to close); ":name:" typed in full puts in the one named that.
     `layout` 'stacked' puts the text the full width on top and the + / emoji / mic / Send in a toolbar row under it;
     'auto' does that once the draft needs a second line, and goes back to one row only once it's empty (composerLayout).
     The text box is the same element either way (grid placement), so its caret, selection and focus stay.
     With `convertEmoticons`, a text emoticon typed ("<3", ":)") turns into its emoji once a space, ". , ! ?" or Enter to
     send follows it (emoticons.ts); Backspace or Ctrl/⌘+Z straight after takes it back. -->
<script lang="ts">
  import { onMount, tick, untrack, type Snippet } from 'svelte';
  import type {
    ComposerAttachKind,
    ComposerAttachment,
    ComposerCommand,
    ComposerContext,
    ComposerEditor,
    ComposerEditorArgs,
    ComposerEditorEmojiQuery,
    ComposerEditorMention,
    ComposerEmojiSuggestions,
    ComposerGif,
    ComposerGifs,
    ComposerMention,
    EmojiPickerSource,
    MenuItem,
    PickerEmojiItem,
  } from '../types';
  import EmojiPicker from './EmojiPicker.svelte';
  import Menu from './Menu.svelte';
  import SegmentedTabs from './SegmentedTabs.svelte';
  import Spinner from './Spinner.svelte';
  import TokenAvatar from './TokenAvatar.svelte';
  import { useT } from '../i18n';
  import { cssUrl } from '../cssUrl';
  import { deleteBackward, insertAt, type TextEdit } from '../textEdit';
  import { asksForGifs } from '../gifAsk';
  import { insertMention, mentionAt } from '../mentionQuery';
  import { emojiQueryAt, insertEmojiAt, stripLeft, suggestionsFor } from '../emojiQuery';
  import { typedCommand } from '../typedCommand';
  import { endsEmoticon, moveKept, replaceEmoticon, revertEmoticon, undoesEmoticon, type EmoticonReplaced } from '../emoticons';
  import { textareaPoint } from '../textareaPoint';
  import { composerStacked, measuresMultiLine, oneLineHeight, type ComposerLayout } from '../composerLayout';

  type AttachKind = ComposerAttachKind;

  const GIF_CATS = ['Trending', 'Reactions', 'Celebrate', 'Crypto', 'Thanks'] as const;
  // GIF_WORDS are placeholder GIF results (data), only the category names are UI copy.
  // Kept until implementation: real results need a host-fed GIF source (see EXPORT.md, Known gaps).
  const GIF_CAT_KEYS: Record<(typeof GIF_CATS)[number], string> = { Trending: 'ui.messageComposer.gifTrending', Reactions: 'ui.messageComposer.gifReactions', Celebrate: 'ui.messageComposer.gifCelebrate', Crypto: 'ui.messageComposer.gifCrypto', Thanks: 'ui.messageComposer.gifThanks' };
  // what a category searches for, with a host's results (`gifs`): Trending is the provider's trending GIFs
  // TODO(design): the design names the categories, not what each searches for
  const GIF_CAT_QUERIES: Record<(typeof GIF_CATS)[number], string> = { Trending: '', Reactions: 'reactions', Celebrate: 'celebrate', Crypto: 'crypto', Thanks: 'thank you' };
  // typed words are searched once typing pauses, from 3 characters (as the old GIF pickers did)
  const GIF_SEARCH_DELAY = 500;
  const GIF_SEARCH_MIN = 3;
  const GIF_TONES = [
    'linear-gradient(150deg,#5CB8FF,#2F6BFF)',
    'linear-gradient(150deg,#FF8FA8,#E0456A)',
    'linear-gradient(150deg,#FFC061,#F58A2E)',
    'linear-gradient(150deg,#2EE6A8,#1FA6B8)',
    'linear-gradient(150deg,#E27BFF,#9B3FD9)',
    'linear-gradient(150deg,#8B7BFF,#5B3FD9)',
  ];
  const GIF_WORDS: Record<(typeof GIF_CATS)[number], string[]> = {
    Trending: ['mic drop', "let's go", 'this is fine', 'no way', 'mood', 'facepalm', 'slow clap', 'hype'],
    Reactions: ['lol', 'shocked', 'eye roll', 'nod', 'shrug', 'yikes'],
    Celebrate: ['confetti', 'dance', 'cheers', 'woohoo', 'fireworks', 'trophy'],
    Crypto: ['to the moon', 'hodl', 'wagmi', 'gm', 'number go up', 'diamond hands'],
    Thanks: ['thank you', 'bow', 'high five', 'appreciate it', 'hug', 'legend'],
  };
  const HEIGHTS = ['112px', '150px', '132px', '96px', '140px', '118px', '104px', '146px'];
  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  // demo states only: the forced recording/review screens draw a made-up waveform
  const amp = () => 0.18 + Math.random() * 0.82;

  interface Props {
    /** Forces a state for docs and screenshots. */
    demo?: 'interactive' | 'idle' | 'typing' | 'plus' | 'emoji' | 'gif' | 'recording' | 'review';
    /** Resource key (or literal text). */
    placeholder?: string;
    /** The text box can't be written in (a chat that takes no text): it shows the placeholder, disabled, and there's
     *  no emoji button (nothing can be typed or pasted in), unless the host takes GIFs: then the button opens the picker
     *  on GIFs alone. The + menu and the mic stay. */
    textDisabled?: boolean;
    /** The draft to start from, read when the composer mounts (key the composer to start another). Not read when
     *  mounted in edit mode: the box starts from the edit's text, and is empty once the edit ends. */
    text?: string;
    /** The draft as it changes while it's being written (typed, an emoji picked, cleared on send); not while editing. */
    onInput?: (text: string) => void;
    /** Whether Enter sends (Shift+Enter a new line); off, Enter is a new line and Ctrl/⌘+Enter sends. */
    enterSends?: boolean;
    /** Text emoticons typed ("<3", ":)") turn into emoji once a space, ". , ! ?" or Enter to send follows them, as a
     *  word of their own and not in code (emoticons.ts: the table and the rules); never pasted text. Backspace or
     *  Ctrl/⌘+Z straight after takes one back, and it stays as typed. */
    convertEmoticons?: boolean;
    /** Whether the text box takes focus when the composer mounts, unless a dialog is open (key the composer to focus it again). */
    autofocus?: boolean;
    /** Send the text. A promise keeps the draft until it resolves; rejected, it stays with an error; resolved `false`,
     *  it stays without one (the user backed out of the send). */
    onSend?: (text: string) => Promise<unknown> | void;
    onAttach?: (kind: AttachKind) => void;
    /** What the + menu offers (all by default); with none, there's no + button. */
    attachKinds?: AttachKind[];
    /** The placeholder GIF tiles' pick (the word on the tile), shown without `gifs` (docs). */
    onGif?: (query: string) => void;
    /** The GIF tab's results, for the search `onGifSearch` last asked for: shown in place of the placeholder tiles. */
    gifs?: ComposerGifs;
    /** What the GIF tab is to show, as it opens and as its search changes: "" for the trending GIFs, else the words
     *  typed (once typing pauses, from 3 characters), a category's (Reactions → "reactions" …) or a related term picked. */
    onGifSearch?: (query: string) => void;
    /** Opens the picker's GIF tab from the host (a command's): each new `key` shows the GIFs for `query`, in its search
     *  field ("" for the trending ones). Needs `gifs`. */
    gifSearch?: { key: string | number; query: string };
    /** The GIF grid was scrolled near its end: the next page of the same search. */
    onMoreGifs?: () => void;
    /** A GIF picked from `gifs`: the picker closes and the text box takes the focus (the host may attach it, the
     *  text its caption, or send it). With it, the picker has its GIF tab. */
    onPickGif?: (gif: ComposerGif) => void;
    /** A recorded voice message (duration in seconds). The mic is hidden without it. Rejected, the take stays in review
     *  with an error; resolved `false`, it stays without one (the user backed out). */
    onVoice?: (r: { blob: Blob; duration: number; mimeType: string }) => Promise<unknown> | void;
    /** The mime type to record voice in, where the browser can (else its own). */
    voiceMimeType?: string;
    /** The most a voice message may hold, in bytes: the recording stops there and says so. */
    voiceMaxBytes?: number;
    /** A voice message is being recorded or reviewed (true), or that's over (false): sending it sends only it. */
    onVoiceActive?: (active: boolean) => void;
    /** The "@word" being typed at the caret, without the "@" ("" just after it), as it changes; undefined once there's none. */
    onMentionQuery?: (query: string | undefined) => void;
    /** Who to offer for that word, in order: listed over the text box (↑ ↓ to move, Enter or Tab to pick, Esc to
     *  close); a pick puts "@handle " in its place. */
    mentions?: ComposerMention[];
    /** The draft's first line while it starts with "/" (a bot command being typed, with any arguments after it), as it
     *  changes; undefined once it doesn't. */
    onCommandQuery?: (query: string | undefined) => void;
    /** The commands offered for it, in order: listed over the text box (↑ ↓ to move, Enter or Tab to pick, Esc to
     *  close), in place of the mention list. */
    commands?: ComposerCommand[];
    /** A command picked. Resolving true, the command went and the draft is emptied; false, the draft stays and the
     *  list stays closed until the draft changes. */
    onPickCommand?: (command: ComposerCommand) => Promise<boolean> | boolean;
    attachment?: ComposerAttachment | null;
    onEditAttachment?: () => void;
    onRemoveAttachment?: () => void;
    onAddMedia?: () => void;
    onRemoveMediaItem?: (index: number) => void;
    context?: ComposerContext | null;
    onCancelContext?: () => void;
    onSubmitEdit?: (text: string) => void;
    onJumpContext?: () => void;
    /** Where the + button sits: before the text (web, iOS) or after it, before mic / send (Android). */
    plusPlacement?: 'start' | 'end';
    /** Where the emoji button sits: before the text (web, Android) or after it (iOS). */
    emojiPlacement?: 'start' | 'end';
    /** The host owns the + surface (e.g. a keyboard-area panel): + calls this instead of opening the menu. */
    onPlus?: () => void;
    /** With onPlus: the host's + surface is showing (the button turns, as when the menu is open). */
    plusActive?: boolean;
    /** The host owns the emoji / GIF surface: the emoji button calls this instead of opening the picker. */
    onEmoji?: () => void;
    /** With onEmoji: the host's emoji surface is showing (the button offers the keyboard back). */
    emojiActive?: boolean;
    /** A text box inside the composer took focus (a native host closes its panels as the keyboard opens). */
    onInputFocus?: () => void;
    /** Typing from the host (its emoji panel): each new `key` puts `text` in at the caret without focusing the field,
     *  so no keyboard opens. "\b" deletes the selection, or the character before the caret. An image emoji (`emoji`)
     *  goes in as one (the host's editor's `insertEmoji`), else as its text. */
    insert?:
      | { key: string | number; text: string }
      | { key: string | number; emoji: PickerEmojiItem & { kind: 'image' } };
    /** Text the host puts back in the box (a send turned down after it went): each new `key` sets the box's text to
     *  `text`, as an edit's text is set, without focusing the field. What's attached, picked or recorded stays. */
    restore?: { key: string | number; text: string };
    /** Resource key (or literal text): the text box's placeholder while something's attached (a caption). */
    attachedPlaceholder?: string;
    /** A count on Send (how many photos and videos go), shown when it's 1 or more. */
    sendCount?: number;
    /** Literal text over the media tray (e.g. "3 of 10"); with it, a header row above the thumbnails. */
    mediaLabel?: string;
    /** The header row's Clear: removes the whole media attachment. */
    onClearMedia?: () => void;
    /** Resource key (or literal text): Clear's label. */
    clearMediaLabel?: string;
    /** The host's own editor in the textarea's place (a rich-text one), once it can be shown: it registers itself
     *  (ComposerEditor) and gives the text as it changes. Without it, the textarea. */
    editor?: Snippet<[ComposerEditorArgs]>;
    /** The host's emoji for the emoji picker (every emoji, its custom ones), in place of the picker's own set. */
    emoji?: EmojiPickerSource;
    /** With `emoji`: one of them was put in at the caret (the host keeps its recent ones). */
    onEmojiPicked?: (item: PickerEmojiItem) => void;
    /** A locked one was picked (not put in) from the picker (it closes) or the emoji suggestions (`from`): the host
     *  offers to unlock it. Unlocked from a suggestion, the host's editor's `pickEmoji` puts it in the ":name"'s place. */
    onLockedEmoji?: (item: PickerEmojiItem & { kind: 'image' }, from: 'picker' | 'suggestion') => void;
    /** The ":name" being typed at the caret, without the ":", as it changes (and as ":name:" closes it); undefined
     *  once there's none. With it, the composer suggests emoji for it (a host's editor needs `pickEmoji`). */
    onEmojiQuery?: (query: string | undefined) => void;
    /** The emoji to suggest, as the host found them for a name it was given: a strip over the ":" (← → or ↑ ↓ to move,
     *  Enter or Tab to pick, Esc to close); a pick goes in the ":name"'s place. */
    emojiSuggestions?: ComposerEmojiSuggestions;
    /** One row (inline), or the text the full width over a toolbar row (stacked); auto stacks once the draft needs a
     *  second line (it wraps, or has a line break) and goes back to one row only once the draft is empty. The voice
     *  recorder is one row whatever this is. */
    layout?: ComposerLayout;
  }

  let {
    demo = 'interactive',
    placeholder = 'ui.messageComposer.placeholder',
    textDisabled = false,
    text = '',
    onInput,
    enterSends = true,
    convertEmoticons = false,
    autofocus = false,
    onSend,
    onAttach,
    attachKinds,
    onGif,
    gifs,
    onGifSearch,
    gifSearch,
    onMoreGifs,
    onPickGif,
    onVoice,
    voiceMimeType,
    voiceMaxBytes,
    onVoiceActive,
    onMentionQuery,
    mentions = [],
    onCommandQuery,
    commands = [],
    onPickCommand,
    attachment = null,
    onEditAttachment,
    onRemoveAttachment,
    onAddMedia,
    onRemoveMediaItem,
    context = null,
    onCancelContext,
    onSubmitEdit,
    onJumpContext,
    plusPlacement = 'start',
    emojiPlacement = 'start',
    onPlus,
    plusActive = false,
    onEmoji,
    emojiActive = false,
    onInputFocus,
    insert: hostInsert,
    restore,
    attachedPlaceholder = 'ui.messageComposer.addCaption',
    sendCount = 0,
    mediaLabel,
    onClearMedia,
    clearMediaLabel = 'ui.messageComposer.clearMedia',
    editor,
    emoji,
    onEmojiPicked,
    onLockedEmoji,
    onEmojiQuery,
    emojiSuggestions,
    layout = 'inline',
  }: Props = $props();
  const t = useT();

  let root: HTMLDivElement;
  let input = $state<HTMLTextAreaElement>();
  // the host's editor, while it's registered (in the textarea's place)
  let hostEditor = $state<ComposerEditor>();
  // the "@word" at its caret, as it says
  let editorMention = $state<ComposerEditorMention>();
  // the ":name" at its caret, as it says
  let editorEmoji = $state<ComposerEditorEmojiQuery>();
  // a textarea with the focus as the host's editor takes its place hands the focus on
  let focusEditor = false;
  $effect.pre(() => {
    if (editor && untrack(() => input !== undefined && document.activeElement === input)) focusEditor = true;
  });
  let search = $state<HTMLInputElement>();
  let wave = $state<HTMLDivElement>();

  // mounting straight into edit mode starts from the original text (later context changes are handled below)
  let draft = $state(untrack(() => (context?.mode === 'edit' ? context.text ?? '' : text)));
  let menu = $state<'plus' | 'picker' | null>(null);
  // the picker's tab as last picked: 0 emoji, 1 GIFs
  let picked = $state(0);
  // GIFs only for a host that takes them (none while editing, say): without, the picker is emoji only, whatever
  // tab was picked last
  const takesGifs = $derived(!!(onGif || onPickGif || demo !== 'interactive'));
  // with the text box disabled there's nothing to put an emoji in: the picker is GIFs only
  const tab = $derived(takesGifs ? (textDisabled ? 1 : picked) : 0);
  let query = $state('');
  let gifCat = $state(0);
  let voice = $state<'recording' | 'review' | null>(null);
  let secs = $state(0);
  let levels = $state<number[]>([]);
  let playing = $state(false);
  let playPos = $state(0);
  let focused = $state(false);
  let seeking = $state(false);
  let barCount = $state(40);

  let recTimer: ReturnType<typeof setInterval> | undefined;
  // a live recording, and the finished take under review
  let take: { recorder: MediaRecorder; stream: MediaStream; ctx: AudioContext; chunks: Blob[]; started: number } | null = null;
  let clip: { blob: Blob; url: string; duration: number } | null = null;
  let audio: HTMLAudioElement | null = null;
  let sending = $state(false);
  let failure = $state<'send' | 'voice' | 'mic' | null>(null);
  // the take reached voiceMaxBytes and was stopped there
  let capped = $state(false);

  // the host hears when a take starts and when it's over (sent, deleted, or the composer gone)
  let voiceReported = false;
  $effect(() => {
    const active = voice !== null;
    if (active === voiceReported) return;
    voiceReported = active;
    untrack(() => onVoiceActive?.(active));
  });
  onMount(() => () => {
    if (voiceReported) onVoiceActive?.(false);
  });
  const canRecord = $derived(
    demo !== 'interactive' || (!!onVoice && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'),
  );
  let playTimer: ReturnType<typeof setInterval> | undefined;
  let endSeek: (() => void) | null = null;

  const editing = $derived(context?.mode === 'edit');
  // + and emoji: the composer's own menu / picker, or the host's surface
  const plusOn = $derived(onPlus ? plusActive : menu === 'plus');
  const hostEmojiOn = $derived(!!onEmoji && emojiActive);
  const hostPanelOn = $derived(hostEmojiOn || (!!onPlus && plusActive));
  const emojiOn = $derived(onEmoji ? emojiActive : menu === 'picker');
  const showPlus = $derived(!editing && ((!!onAttach && attachKinds?.length !== 0) || !!onPlus || demo !== 'interactive'));

  function togglePlus() {
    if (onPlus) {
      menu = null;
      onPlus();
    } else menu = menu === 'plus' ? null : 'plus';
  }

  // the host hears the draft as it changes, not the text it started from or an edit's
  let reported = untrack(() => draft);
  $effect(() => {
    const current = draft;
    if (current === reported || untrack(() => editing)) return;
    reported = current;
    untrack(() => onInput?.(current));
  });
  // the layout: the text box's height (its wrap's, the textarea's or the host's editor's) against one line's, measured
  // as it changes size (not on each key); once stacked, only an empty draft un-stacks it, so the wider text box fitting
  // the text on one line again can't flip it back
  let fieldHeight = $state(0);
  let lineHeight = $state<number>();
  let stacked = $state(untrack(() => layout === 'stacked'));
  $effect.pre(() => {
    const next = composerStacked(layout, untrack(() => stacked), draft, measuresMultiLine(fieldHeight, lineHeight));
    if (next !== untrack(() => stacked)) stacked = next;
  });
  const stackedNow = $derived(stacked && !voice);
  // the textarea takes the height its text needs at its new width
  $effect(() => {
    void stackedNow;
    untrack(grow);
  });

  function measureLines(el: HTMLElement) {
    if (layout !== 'auto') return;
    const ro = new ResizeObserver(() => {
      const h = el.offsetHeight;
      lineHeight = oneLineHeight(lineHeight, h, draft === '');
      fieldHeight = h;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }

  const att = $derived(editing ? null : attachment);
  const hasContent = $derived(!!draft.trim() || !!att);
  const needle = $derived(query.trim().toLowerCase());
  const gifWords = $derived(needle ? [...GIF_WORDS.Trending, ...GIF_WORDS.Reactions].filter((w) => w.includes(needle)) : GIF_WORDS[GIF_CATS[gifCat]]);

  // waveform: recording shows the latest samples scrolling in from the right; review shows the whole take, played part highlighted
  const bars = $derived.by(() => {
    if (voice === 'review') {
      const step = Math.max(1, levels.length / barCount);
      return Array.from({ length: barCount }, (_, i) => ({ h: Math.round(4 + (levels[Math.floor(i * step)] ?? 0.2) * 22), played: i / barCount < playPos, idle: false }));
    }
    // always barCount slots so the waveform spans the full width; empty leading slots show a quiet baseline
    const tail = levels.slice(-barCount), pad = barCount - tail.length;
    return Array.from({ length: barCount }, (_, i) => (i < pad ? { h: 3, played: false, idle: true } : { h: Math.round(4 + tail[i - pad] * 22), played: false, idle: false }));
  });

  const plusItems: MenuItem[] = $derived(
    (
      [
        ['media', 'ui.messageComposer.photoOrVideo', 'image'],
        ['file', 'ui.messageComposer.file', 'file'],
        ['poll', 'ui.messageComposer.poll', 'poll'],
        ['prize', 'ui.messageComposer.prizeMessage', 'trophy'],
        ['crypto', 'ui.messageComposer.sendCrypto', 'wallet-send'],
        ['swap', 'ui.messageComposer.swapCrypto', 'swap'],
        ['memeFighter', 'ui.messageComposer.memeFighter', 'joystick'],
      ] as const
    )
      .filter(([kind]) => !attachKinds || attachKinds.includes(kind))
      .map(([kind, label, icon]) => ({ label: t(label), mask: `var(--icon-${icon}) center/contain no-repeat`, onSelect: () => attach(kind) })),
  );

  function attach(kind: AttachKind) {
    menu = null;
    onAttach?.(kind);
  }

  function grow() {
    const el = input;
    if (!el) return;
    // back to its one line, then as tall as its text, which the CSS caps (both follow --text-scale)
    el.style.height = '';
    el.style.height = `${el.scrollHeight - 14}px`;
    el.style.overflowY = el.scrollHeight > el.clientHeight ? 'auto' : 'hidden';
  }

  // the draft set from outside the text box (an edit's text, emptied after a send): the host's editor takes it too
  function setDraft(next: string) {
    draft = next;
    keptEmoticons = [];
    hostEditor?.setText(next);
  }

  /** The text box takes the focus: the host's editor, else the textarea. */
  function focusField(options?: FocusOptions) {
    if (hostEditor) hostEditor.focus();
    else if (input) input.focus(options);
    // the host's editor is on its way (it registers once it's made): it takes the focus then
    else if (editor) focusEditor = true;
  }

  // the host's editor registers as it's made: it starts from the draft (typed in the textarea before it came, say)
  function registerEditor(ed: ComposerEditor): () => void {
    hostEditor = ed;
    if (draft) ed.setText(draft);
    if (focusEditor) {
      focusEditor = false;
      ed.focus();
    }
    return () => {
      if (hostEditor === ed) {
        hostEditor = undefined;
        editorMention = undefined;
        editorEmoji = undefined;
      }
    };
  }

  // an edit at the selection (the end of the draft without a field): the caret moves with it; `focus` takes focus too
  async function editDraft(edit: (text: string, start: number, end: number) => TextEdit, focus: boolean) {
    const el = input;
    const next = edit(draft, el ? el.selectionStart : draft.length, el ? el.selectionEnd : draft.length);
    keptEmoticons = moveKept(keptEmoticons, draft, next.text);
    draft = next.text;
    await tick();
    if (el) {
      if (focus) el.focus();
      el.selectionStart = el.selectionEnd = next.caret;
    }
    caret = next.caret;
    grow();
  }

  const uid = $props.id();

  // bot commands: the draft's first line, while it starts with "/", goes to the host, which offers the commands for it
  const commandListId = `${uid}-commands`;
  let commandIndex = $state(0);
  // Esc, or a pick that didn't go, closes the list until the draft changes
  let dismissedCommand = $state<string | undefined>(undefined);
  let picking = $state(false);
  const commandText = $derived(editing || voice ? undefined : /^\/.*/.exec(draft)?.[0]);
  const commandOpen = $derived(
    focused && commandText !== undefined && commands.length > 0 && !menu && !picking && dismissedCommand !== draft,
  );
  const activeCommand = $derived(Math.min(commandIndex, commands.length - 1));

  let reportedCommand: string | undefined = undefined;
  $effect(() => {
    const query = commandText;
    if (query === reportedCommand) return;
    reportedCommand = query;
    commandIndex = 0;
    untrack(() => onCommandQuery?.(query));
  });

  // whether what a command opened has the focus: the GIF picker, the host's emoji surface, or a search field elsewhere
  // in the page (a dialog's own field doesn't count: the command's arguments were asked for in it)
  function focusTaken(): boolean {
    if (menu === 'picker' || hostPanelOn) return true;
    const el = document.activeElement;
    return el instanceof HTMLInputElement && !root?.contains(el) && !el.closest('[aria-modal="true"]');
  }

  async function pickCommand(c: ComposerCommand) {
    if (picking) return;
    const at = draft;
    picking = true;
    let sent = false;
    try {
      sent = (await onPickCommand?.(c)) === true;
    } catch {
      sent = false;
    } finally {
      picking = false;
    }
    if (sent) {
      // anything typed meanwhile stays
      if (draft === at) setDraft('');
      await tick();
      grow();
      if (!focusTaken()) focusField();
    } else dismissedCommand = draft;
  }

  // the list's keys, while it's open: true when the key was the list's
  function commandKey(e: KeyboardEvent): boolean {
    if (!commandOpen || e.isComposing) return false;
    const n = commands.length;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        commandIndex = (activeCommand + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        void tick().then(() => document.getElementById(`${commandListId}-${activeCommand}`)?.scrollIntoView({ block: 'nearest' }));
        break;
      case 'Enter':
      case 'Tab':
        if (e.shiftKey) return false;
        void pickCommand(commands[activeCommand]);
        break;
      case 'Escape':
        dismissedCommand = draft;
        e.stopPropagation();
        break;
      default:
        return false;
    }
    e.preventDefault();
    return true;
  }

  // mentions: the "@word" at the caret goes to the host, which offers who to mention for it
  const mentionListId = `${uid}-mentions`;
  let caret = $state(0);
  let mentionIndex = $state(0);
  // Esc closes the list for that "@word" (until it's gone)
  let dismissedAt = $state<number | undefined>(undefined);
  const mention = $derived(!focused ? undefined : hostEditor ? editorMention : mentionAt(draft, Math.min(caret, draft.length)));
  const mentionOpen = $derived(!!mention && mentions.length > 0 && !menu && !voice && !commandOpen && dismissedAt !== mention.start);
  const activeMention = $derived(Math.min(mentionIndex, mentions.length - 1));

  function syncCaret() {
    if (input) caret = input.selectionEnd;
  }

  let reportedMention: string | undefined = undefined;
  $effect(() => {
    const query = mention?.query;
    if (query === reportedMention) return;
    reportedMention = query;
    mentionIndex = 0;
    if (query === undefined) dismissedAt = undefined;
    untrack(() => onMentionQuery?.(query));
  });

  function pickMention(m: ComposerMention) {
    const at = mention;
    if (!at) return;
    if (hostEditor) hostEditor.insertMention(m);
    else void editDraft((d, _start, end) => insertMention(d, at.start, end, m.handle), true);
  }

  // the list's keys, while it's open: true when the key was the list's
  function mentionKey(e: KeyboardEvent): boolean {
    if (!mentionOpen || !mention || e.isComposing) return false;
    const n = mentions.length;
    switch (e.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        mentionIndex = (activeMention + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        // the highlighted one stays in view
        void tick().then(() => document.getElementById(`${mentionListId}-${activeMention}`)?.scrollIntoView({ block: 'nearest' }));
        break;
      case 'Enter':
      case 'Tab':
        if (e.shiftKey) return false;
        pickMention(mentions[activeMention]);
        break;
      case 'Escape':
        dismissedAt = mention.start;
        e.stopPropagation();
        break;
      default:
        return false;
    }
    e.preventDefault();
    return true;
  }

  // emoji suggestions: the ":name" at the caret goes to the host, which finds the emoji for it, shown in a strip over
  // the ":"
  const emojiListId = `${uid}-emoji`;
  // where the strip's first emoji sits from its left edge: its padding and half a cell, less half a ":"
  const STRIP_INSET = 18;
  let emojiIndex = $state(0);
  // Esc closes the strip for that ":name" (until it's gone)
  let dismissedEmojiAt = $state<number | undefined>(undefined);
  const suggestsEmoji = $derived(!!onEmojiQuery && (!hostEditor || !!hostEditor.pickEmoji));
  const emojiAt = $derived(
    !focused || !suggestsEmoji ? undefined : hostEditor ? editorEmoji : emojiQueryAt(draft, Math.min(caret, draft.length)),
  );
  const emojiItems = $derived(emojiAt && !emojiAt.closed ? suggestionsFor(emojiAt.query, emojiSuggestions) : []);
  const emojiOpen = $derived(
    !!emojiAt && emojiItems.length > 0 && !menu && !voice && !commandOpen && !mentionOpen && dismissedEmojiAt !== emojiAt.start,
  );
  const activeEmoji = $derived(Math.min(emojiIndex, emojiItems.length - 1));
  const activeEmojiItem = $derived(emojiOpen ? emojiItems[activeEmoji] : undefined);

  // the ":name" last seen open, and one just closed by its second ":" (typed, not pasted or come back to): the one
  // named that goes in once the host has found it
  let openEmoji: { start: number; query: string } | undefined;
  let closedEmoji = $state<{ start: number; query: string }>();
  let reportedEmoji: string | undefined = undefined;
  $effect(() => {
    const at = emojiAt;
    if (at && !at.closed) openEmoji = { start: at.start, query: at.query };
    else if (at && openEmoji?.start === at.start && openEmoji.query === at.query) {
      openEmoji = undefined;
      closedEmoji = { start: at.start, query: at.query };
    } else if (!at) openEmoji = undefined;
    const query = at?.query;
    if (query === reportedEmoji) return;
    reportedEmoji = query;
    emojiIndex = 0;
    if (query === undefined) dismissedEmojiAt = undefined;
    untrack(() => onEmojiQuery?.(query));
  });
  $effect(() => {
    const closed = closedEmoji;
    if (!closed) return;
    const at = emojiAt;
    if (!at?.closed || at.start !== closed.start || at.query !== closed.query) {
      closedEmoji = undefined;
      return;
    }
    const found = emojiSuggestions;
    // the host's still looking
    if (found?.query.toLowerCase() !== closed.query.toLowerCase()) return;
    closedEmoji = undefined;
    const exact = found.exact;
    if (exact && !(exact.kind === 'image' && exact.locked)) untrack(() => pickSuggestion(exact));
  });

  function pickSuggestion(item: PickerEmojiItem) {
    const at = emojiAt;
    if (!at) return;
    if (item.kind === 'image' && item.locked) {
      onLockedEmoji?.(item, 'suggestion');
      return;
    }
    if (hostEditor?.pickEmoji) hostEditor.pickEmoji(item.kind === 'char' ? { kind: 'char', char: item.char } : { kind: 'image', code: item.code });
    else void editDraft((d, _start, end) => insertEmojiAt(d, at.start, end, item.kind === 'char' ? item.char : item.text), true);
    onEmojiPicked?.(item);
  }

  // the strip's keys, while it's open: true when the key was the strip's
  function emojiKey(e: KeyboardEvent): boolean {
    if (!emojiOpen || !emojiAt || e.isComposing) return false;
    const n = emojiItems.length;
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
      case 'ArrowLeft':
      case 'ArrowUp':
        // word and line moves stay the text box's
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return false;
        emojiIndex = (activeEmoji + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        void tick().then(() => document.getElementById(`${emojiListId}-${activeEmoji}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
        break;
      case 'Enter':
      case 'Tab':
        if (e.shiftKey) return false;
        pickSuggestion(emojiItems[activeEmoji]);
        break;
      case 'Escape':
        dismissedEmojiAt = emojiAt.start;
        e.stopPropagation();
        break;
      default:
        return false;
    }
    e.preventDefault();
    return true;
  }

  // where the strip goes in the composer: over the ":" (the host's editor says where it's drawn; the textarea's is
  // measured), inside the composer's width; without it, where the other lists go
  let stripWidth = $state(0);
  const stripAt = $derived.by(() => {
    if (!emojiOpen || !emojiAt) return undefined;
    const anchor = hostEditor ? editorEmoji?.anchor : input ? textareaPoint(input, emojiAt.start) : undefined;
    if (!anchor || !root) return undefined;
    const box = root.getBoundingClientRect();
    return { left: stripLeft(anchor.left - box.left, STRIP_INSET, stripWidth, box.width), bottom: box.bottom - anchor.top + 6 };
  });

  const emojiKeyOf = (item: PickerEmojiItem) => (item.kind === 'char' ? item.char : item.code);

  // emoticons: in the textarea, one just finished (a space or ". , ! ?" typed after it) turns into its emoji; the host's
  // editor turns its own (`ComposerEditorArgs.emoticons`). Never pasted text. Backspace or Ctrl/⌘+Z straight after
  // takes it back, and that one stays as typed.
  let emoticon: EmoticonReplaced | undefined;
  // where the ones taken back start, moved with each edit (the draft set from outside starts over)
  let keptEmoticons: number[] = [];

  function emoticonTyped(e: Event) {
    if (!convertEmoticons || !(e instanceof InputEvent) || e.inputType !== 'insertText' || e.isComposing) return;
    const typed = e.data ?? '';
    const el = input;
    if (!el || el.selectionStart !== el.selectionEnd || !endsEmoticon(typed)) return;
    const r = replaceEmoticon(draft, el.selectionEnd, typed.length, keptEmoticons);
    if (!r) return;
    emoticon = r;
    void editDraft(() => r, false);
  }

  // Backspace or undo with nothing changed since one turned into its emoji: the emoticon back, as typed
  function emoticonKey(e: KeyboardEvent): boolean {
    const r = emoticon;
    const el = input;
    if (!r || hostEditor || !el || e.isComposing || !undoesEmoticon(e)) return false;
    if (draft !== r.text || el.selectionStart !== r.caret || el.selectionEnd !== r.caret) return false;
    emoticon = undefined;
    e.preventDefault();
    void editDraft(() => revertEmoticon(r), false);
    keptEmoticons = [...keptEmoticons, r.start];
    return true;
  }

  // Enter sends: an emoticon ending at the caret turns into its emoji first
  function emoticonAtSend() {
    if (!convertEmoticons) return;
    if (hostEditor) {
      hostEditor.convertEmoticon?.();
      return;
    }
    const el = input;
    if (!el || el.selectionStart !== el.selectionEnd) return;
    const r = replaceEmoticon(draft, el.selectionEnd, 0, keptEmoticons);
    if (r) draft = r.text;
  }

  // the composer's own emoji picker: at the caret, focusing the field
  function insert(text: string) {
    if (hostEditor) hostEditor.insertText(text, true);
    else void editDraft((d, a, b) => insertAt(d, a, b, text), true);
  }

  // one of the host's emoji picked: a character as the picker's own, an image emoji as one (the host's editor's) or
  // its text; a locked one is the host's to offer
  function pickEmoji(item: PickerEmojiItem) {
    if (item.kind === 'char') insert(item.char);
    else if (item.locked) {
      menu = null;
      onLockedEmoji?.(item, 'picker');
      return;
    } else if (hostEditor?.insertEmoji) hostEditor.insertEmoji(item.code, true);
    else insert(item.text);
    onEmojiPicked?.(item);
  }

  // GIFs: the host searches what the tab asks for (`onGifSearch`), once per change, or again after it failed
  let gifTimer: ReturnType<typeof setTimeout> | undefined;
  let gifAsked: string | undefined;
  function askGifs(q: string) {
    clearTimeout(gifTimer);
    if (!asksForGifs(q, gifAsked, gifs?.status)) return;
    gifAsked = q;
    onGifSearch?.(q);
  }
  const categoryQuery = (i: number) => GIF_CAT_QUERIES[GIF_CATS[i]];

  // typed into the GIF search: searched once typing pauses; emptied, the category's GIFs again. The picker closed
  // (a GIF picked, Esc, a click outside) or the Emoji tab picked before the pause: nothing is searched
  function typedGif() {
    clearTimeout(gifTimer);
    const q = query.trim();
    if (!q) askGifs(categoryQuery(gifCat));
    else if (q.length >= GIF_SEARCH_MIN)
      gifTimer = setTimeout(() => {
        if (menu === 'picker' && tab === 1) askGifs(q);
      }, GIF_SEARCH_DELAY);
  }

  function pickCategory(i: number) {
    gifCat = i;
    query = '';
    askGifs(categoryQuery(i));
  }

  // a related term offered for a search that found none: its search, in the field
  function searchTerm(term: string) {
    query = term;
    askGifs(term);
  }

  // the host opens the GIF tab on a search
  let lastGifSearch = untrack(() => gifSearch?.key);
  $effect(() => {
    const next = gifSearch;
    if (!next || next.key === lastGifSearch) return;
    lastGifSearch = next.key;
    untrack(async () => {
      if (!takesGifs || !gifs) return;
      menu = 'picker';
      picked = 1;
      gifCat = 0;
      searchTerm(next.query);
      await tick();
      search?.focus({ preventScroll: true });
    });
  });

  // the picker closes and the text box takes the focus, for a caption should the host attach the GIF
  function pickGif(gif: ComposerGif) {
    clearTimeout(gifTimer);
    menu = null;
    onPickGif?.(gif);
    if (!hostPanelOn) focusField({ preventScroll: true });
  }

  // the host's text put back in the box (a send turned down after it went), in place of what's there; the mounted
  // composer takes it, so what's attached, picked or recorded stays
  let lastRestore = untrack(() => restore?.key);
  $effect(() => {
    const next = restore;
    if (!next || next.key === lastRestore) return;
    lastRestore = next.key;
    untrack(async () => {
      setDraft(next.text);
      await tick();
      grow();
    });
  });

  // near the grid's end, the next page (not while one is on its way)
  function gifScrolled(e: Event) {
    const el = e.currentTarget as HTMLElement;
    if (gifs && gifs.status !== 'loading' && el.scrollHeight - el.scrollTop - el.clientHeight < 300) onMoreGifs?.();
  }

  // the host's typing (its emoji panel): at the caret, without focusing the field (focus would raise the keyboard)
  let lastInsert = untrack(() => hostInsert?.key);
  $effect(() => {
    const next = hostInsert;
    if (!next || next.key === lastInsert) return;
    lastInsert = next.key;
    // "\b" deletes the selection, or the whole character (an emoji with its skin tone, a flag) before the caret; an
    // image emoji goes in as one where the host's editor can, else as its text
    untrack(() => {
      const ed = hostEditor;
      if ('emoji' in next && ed?.insertEmoji) {
        ed.insertEmoji(next.emoji.code, false);
        return;
      }
      const text = 'emoji' in next ? next.emoji.text : next.text;
      if (ed) {
        if (text === '\b') ed.deleteBackward();
        else ed.insertText(text, false);
      } else void editDraft(text === '\b' ? deleteBackward : (d, a, b) => insertAt(d, a, b, text), false);
    });
  });

  async function send() {
    if (editing) {
      // an emptied edit is not submitted; deleting the message is a separate action
      if (draft.trim()) onSubmitEdit?.(draft.trim());
      return;
    }
    if (!hasContent || sending || picking) return;
    // a command typed by name is run, not posted for everyone to read
    const command = dismissedCommand === draft ? undefined : typedCommand(commandText, commands, activeCommand);
    if (command) return pickCommand(command);
    const text = draft.trim();
    failure = null;
    const result = onSend?.(text);
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      sending = true;
      try {
        // false: the user backed out (the host kept it), so the draft stays without an error
        const sent = await result;
        // anything typed while it was sending stays
        if (sent !== false && draft.trim() === text) setDraft('');
      } catch {
        failure = 'send';
      } finally {
        sending = false;
      }
    } else setDraft('');
    await tick();
    grow();
    // not into the text box while the host's panel shows in the keyboard's place: focus would raise the keyboard
    if (!hostPanelOn) focusField();
  }

  /** Focuses the text box (a native host's keyboard glyph, bringing the keyboard back in place of its panel). */
  export function focus() {
    focusField({ preventScroll: true });
  }

  function startTicking() {
    clearInterval(recTimer);
    let n = 0;
    recTimer = setInterval(() => {
      n++;
      levels = [...levels, amp()].slice(-200);
      if (n % 8 === 0) secs++;
    }, 125);
  }

  function resume() {
    const dur = Math.max(1, secs) * 1000;
    clearInterval(playTimer);
    playing = true;
    if (clip) {
      // the real take: play it and follow its position
      const a = (audio ??= new Audio(clip.url));
      const length = clip.duration;
      a.currentTime = Math.min(playPos, 0.999) * length;
      a.onended = () => {
        clearInterval(playTimer);
        playPos = 1;
        playing = false;
      };
      a.play().catch(() => (playing = false));
      playTimer = setInterval(() => (playPos = Math.min(1, a.currentTime / length)), 100);
      return;
    }
    playTimer = setInterval(() => {
      const next = playPos + 100 / dur;
      if (next >= 1) {
        clearInterval(playTimer);
        playPos = 1;
        playing = false;
      } else playPos = next;
    }, 100);
  }

  // a pending microphone request: a newer request, Delete / Esc, or unmounting makes it stale (its stream is stopped)
  let startRun = 0;
  let starting = false;
  let destroyed = false;

  async function startRecording() {
    if (voice || starting || !canRecord) return;
    menu = null;
    failure = null;
    if (demo !== 'interactive') {
      voice = 'recording';
      secs = 0;
      levels = [];
      startTicking();
      return;
    }
    const run = ++startRun;
    starting = true;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (run === startRun) {
        starting = false;
        if (!destroyed) failure = 'mic';
      }
      return;
    }
    if (destroyed || run !== startRun) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    starting = false;
    capped = false;
    const recorder = new MediaRecorder(stream, voiceMimeType && MediaRecorder.isTypeSupported(voiceMimeType) ? { mimeType: voiceMimeType } : undefined);
    const chunks: Blob[] = [];
    let bytes = 0;
    recorder.ondataavailable = (e) => {
      if (!e.data.size) return;
      chunks.push(e.data);
      bytes += e.data.size;
      // at the host's limit the take stops for review, and says why
      if (voiceMaxBytes && bytes >= voiceMaxBytes && take?.recorder === recorder && voice === 'recording') {
        capped = true;
        void stopRecording();
      }
    };
    // live levels from the microphone for the waveform
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    const started = performance.now();
    take = { recorder, stream, ctx, chunks, started };
    // with a limit, the audio comes in slices (as the app's old recorder took it) so it's counted as it grows
    if (voiceMaxBytes) recorder.start(200);
    else recorder.start();
    voice = 'recording';
    secs = 0;
    levels = [];
    clearInterval(recTimer);
    recTimer = setInterval(() => {
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      levels = [...levels, Math.min(1, 0.12 + Math.sqrt(sum / buf.length) * 3)].slice(-200);
      secs = Math.floor((performance.now() - started) / 1000);
    }, 125);
  }

  // stops the live recording and hands back its audio (null when there was none, e.g. a demo state)
  async function finishTake(keep: boolean): Promise<{ blob: Blob; duration: number } | null> {
    clearInterval(recTimer);
    const tk = take;
    take = null;
    if (!tk) return null;
    const duration = (performance.now() - tk.started) / 1000;
    if (tk.recorder.state !== 'inactive') {
      const stopped = new Promise<void>((resolve) => (tk.recorder.onstop = () => resolve()));
      tk.recorder.stop();
      await stopped;
    }
    tk.stream.getTracks().forEach((track) => track.stop());
    tk.ctx.close().catch(() => {
      // already closed
    });
    return keep ? { blob: new Blob(tk.chunks, { type: tk.recorder.mimeType }), duration } : null;
  }

  function dropClip() {
    audio?.pause();
    audio = null;
    if (clip) URL.revokeObjectURL(clip.url);
    clip = null;
  }

  async function stopRecording() {
    const got = await finishTake(true);
    if (got) {
      dropClip();
      clip = { blob: got.blob, url: URL.createObjectURL(got.blob), duration: got.duration };
      secs = Math.max(1, Math.round(got.duration));
    }
    voice = 'review';
    playPos = 0;
    playing = false;
  }

  function resetVoice() {
    // also cancels a microphone request still waiting on the permission prompt
    startRun++;
    starting = false;
    clearInterval(recTimer);
    clearInterval(playTimer);
    void finishTake(false);
    dropClip();
    voice = null;
    capped = false;
    secs = 0;
    levels = [];
    playing = false;
    playPos = 0;
  }

  // Delete / Esc: not while the voice note is being sent (a failure keeps the take for another try)
  function discardVoice() {
    if (sending) return;
    resetVoice();
  }

  async function sendVoice() {
    if (sending) return;
    if (voice === 'recording') await stopRecording();
    // demo states have no audio: nothing is sent
    if (!clip || !onVoice) {
      resetVoice();
      return;
    }
    clearInterval(playTimer);
    audio?.pause();
    playing = false;
    failure = null;
    sending = true;
    try {
      const sent = await onVoice({ blob: clip.blob, duration: Math.round(clip.duration * 10) / 10, mimeType: clip.blob.type });
      // false: the user backed out, and the take stays in review without an error
      if (sent !== false) resetVoice();
    } catch {
      // the take stays in review so it can be sent again
      failure = 'voice';
    } finally {
      sending = false;
    }
  }

  function togglePlay() {
    if (playing) {
      clearInterval(playTimer);
      audio?.pause();
      playing = false;
      return;
    }
    if (playPos >= 1) playPos = 0;
    resume();
  }

  async function togglePicker() {
    if (onEmoji) {
      menu = null;
      onEmoji();
      return;
    }
    const opening = menu !== 'picker';
    menu = opening ? 'picker' : null;
    query = '';
    // opened on the GIF tab: its category's GIFs, not the last search's
    if (opening && tab === 1 && gifs) askGifs(categoryQuery(gifCat));
    if (opening && demo === 'interactive') {
      await tick();
      search?.focus({ preventScroll: true });
    }
  }

  function rootKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (context && !menu && !voice) {
      e.stopPropagation();
      onCancelContext?.();
    } else if (menu) {
      e.stopPropagation();
      menu = null;
      focusField();
    } else if (voice || starting) {
      e.stopPropagation();
      discardVoice();
    }
  }

  // review waveform doubles as a seek slider: click/drag anywhere, arrows step 1s, Home/End jump
  function seekStart(e: PointerEvent) {
    const el = wave;
    if (voice !== 'review' || !el) return;
    e.preventDefault();
    const at = (x: number) => {
      const r = el.getBoundingClientRect();
      return Math.max(0, Math.min(1, (x - r.left) / r.width));
    };
    const wasPlaying = playing;
    clearInterval(playTimer);
    audio?.pause();
    playPos = at(e.clientX);
    seeking = true;
    playing = false;
    el.focus({ preventScroll: true });
    const move = (ev: PointerEvent) => (playPos = at(ev.clientX));
    const up = () => {
      endSeek?.();
      seeking = false;
      if (wasPlaying) resume();
    };
    endSeek = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      endSeek = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  // moves the playhead; the real take follows, so the play timer doesn't snap it back
  function seekTo(pos: number) {
    playPos = pos;
    if (audio && clip) audio.currentTime = Math.min(pos, 0.999) * clip.duration;
  }

  function seekKey(e: KeyboardEvent) {
    if (voice !== 'review') return;
    const step = 1 / Math.max(1, secs);
    const k = ({ ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step } as Record<string, number>)[e.key];
    if (k != null) {
      e.preventDefault();
      seekTo(Math.max(0, Math.min(1, playPos + k)));
    } else if (e.key === 'Home') {
      e.preventDefault();
      seekTo(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      seekTo(1);
    } else if (e.key === ' ') {
      e.preventDefault();
      togglePlay();
    }
  }

  function applyDemo(d: Props['demo']) {
    if (!d || d === 'interactive') return;
    clearInterval(recTimer);
    clearInterval(playTimer);
    menu = null;
    voice = null;
    setDraft('');
    picked = 0;
    playing = false;
    playPos = 0;
    focused = false;
    if (d === 'typing') {
      setDraft('Shipping the composer today — anyone want a preview?');
      focused = true;
    } else if (d === 'plus') menu = 'plus';
    else if (d === 'emoji') menu = 'picker';
    else if (d === 'gif') {
      menu = 'picker';
      picked = 1;
    } else if (d === 'recording' || d === 'review') {
      levels = Array.from({ length: 160 }, amp);
      voice = d;
      secs = d === 'recording' ? 7 : 12;
      if (d === 'recording') startTicking();
      else playPos = 0.35;
    }
  }

  // demo changes re-apply the forced state
  $effect(() => {
    const d = demo;
    untrack(() => applyDemo(d));
  });

  // reply/edit context: edit pre-fills the original text, in place of what was being written; leaving edit (saved,
  // cancelled, or straight into a reply) empties the box: nothing from before the edit comes back. Both move focus
  // into the input
  let prevContext = untrack(() => context);
  $effect(() => {
    const next = context;
    untrack(async () => {
      const prev = prevContext;
      prevContext = next;
      if (prev?.key === next?.key) return;
      if (next?.mode === 'edit') {
        setDraft(next.text ?? '');
        menu = null;
        await tick();
        // the host's editor has its caret at the end already
        if (hostEditor) hostEditor.focus();
        else if (input) {
          input.focus({ preventScroll: true });
          input.selectionStart = input.selectionEnd = input.value.length;
          grow();
        }
      } else {
        // leaving edit drops the edited message's text
        if (prev?.mode === 'edit') {
          setDraft('');
          await tick();
          grow();
        }
        if (next) focusField({ preventScroll: true });
      }
    });
  });

  onMount(() => {
    const down = (e: MouseEvent) => {
      if (menu && !root.contains(e.target as Node)) menu = null;
    };
    document.addEventListener('mousedown', down);
    // a draft the composer starts from takes the height it needs
    if (draft) tick().then(grow);
    // a dialog that opened first (say from a link) keeps the focus
    if (autofocus && !document.querySelector('[aria-modal="true"]')) focusField({ preventScroll: true });
    // bar count follows the available width: one 3px bar per ~5px, so spacing stays tight at any size
    const fit = () => (barCount = Math.max(16, Math.min(120, Math.floor((root.getBoundingClientRect().width - 170) / 5))));
    const ro = new ResizeObserver(fit);
    ro.observe(root);
    fit();
    return () => {
      destroyed = true;
      startRun++;
      document.removeEventListener('mousedown', down);
      clearTimeout(gifTimer);
      ro.disconnect();
      endSeek?.();
      clearInterval(recTimer);
      clearInterval(playTimer);
      void finishTake(false);
      dropClip();
    };
  });

  // the text box's keys: the lists' first, then Enter to send
  function fieldKey(e: KeyboardEvent) {
    if (commandKey(e)) return;
    if (mentionKey(e)) return;
    if (emojiKey(e)) return;
    if (emoticonKey(e)) return;
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && (enterSends || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      emoticonAtSend();
      send();
    }
  }

  // what the host's editor is given: the textarea's placeholder, aria and keys (its sizes are .input-wrap's)
  const editorArgs: ComposerEditorArgs = $derived({
    placeholder: t(att ? attachedPlaceholder : placeholder),
    aria: {
      ...(onMentionQuery || onCommandQuery || onEmojiQuery ? { 'aria-autocomplete': 'list' } : {}),
      ...(commandOpen
        ? { 'aria-controls': commandListId, 'aria-activedescendant': `${commandListId}-${activeCommand}` }
        : mentionOpen
          ? { 'aria-controls': mentionListId, 'aria-activedescendant': `${mentionListId}-${activeMention}` }
          : emojiOpen
            ? { 'aria-controls': emojiListId, 'aria-activedescendant': `${emojiListId}-${activeEmoji}` }
            : {}),
    },
    onText: (next: string) => (draft = next),
    onKeydown: fieldKey,
    onFocus: () => (focused = true),
    onBlur: () => (focused = false),
    onMention: (m: ComposerEditorMention | undefined) => (editorMention = m),
    onEmojiQuery: (q: ComposerEditorEmojiQuery | undefined) => (editorEmoji = q),
    emoticons: convertEmoticons,
    register: registerEditor,
  });

  const contextLabel = $derived(
    editing ? t('ui.messageComposer.editingMessage') : context?.name ? t('ui.messageComposer.replyingTo', { name: context.name }) : t('ui.messageComposer.replyingToMessage'),
  );
  const removeLabel = $derived(
    t(att?.type === 'swap' ? 'ui.messageComposer.removeSwap' : att?.type === 'transfer' ? 'ui.messageComposer.removeTransfer' : att?.type === 'file' ? 'ui.messageComposer.removeFile' : 'ui.messageComposer.removePrize'),
  );
  const chip = $derived.by(() => {
    if (!att || att.type === 'media') return null;
    if (att.type === 'file') return { label: att.title, meta: att.summary, title: '' };
    if (att.type === 'swap') return { label: att.title, meta: att.summary, title: att.hint };
    const label = att.type === 'transfer' ? att.title : t('ui.messageComposer.prizeLabel', { amount: att.amountText });
    return {
      label,
      meta: att.feeText ? t('ui.messageComposer.withFee', { summary: att.summary, fee: att.feeText }) : att.summary,
      title: att.totalText ? t('ui.messageComposer.totalInclFees', { summary: att.summary, total: att.totalText }) : '',
    };
  });
</script>

<div
  class="composer"
  bind:this={root}
  onkeydown={rootKey}
  onfocusin={(e) => {
    const el = e.target as HTMLElement | null;
    if (el?.tagName === 'TEXTAREA' || el?.tagName === 'INPUT' || el?.isContentEditable) onInputFocus?.();
  }}
  role="group"
>
  <!-- the popups say they're open (data-composer-popup), so a host can keep its own layers (its toasts) clear of them -->
  {#if menu === 'plus'}
    <div class="popup" data-composer-popup>
      <Menu heading={t('ui.messageComposer.addHeading')} minWidth="232px" items={plusItems} />
    </div>
  {/if}
  {#if commandOpen}
    <!-- TODO(design): no bot command list in the design; drawn as the mention list -->
    <div class="popup mentions commands" data-composer-popup id={commandListId} role="listbox" aria-label={t('ui.messageComposer.commands')}>
      {#each commands as c, i (c.key)}
        <!-- the text box keeps the focus (and the keys: aria-activedescendant) -->
        <div
          class="mention command"
          class:on={i === activeCommand}
          id="{commandListId}-{i}"
          role="option"
          tabindex="-1"
          aria-selected={i === activeCommand}
          onmousedown={(e) => e.preventDefault()}
          onmousemove={() => (commandIndex = i)}
          onclick={() => pickCommand(c)}
        >
          <span class="mention-avatar" style:background={c.avatar ? `center/cover no-repeat ${cssUrl(c.avatar)}` : undefined}>
            {#if !c.avatar}<span class="mention-icon" style:mask="var(--icon-bot) center/contain no-repeat"></span>{/if}
          </span>
          <span class="command-text">
            <span class="command-line">
              <span class="mention-name">/{c.name}</span>
              {#each c.params as p}<span class="command-param" class:required={p.required}>{p.name}</span>{/each}
            </span>
            {#if c.description}<span class="command-description">{c.description}</span>{/if}
          </span>
          <span class="mention-handle">{c.botName}</span>
        </div>
      {/each}
    </div>
  {/if}
  {#if mentionOpen}
    <!-- TODO(design): no mention list in the design; drawn as the composer's other popups -->
    <div class="popup mentions" data-composer-popup id={mentionListId} role="listbox" aria-label={t('ui.messageComposer.mentions')}>
      {#each mentions as m, i (m.key)}
        <!-- the text box keeps the focus (and the keys: aria-activedescendant) -->
        <div
          class="mention"
          class:on={i === activeMention}
          id="{mentionListId}-{i}"
          role="option"
          tabindex="-1"
          aria-selected={i === activeMention}
          onmousedown={(e) => e.preventDefault()}
          onmousemove={() => (mentionIndex = i)}
          onclick={() => pickMention(m)}
        >
          <span class="mention-avatar" style:background={m.avatar ? `center/cover no-repeat ${cssUrl(m.avatar)}` : undefined}>
            {#if !m.avatar}<span class="mention-icon" style:mask="var(--icon-{m.group ? 'users' : 'user'}) center/contain no-repeat"></span>{/if}
          </span>
          <span class="mention-name">{m.name}</span>
          {#if m.handle !== m.name}<span class="mention-handle">@{m.handle}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}
  {#if emojiOpen}
    <!-- TODO(design): no emoji suggestions in the design; a strip over the ":", drawn as the composer's other popups.
         The text box keeps the focus (and the keys: aria-activedescendant); the name after the emoji is the
         highlighted one's (with its price while it's locked) -->
    <div
      class="popup emoji-strip"
      data-composer-popup
      bind:offsetWidth={stripWidth}
      style:left={stripAt ? `${stripAt.left}px` : undefined}
      style:bottom={stripAt ? `${stripAt.bottom}px` : undefined}
    >
      <div class="suggestions" id={emojiListId} role="listbox" aria-orientation="horizontal" aria-label={t('ui.messageComposer.emoji')}>
        {#each emojiItems as item, i (emojiKeyOf(item))}
          <div
            class="suggestion"
            class:on={i === activeEmoji}
            class:locked={item.kind === 'image' && item.locked}
            id="{emojiListId}-{i}"
            role="option"
            tabindex="-1"
            aria-selected={i === activeEmoji}
            aria-label={item.kind === 'image' && item.locked && item.lockedNote ? `${item.name}, ${item.lockedNote}` : item.name}
            title={item.name}
            onmousedown={(e) => e.preventDefault()}
            onmousemove={() => (emojiIndex = i)}
            onclick={() => pickSuggestion(item)}
          >
            {#if item.kind === 'char'}{item.char}{:else}<img class="suggestion-image" src={item.url} alt="" draggable="false" />{/if}
          </div>
        {/each}
      </div>
      {#if activeEmojiItem}
        <span class="suggestion-name" aria-hidden="true"
          ><span class="suggestion-label">{activeEmojiItem.name}</span
          >{#if activeEmojiItem.kind === 'image' && activeEmojiItem.locked && activeEmojiItem.lockedNote}<span class="suggestion-lock"
              ><span class="lock-icon"></span>{activeEmojiItem.lockedNote}</span
            >{/if}</span
        >
      {/if}
    </div>
  {/if}
  {#if menu === 'picker'}
    <div class="popup picker" data-composer-popup role="dialog" aria-label={t(tab ? 'ui.messageComposer.gifs' : 'ui.messageComposer.emoji')}>
      {#if takesGifs && !textDisabled}
        <SegmentedTabs
          labels={[t('ui.messageComposer.emoji'), t('ui.messageComposer.gif')]}
          selectedIndex={tab}
          dotOnLast={false}
          onSelect={(i) => {
            picked = i;
            query = '';
            if (i === 1 && gifs) askGifs(categoryQuery(gifCat));
          }}
        />
      {/if}
      {#if tab === 0}
        <div class="emoji-area">
          <div class="fill">
            <EmojiPicker onPick={insert} onClose={() => (menu = null)} autoFocus={demo === 'interactive'} source={emoji} onPickItem={pickEmoji} columns={emoji ? 10 : 8} />
          </div>
        </div>
      {:else}
        <div class="search">
          <span class="search-icon"></span>
          <input bind:this={search} bind:value={query} oninput={typedGif} placeholder={gifs?.credit?.searchPlaceholder ?? t('ui.messageComposer.searchGifs')} aria-label={t('ui.messageComposer.searchGifs')} />
        </div>
        <div class="cats">
          {#each GIF_CATS as cat, i}
            {@const on = !needle && i === gifCat}
            <button type="button" class="cat" class:on onclick={() => (gifs ? pickCategory(i) : ((gifCat = i), (query = '')))} aria-pressed={on}
              >{t(GIF_CAT_KEYS[cat])}</button
            >
          {/each}
        </div>
        <div class="gif-scroll" onscroll={gifScrolled}>
          {#if gifs}
            <!-- TODO(design): the design has no empty, failed or loading state for the GIF search -->
            {#if gifs.notFound}
              <p class="gif-note">{t('ui.messageComposer.gifsNoMatch', { query: gifs.notFound.query })}</p>
              {#if gifs.notFound.terms.length > 0}
                <div class="gif-terms">
                  {#each gifs.notFound.terms as term (term)}
                    <button type="button" class="cat" onclick={() => searchTerm(term)}>{term}</button>
                  {/each}
                </div>
              {/if}
            {/if}
            {#if gifs.items.length > 0}
              <div class="gif-columns">
                {#each gifs.items as gif (gif.key)}
                  <button type="button" class="gif found" style:aspect-ratio={gif.width > 0 && gif.height > 0 ? `${gif.width} / ${gif.height}` : '1'} onclick={() => pickGif(gif)} aria-label={gif.title} title={gif.title}>
                    <img src={gif.src} alt="" loading="lazy" />
                  </button>
                {/each}
              </div>
            {:else if gifs.status !== 'loading' && !gifs.notFound}
              <p class="gif-note">{t(gifs.status === 'failed' ? 'ui.messageComposer.gifsFailed' : 'ui.messageComposer.gifsNone')}</p>
            {/if}
            {#if gifs.status === 'loading'}
              <div class="gif-loading"><Spinner size={20} /></div>
            {:else if gifs.status === 'failed' && gifs.items.length > 0}
              <p class="gif-note">{t('ui.messageComposer.gifsFailed')}</p>
            {/if}
          {:else}
          <div class="gif-columns">
            {#each gifWords as word, i}
              <span
                class="gif"
                style:height={HEIGHTS[i % HEIGHTS.length]}
                style:background={GIF_TONES[(i + gifCat) % GIF_TONES.length]}
                onclick={() => {
                  menu = null;
                  onGif?.(word);
                }}
                role="button"
                tabindex="0"
                aria-label={word}><span class="gif-label">{word}</span></span
              >
            {/each}
          </div>
          {/if}
        </div>
        {#if gifs?.credit}
          <div class="gif-credit"><img src={gifs.credit.src} alt={gifs.credit.alt} /></div>
        {/if}
      {/if}
    </div>
  {/if}

  {#snippet plusTool()}
    <span
      class="tool"
      class:open={plusOn}
      onclick={togglePlus}
      role="button"
      tabindex="0"
      aria-label={t('ui.messageComposer.addToMessage')}
      aria-expanded={plusOn}
      aria-haspopup="menu"
      title={t('ui.messageComposer.addToMessageHint')}><span class="tool-icon plus"></span></span
    >
  {/snippet}
  {#snippet emojiTool()}
    <span
      class="tool"
      class:open={emojiOn && !onEmoji}
      class:active={emojiOn}
      onclick={togglePicker}
      role="button"
      tabindex="0"
      aria-label={t(hostEmojiOn ? 'ui.messageComposer.showKeyboard' : 'ui.messageComposer.emojiAndGifs')}
      aria-expanded={emojiOn}
      aria-haspopup="dialog"
      title={t(hostEmojiOn ? 'ui.messageComposer.showKeyboard' : 'ui.messageComposer.emojiAndGifs')}
      ><span class="tool-icon" style:mask="var(--icon-{hostEmojiOn ? 'keyboard' : 'emoji'}) center/contain no-repeat"></span></span
    >
  {/snippet}

  <div class="bar" class:focused={(focused || !!menu) && !editing} class:recording={voice === 'recording'} class:stacked={stackedNow}>
    <!-- top to bottom: the reply / edit card, what's attached, then the text (the attachment's caption) -->
    {#if context && !voice}
      <div class="context" role="status" aria-label={contextLabel}>
        <span class="context-main" onclick={onJumpContext} role="button" tabindex="0" title={t('ui.messageComposer.showOriginal')}>
          {#if context.thumb}
            <span class="context-thumb" style:background={context.thumb}
              >{#if context.thumbVideo}<span class="context-play" aria-hidden="true"><span class="context-play-icon"></span></span>{/if}</span
            >
          {:else}
            <span class="context-icon" class:editing><span class="context-glyph" style:mask="var(--icon-{editing ? 'edit' : 'reply'}) center/contain no-repeat"></span></span>
          {/if}
          <span class="context-text"
            ><span class="context-label" class:editing>{contextLabel}</span><span class="context-quote">{context.quote}</span></span
          >
        </span>
        <span class="round-close" onclick={onCancelContext} role="button" tabindex="0" aria-label={t(editing ? 'ui.messageComposer.cancelEdit' : 'ui.messageComposer.cancelReply')} data-tip={t(editing ? 'ui.messageComposer.cancelEdit' : 'ui.messageComposer.cancelReply')}
          ><span class="close-icon"></span></span
        >
      </div>
    {/if}
    {#if att?.type === 'media' && mediaLabel}
      <div class="media-header">
        <span class="media-count" aria-live="polite">{mediaLabel}</span>
        {#if onClearMedia}<span class="media-clear" onclick={onClearMedia} role="button" tabindex="0">{t(clearMediaLabel)}</span>{/if}
      </div>
    {/if}
    {#if att?.type === 'media'}
      <div class="tray">
        {#each att.items as item, i}
          <div class="thumb" style:background={item.src && item.kind === 'image' ? `center/cover no-repeat ${cssUrl(item.src)}` : item.bg || 'var(--surface-2)'}>
            {#if item.kind === 'video' && item.src}<video src={item.src} muted playsinline preload="metadata"></video>{/if}
            {#if item.kind === 'video'}<span class="duration"><span class="duration-icon"></span>{item.dur || t('ui.messageComposer.video')}</span>{/if}
            {#if item.credit}<img class="thumb-credit" src={item.credit.src} alt={item.credit.alt} />{/if}
            <span class="thumb-remove" onclick={() => onRemoveMediaItem?.(i)} role="button" tabindex="0" aria-label={t(item.kind === 'video' ? 'ui.messageComposer.removeVideo' : 'ui.messageComposer.removePhoto', { n: i + 1 })} title={t('ui.common.remove')}
              ><span class="thumb-remove-icon"></span></span
            >
          </div>
        {/each}
        {#if onAddMedia && att.items.length < 10}
          <span class="tray-add" onclick={onAddMedia} role="button" tabindex="0" aria-label={t('ui.messageComposer.addMedia')} title={t('ui.messageComposer.addMore')}><span class="tray-add-icon"></span></span>
        {/if}
      </div>
    {/if}
    {#if att && chip}
      <div class="chip">
        {#if att.type === 'file'}
          <span class="file-tile" style:background={att.tint || 'var(--overlay-2)'}><span class="file-icon"></span></span>
        {:else if att.type === 'swap'}
          <div class="pair">
            <TokenAvatar symbol={att.pair[0].symbol} mark={att.pair[0].mark} gradient={att.pair[0].gradient} size={28} />
            <div class="pair-second"><TokenAvatar symbol={att.pair[1].symbol} mark={att.pair[1].mark} gradient={att.pair[1].gradient} size={28} /></div>
          </div>
        {:else if att.type !== 'media'}
          <TokenAvatar symbol={att.token.symbol} mark={att.token.mark} gradient={att.token.gradient} size={28} />
        {/if}
        <span class="chip-label">{chip.label}</span>
        <span class="chip-meta" title={chip.title}>{chip.meta}</span>
        {#if att.type !== 'file'}<span class="chip-edit" onclick={onEditAttachment} role="button" tabindex="0">{t('ui.common.edit')}</span>{/if}
        <span class="round-close" onclick={onRemoveAttachment} role="button" tabindex="0" aria-label={removeLabel} title={removeLabel}><span class="close-icon"></span></span>
      </div>
    {/if}
    {#if !voice}
      {#if (showPlus && plusPlacement === 'start') || (emojiPlacement === 'start' && (!textDisabled || takesGifs))}
        <div class="tools">
          <!-- the + menu only offers attachments a host takes -->
          {#if showPlus && plusPlacement === 'start'}{@render plusTool()}{/if}
          {#if emojiPlacement === 'start' && (!textDisabled || takesGifs)}{@render emojiTool()}{/if}
        </div>
      {/if}
      <div class="input-wrap" {@attach measureLines}>
        {#if editor && !textDisabled}
          {@render editor(editorArgs)}
        {:else}
          <textarea
            bind:this={input}
            rows="1"
            disabled={textDisabled}
            value={draft}
            oninput={(e) => {
              keptEmoticons = moveKept(keptEmoticons, draft, e.currentTarget.value);
              draft = e.currentTarget.value;
              syncCaret();
              grow();
              // any typing ends "straight after" a conversion (it sets its own again as it converts)
              emoticon = undefined;
              emoticonTyped(e);
            }}
            onkeydown={fieldKey}
            onkeyup={syncCaret}
            onclick={syncCaret}
            onfocus={() => {
              focused = true;
              syncCaret();
            }}
            onblur={() => (focused = false)}
            aria-autocomplete={onMentionQuery || onCommandQuery || onEmojiQuery ? 'list' : undefined}
            aria-controls={commandOpen ? commandListId : mentionOpen ? mentionListId : emojiOpen ? emojiListId : undefined}
            aria-activedescendant={commandOpen
              ? `${commandListId}-${activeCommand}`
              : mentionOpen
                ? `${mentionListId}-${activeMention}`
                : emojiOpen
                  ? `${emojiListId}-${activeEmoji}`
                  : undefined}
            placeholder={t(att ? attachedPlaceholder : placeholder)}
            aria-label={t(att ? attachedPlaceholder : placeholder)}
          ></textarea>
        {/if}
      </div>
      <!-- after the text: one with it in a row (display: contents), the toolbar's right end when stacked -->
      <div class="trail">
        {#if emojiPlacement === 'end' && (!textDisabled || takesGifs)}{@render emojiTool()}{/if}
        {#if showPlus && plusPlacement === 'end'}{@render plusTool()}{/if}
        {#if hasContent || editing || !canRecord}
          <span class="action send" onclick={send} role="button" tabindex="0" aria-disabled={editing ? !draft.trim() : !hasContent || sending} aria-label={t(editing ? 'ui.messageComposer.saveEdit' : 'ui.messageComposer.sendMessage')} title={t(editing ? 'ui.messageComposer.saveHint' : 'ui.messageComposer.sendHint')}
            ><span class="send-icon" style:mask="var(--icon-{editing ? 'check' : 'send'}) center/contain no-repeat"></span
            >{#if sendCount > 0 && !editing}<span class="send-count" aria-hidden="true">{sendCount}</span>{/if}</span
          >
        {:else}
          <span class="action mic" onclick={startRecording} role="button" tabindex="0" aria-label={t('ui.messageComposer.recordVoice')} title={t('ui.messageComposer.recordVoice')}><span class="mic-icon"></span></span>
        {/if}
      </div>
    {:else}
      <span class="action delete" onclick={discardVoice} role="button" tabindex="0" aria-disabled={sending} aria-label={t('ui.messageComposer.deleteRecording')} title={t('ui.messageComposer.deleteHint')}><span class="delete-icon"></span></span>
      <div class="voice">
        {#if voice === 'recording'}
          <span class="rec-dot" aria-hidden="true"></span>
        {:else}
          <span class="play" onclick={togglePlay} role="button" tabindex="0" aria-label={t(playing ? 'ui.messageComposer.pause' : 'ui.messageComposer.playRecording')}
            ><span class="play-icon" style:mask="var(--icon-{playing ? 'stop' : 'play'}) center/contain no-repeat"></span></span
          >
        {/if}
        <span class="timer" class:recording={voice === 'recording'} aria-live="off">{voice === 'review' ? `${mmss(secs * Math.min(1, playPos))} / ${mmss(secs)}` : mmss(secs)}</span>
        <div
          class="wave"
          class:seekable={voice === 'review'}
          bind:this={wave}
          role={voice === 'review' ? 'slider' : undefined}
          tabindex={voice === 'review' ? 0 : undefined}
          aria-label={voice === 'review' ? t('ui.messageComposer.seek') : undefined}
          aria-valuemin={voice === 'review' ? 0 : undefined}
          aria-valuemax={voice === 'review' ? secs : undefined}
          aria-valuenow={voice === 'review' ? Math.round(secs * playPos) : undefined}
          aria-valuetext={voice === 'review' ? t('ui.messageComposer.seekValue', { position: mmss(secs * playPos), total: mmss(secs) }) : undefined}
          aria-hidden={voice === 'review' ? undefined : 'true'}
          onpointerdown={seekStart}
          onkeydown={seekKey}
        >
          {#each bars as b}
            <span class="wave-bar" class:played={b.played} class:idle={b.idle} class:review={voice === 'review'} style:height="{b.h}px"></span>
          {/each}
          {#if voice === 'review'}
            <span class="handle" style:left="{Math.min(1, playPos) * 100}%" aria-hidden="true">
              <span class="handle-line"></span>
              <span class="handle-knob" class:seeking></span>
            </span>
          {/if}
        </div>
      </div>
      {#if voice === 'recording'}
        <span class="action stop" onclick={stopRecording} role="button" tabindex="0" aria-label={t('ui.messageComposer.stopRecording')} title={t('ui.messageComposer.stopHint')}><span class="stop-icon"></span></span>
      {/if}
      <span class="action send" onclick={sendVoice} role="button" tabindex="0" aria-disabled={sending} aria-label={t('ui.messageComposer.sendVoice')} title={t('ui.messageComposer.sendVoice')}
        ><span class="send-icon" style:mask="var(--icon-send) center/contain no-repeat"></span></span
      >
    {/if}
  </div>
  {#if failure}
    <span class="rec-hint failure" role="alert"
      >{t(failure === 'send' ? 'ui.messageComposer.sendFailed' : failure === 'voice' ? 'ui.messageComposer.voiceFailed' : 'ui.messageComposer.micUnavailable')}</span
    >
  {:else if voice === 'recording'}
    <span class="rec-hint">{t('ui.messageComposer.recordingHint')}</span>
  {:else if voice === 'review' && capped}
    <span class="rec-hint" role="status">{t('ui.messageComposer.voiceCapped')}</span>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .composer {
    position: relative;
    width: 100%;
  }

  .popup {
    position: absolute;
    left: 0;
    bottom: calc(100% + 8px);
    z-index: 20;
  }

  // the emoji / GIF picker: as wide as the composer allows (about 450px in the web's narrowest window), and no taller
  // than the window leaves above the composer (with the chat's header showing)
  .picker {
    width: min(var(--composer-picker-w), 100%);
    height: min(var(--composer-picker-h), calc(100dvh - 180px));
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--space-10);
    padding: var(--space-10);
    border-radius: var(--radius-lg);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-panel);
  }

  .mentions {
    width: min(320px, 100%);
    max-height: 264px;
    overflow-y: auto;
    box-sizing: border-box;
    padding: var(--space-6);
    border-radius: var(--radius-lg);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-panel);
  }

  .mention {
    display: flex;
    align-items: center;
    gap: var(--space-10);
    height: 40px;
    padding: 0 var(--space-8);
    border-radius: var(--radius-md);
    cursor: pointer;

    &.on {
      background: var(--overlay-1);
    }
  }

  .mention-avatar {
    flex: none;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--overlay-2);
  }

  .mention-icon {
    width: 16px;
    height: 16px;
    background: var(--ink-3);
  }

  .mention-name {
    min-width: 0;
    font: var(--weight-medium) var(--text-sm) / 1.2 var(--font-sans);
    color: var(--ink);
    @include truncate;
  }

  .mention-handle {
    min-width: 0;
    font: var(--weight-regular) var(--text-xs) / 1.2 var(--font-sans);
    color: var(--ink-4);
    @include truncate;
  }

  // emoji suggestions: one row of emoji over the ":" being typed, the highlighted one's name after them
  .emoji-strip {
    display: flex;
    align-items: center;
    gap: var(--space-6);
    max-width: 100%;
    box-sizing: border-box;
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-panel);

    @media (prefers-reduced-motion: no-preference) {
      animation: emoji-strip-in 0.12s ease-out;
    }
  }

  @keyframes emoji-strip-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }

  .suggestions {
    flex: 0 1 auto;
    display: flex;
    gap: var(--space-2);
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .suggestion {
    flex: none;
    @include flex-center;
    width: var(--control-sm);
    height: var(--control-sm);
    border-radius: var(--radius-sm);
    font-size: text-size(20px);
    line-height: 1;
    cursor: pointer;
    user-select: none;

    &.on {
      background: var(--accent-soft);
      box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 50%, transparent);
    }

    // a host's emoji that isn't the user's to use yet, as the picker draws it
    &.locked {
      opacity: 0.5;
    }
  }

  .suggestion-image {
    width: text-size(22px);
    height: text-size(22px);
    object-fit: contain;
    pointer-events: none;
  }

  .suggestion-name {
    flex: 0 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-6);
    padding-inline-end: var(--space-6);
    font: var(--weight-regular) text-size(12px) / 1.2 var(--font-sans);
    color: var(--ink-3);
    white-space: nowrap;
  }

  .suggestion-label {
    min-width: 0;
    max-width: 160px;
    @include truncate;
  }

  .suggestion-lock {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--space-4);
    color: var(--ink-4);
  }

  .lock-icon {
    @include icon(lock, 11px, var(--ink-4), $flex: null);
  }

  // a command's row: its name and parameters over what it does
  .commands {
    width: min(420px, 100%);
  }

  .command {
    height: auto;
    min-height: 40px;
    padding-block: var(--space-6);
  }

  .command-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .command-line {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    min-width: 0;
    overflow: hidden;
  }

  .command-param {
    flex: none;
    padding: 1px var(--space-6);
    border-radius: var(--radius-sm);
    box-shadow: inset 0 0 0 1px var(--line-2);
    font: var(--weight-regular) var(--text-xs) / 1.3 var(--font-sans);
    color: var(--ink-3);

    &.required {
      background: color-mix(in oklch, var(--accent) 18%, transparent);
      box-shadow: none;
      color: var(--accent-bright);
    }
  }

  .command-description {
    font: var(--weight-regular) var(--text-xs) / 1.3 var(--font-sans);
    color: var(--ink-3);
    @include truncate;
  }

  .emoji-area {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    grid-template-columns: minmax(0, 1fr);
    margin: 0 calc(var(--space-10) * -1) calc(var(--space-10) * -1);
  }

  .fill {
    min-height: 0;
    height: 100%;
  }

  .search {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-8);
    height: 38px;
    padding: 0 var(--space-12);
    border-radius: var(--radius-md);
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-1);
  }

  .search-icon {
    @include icon(search, 15px, var(--ink-4));
  }

  .search input {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0;
    border: 0;
    outline: none;
    background: transparent;
    font: var(--weight-regular) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink);
  }

  .cats {
    flex: none;
    display: flex;
    gap: var(--space-6);
    overflow-x: auto;
  }

  .cat {
    flex: none;
    display: flex;
    align-items: center;
    height: 28px;
    padding: 0 var(--space-10);
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--overlay-2);
    font: var(--weight-semibold) var(--text-xs) / 1 var(--font-sans);
    color: var(--ink-2);
    cursor: pointer;
    user-select: none;

    &.on {
      background: var(--ink);
      color: var(--surface-1);
    }
  }

  .gif-scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
  }

  .gif-columns {
    column-count: 2;
    column-gap: var(--space-6);
  }

  .gif {
    position: relative;
    display: block;
    break-inside: avoid;
    margin-bottom: var(--space-6);
    border-radius: var(--radius-md);
    overflow: hidden;
    cursor: pointer;

    &:hover {
      filter: brightness(1.12);
    }
  }

  // a host's GIF: its image fills the tile, shaped as the GIF is
  .gif.found {
    width: 100%;
    padding: 0;
    border: 0;
    background: var(--overlay-2);

    img {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  .gif-note {
    margin: var(--space-12) 0 var(--space-8);
    text-align: center;
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-3);
  }

  .gif-terms {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-6);
    margin-bottom: var(--space-12);
  }

  .gif-loading {
    display: flex;
    justify-content: center;
    padding: var(--space-12) 0;
  }

  // who the GIFs are from: a logo drawn for a light ground, so on white in both themes
  .gif-credit {
    @include logo-plate;
    align-self: center;
  }

  .gif-label {
    position: absolute;
    left: 8px;
    bottom: 7px;
    padding: 3px 6px;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.45);
    font: var(--weight-semibold) text-size(10.5px) / 1 var(--font-sans);
    color: #fff;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-8);
    row-gap: var(--space-6);
    min-height: var(--composer-min-h, 52px);
    box-sizing: border-box;
    padding: var(--composer-pad, var(--space-8));
    border-radius: var(--composer-radius, var(--radius-xl));
    background: var(--field);
    /* the ring is drawn outside, so the reply / edit card and the send button never sit on it */
    box-shadow: 0 0 0 1px var(--line-2);
    transition: box-shadow var(--duration-fast);

    &.recording {
      box-shadow: 0 0 0 1px var(--status-danger-line);
    }

    &.focused {
      box-shadow: 0 0 0 1px var(--line-3);
    }
  }

  // stacked: the full-width rows (reply / edit card, media, chip), then the text, then a toolbar row: + and emoji at
  // its start, mic / Send (and any tools placed after the text) at its end. The same elements as in one row, placed
  // on the grid, so the text box is never remade or moved
  .bar.stacked {
    display: grid;
    grid-template-columns: [lead] auto [fill] minmax(0, 1fr) [trail] auto [end];
    align-items: end;

    > .context,
    > .media-header,
    > .tray,
    > .chip,
    > .input-wrap {
      grid-column: lead / end;
    }

    > .input-wrap {
      padding: 0 var(--space-6);
    }

    // placed after the text (the + and emoji come before it in the markup, and keep that tab order)
    > .tools,
    > .trail {
      order: 1;
    }

    > .tools {
      grid-column: lead;
    }

    > .trail {
      grid-column: trail;
      display: flex;
      gap: var(--space-8);
    }
  }

  // in one row, what's after the text sits in the bar's row as before
  .trail {
    display: contents;
  }

  .tray {
    flex: 1 0 100%;
    min-width: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-8);
    padding: 6px 6px 0;
  }

  // under the reply / edit card the bar's row gap is the space: no inset from the bar's top edge
  .context + .tray {
    padding-top: 0;
  }

  // the media's header (a host's count, and Clear): a 24px row over the thumbnails
  .media-header {
    flex: 1 0 100%;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 24px;
    padding: 4px 0 0 10px;
  }

  .media-count {
    font: var(--weight-medium) text-size(12px) / 1 var(--font-mono);
    color: var(--ink-3);
  }

  // 44px tall to tap, the row staying 24px
  .media-clear {
    display: flex;
    align-items: center;
    height: 44px;
    margin: -10px 0;
    padding: 0 10px;
    font: var(--weight-semibold) text-size(13.5px) / 1 var(--font-sans);
    color: var(--accent-bright);
    cursor: pointer;
  }

  .thumb {
    position: relative;
    flex: none;
    width: 72px;
    height: 72px;
    border-radius: max(8px, calc(var(--composer-radius, var(--radius-xl)) - var(--composer-pad, var(--space-8)) - 10px));
    overflow: hidden;

    video {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
  }

  .thumb-credit {
    position: absolute;
    left: 4px;
    bottom: 4px;
    width: 46px;
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.6));
    pointer-events: none;
  }

  .duration {
    position: absolute;
    left: 5px;
    bottom: 5px;
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 3px 5px;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.55);
    font: 600 text-size(10.5px) / 1 var(--font-mono);
    color: #fff;
  }

  .duration-icon {
    @include icon(play, 8px, #fff, $flex: null);
  }

  .thumb-remove {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 22px;
    height: 22px;
    @include flex-center;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.6);
    cursor: pointer;
  }

  .thumb-remove-icon {
    @include icon(close, 10px, #fff, $flex: null);
  }

  .tray-add {
    flex: none;
    width: 72px;
    height: 72px;
    @include flex-center;
    border-radius: max(8px, calc(var(--composer-radius, var(--radius-xl)) - var(--composer-pad, var(--space-8)) - 10px));
    box-shadow: inset 0 0 0 1.5px var(--line-2);
    cursor: pointer;

    &:hover {
      background: var(--overlay-1);
    }
  }

  .tray-add-icon {
    @include icon(plus, 20px, var(--ink-3), $flex: null);
  }

  .context {
    flex: 1 0 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    box-sizing: border-box;
    padding: 4px 4px 4px 6px;
    /* concentric with the bar */
    border-radius: max(10px, calc(var(--composer-radius, var(--radius-xl)) - var(--composer-pad, var(--space-8))));
    background: var(--surface-2);
  }

  .context-main {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    border-radius: 12px;
  }

  .context-thumb {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 10px;
    @include flex-center;
  }

  // a video's: the play glyph as the media tray's video tiles have it
  .context-play {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.5);
    @include flex-center;
  }

  .context-play-icon {
    @include icon(play, 8px, #fff, $flex: null);
  }

  .context-icon {
    flex: none;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: color-mix(in oklch, var(--accent) 18%, transparent);
    @include flex-center;

    &.editing {
      background: var(--overlay-2);
    }
  }

  .context-glyph {
    width: 15px;
    height: 15px;
    background: var(--accent-bright);

    .editing & {
      background: var(--ink-2);
    }
  }

  .context-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .context-label {
    font: 600 var(--text-md) / 1.1 var(--font-sans);
    color: var(--accent-bright);

    &.editing {
      color: var(--ink-2);
    }

    /* native's edit composer: "Editing" in the accent (Build Brief, late additions) */
    :global([data-platform='native']) &.editing {
      color: var(--accent-bright);
    }
  }

  /* the quoted message wraps up to three lines, then ends in an ellipsis (same as the bubble's reply quote) */
  .context-quote {
    font: 400 text-size(13px) / 1.3 var(--font-sans);
    color: var(--ink-3);
    @include line-clamp(2);
    overflow-wrap: anywhere;
  }

  .round-close {
    width: 32px;
    height: 32px;
    flex: none;
    @include flex-center;
    border-radius: 50%;
    cursor: pointer;

    &:hover {
      background: var(--overlay-2);
    }
  }

  .close-icon {
    @include icon(close, 13px, var(--ink-2), $flex: null);
  }

  .chip {
    flex: 1 0 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 44px;
    box-sizing: border-box;
    padding: 0 6px;
    border-radius: 999px;
    background: color-mix(in oklch, var(--accent) 14%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--accent) 32%, transparent);
  }

  .file-tile {
    width: 32px;
    height: 32px;
    flex: none;
    @include flex-center;
    border-radius: 50%;
  }

  .file-icon {
    @include icon(file, 15px, #fff, $flex: null);
  }

  .pair {
    flex: none;
    display: flex;
  }

  .pair-second {
    margin-left: -8px;
    border-radius: 50%;
    box-shadow: 0 0 0 2px var(--field);
  }

  /* shrinks only once the meta has gone: a long amount mustn't push Edit and the close off the chip */
  .chip-label {
    flex: 0 1 auto;
    min-width: 0;
    font: var(--weight-bold) text-size(14px) / 1 var(--font-sans);
    color: var(--ink);
    @include truncate;
    @include glyph-room;
  }

  /* fee stays inside the chip so the composer keeps its height */
  .chip-meta {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) text-size(13px) / 1 var(--font-sans);
    color: var(--ink-3);
    @include truncate;
    @include glyph-room;
  }

  .chip-edit {
    flex: none;
    padding: 6px 8px;
    border-radius: var(--radius-sm);
    font: var(--weight-semibold) text-size(13px) / 1 var(--font-sans);
    color: var(--accent-bright);
    cursor: pointer;

    &:hover {
      background: var(--overlay-1);
    }
  }

  .tools {
    flex: none;
    display: flex;
    gap: var(--space-2);
  }

  .tool {
    @include flex-center;
    width: var(--composer-btn, 36px);
    height: var(--composer-btn, 36px);
    border-radius: var(--composer-btn-radius, var(--radius-md));
    background: transparent;
    cursor: pointer;

    &:hover,
    &.open {
      background: var(--overlay-2);
    }
  }

  .tool-icon {
    width: 18px;
    height: 18px;
    background: var(--ink-3);

    .open &,
    .active & {
      background: var(--ink);
    }

    &.plus {
      mask: var(--icon-plus) center/contain no-repeat;
      transition: transform var(--duration-base);

      .open & {
        transform: rotate(45deg);
      }
    }
  }

  .input-wrap {
    // the text box's least and greatest height, the textarea's and the host's editor's: one line, and 160px of text.
    // Larger text gets a taller box, but no more than 30% of the screen where that's over 160px
    --composer-text-min-h: #{text-size(22px)};
    --composer-text-max-h: clamp(160px, #{text-size(160px)}, 30dvh);
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    min-height: var(--composer-btn, 36px);
    padding: 0 var(--space-4);
  }

  textarea {
    flex: 1;
    min-width: 0;
    height: var(--composer-text-min-h);
    max-height: var(--composer-text-max-h);
    padding: 7px 0;
    box-sizing: content-box;
    border: 0;
    outline: none;
    resize: none;
    overflow-y: hidden;
    background: transparent;
    font: var(--weight-regular) var(--text-base) / text-size(22px) var(--font-sans);
    color: var(--ink);

    // a chat that takes no text (textDisabled): the placeholder says so
    &:disabled {
      cursor: default;
    }
  }

  .action {
    flex: none;
    @include flex-center;
    width: var(--composer-btn, 36px);
    height: var(--composer-btn, 36px);
    border-radius: var(--composer-btn-radius, var(--radius-md));
    cursor: pointer;

    &.send {
      position: relative;
      background: var(--accent);

      &:hover {
        filter: brightness(1.08);
      }
    }

    &.mic,
    &.stop {
      background: var(--overlay-1);

      &:hover {
        background: var(--btn-hover);
      }
    }

    &.delete:hover {
      background: var(--status-danger-soft);
    }
  }

  .send-icon {
    width: 17px;
    height: 17px;
    background: var(--on-accent);
  }

  .mic-icon {
    @include icon(mic, 18px, var(--ink-2), $flex: null);
  }

  .delete-icon {
    @include icon(trash, 18px, var(--status-danger), $flex: null);
  }

  .stop-icon {
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: var(--ink-2);
  }

  .tool:focus-visible,
  .action:focus-visible,
  .play:focus-visible,
  .round-close:focus-visible,
  .chip-edit:focus-visible,
  .context-main:focus-visible,
  .thumb-remove:focus-visible,
  .tray-add:focus-visible,
  .gif:focus-visible,
  .cat:focus-visible {
    @include focus-ring;
  }

  .voice {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--space-10);
    height: 36px;
    padding: 0 var(--space-4);
  }

  .rec-dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--status-danger);
    animation: ocRecPulse 1.2s ease-in-out infinite;
  }

  .play {
    flex: none;
    @include flex-center;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    background: var(--overlay-2);
    cursor: pointer;

    &:hover {
      background: var(--btn-hover);
    }
  }

  .play-icon {
    width: 12px;
    height: 12px;
    background: var(--ink);
  }

  .timer {
    flex: none;
    min-width: 36px;
    font: var(--weight-medium) var(--text-sm) / 1 var(--font-mono);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    color: var(--ink-2);

    &.recording {
      color: var(--status-danger);
    }
  }

  .wave {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 32px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0;
    overflow: hidden;
    border-radius: 6px;
    outline: none;
    cursor: default;
    touch-action: none;

    &.seekable {
      cursor: pointer;
    }

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }
  }

  .wave-bar {
    flex: none;
    width: 3px;
    border-radius: 2px;
    background: var(--ink-2);
    transition: height 0.12s;
    pointer-events: none;

    &.idle {
      background: var(--overlay-3);
    }

    &.review {
      background: var(--ink-4);

      &.played {
        background: var(--accent-bright);
      }
    }
  }

  .handle {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    pointer-events: none;
  }

  .handle-line {
    position: absolute;
    top: 2px;
    bottom: 2px;
    left: -1px;
    width: 2px;
    border-radius: 1px;
    background: var(--ink);
  }

  .handle-knob {
    position: absolute;
    top: 50%;
    left: -6px;
    width: 12px;
    height: 12px;
    margin-top: -6px;
    border-radius: 50%;
    background: var(--ink);
    box-shadow:
      0 0 0 2px var(--field),
      0 1px 4px rgba(0, 0, 0, 0.4);
    transition: transform var(--duration-fast);

    &.seeking {
      transform: scale(1.25);
    }
  }

  .rec-hint {
    position: absolute;
    left: 0;
    right: 0;
    top: calc(100% + 6px);
    text-align: center;
    font: var(--weight-regular) var(--text-xs) / 1 var(--font-sans);
    color: var(--ink-4);

    &.failure {
      color: var(--status-danger);
    }
  }

  .action.delete[aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }

  // how many photos and videos go (sendCount), on the button's corner
  .send-count {
    position: absolute;
    top: -4px;
    right: -4px;
    box-sizing: border-box;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    @include flex-center;
    border-radius: var(--radius-pill);
    background: var(--ink);
    box-shadow: 0 0 0 2px var(--surface-0);
    font: var(--weight-bold) var(--text-2xs) / 1 var(--font-sans);
    color: var(--surface-0);
  }

  .action.send[aria-disabled='true'] {
    opacity: 0.4;
    cursor: default;
  }
</style>
