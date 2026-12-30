// Shared prop types. The export referenced these by name without defining them;
// each shape mirrors what the matching .logic.js file produces or reads.
import type { Component } from 'svelte';
import type { BadgeData } from './userBadges';
import type { AVATAR_GRADIENTS } from './avatarGradients';
import type ChatBubble from './components/ChatBubble.svelte';
import type DailyResultMessage from './components/DailyResultMessage.svelte';
import type FileMessage from './components/FileMessage.svelte';
import type LinkPreview from './components/LinkPreview.svelte';
import type { Reaction, Tip } from './components/ReactionChips.svelte';
import type MediaMessage from './components/MediaMessage.svelte';
import type PollMessage from './components/PollMessage.svelte';
import type PrizeMessage from './components/PrizeMessage.svelte';
import type ProposalMessage from './components/ProposalMessage.svelte';
import type SwapOfferMessage from './components/SwapOffer.svelte';
import type TransferMessage from './components/TransferMessage.svelte';
import type VoiceMessage from './components/VoiceMessage.svelte';

/** How long a mute lasts: GroupPanel's, DmPanel's and UserDialog's mute menus. */
export type MuteKey = '8h' | '1w' | 'always';

/** One entry of Menu `items` (and DmPanel `menuItems`), rendered as a MenuItem. */
export interface MenuItem {
  /** Stable action id; menus report and match it instead of the (translated) label. */
  id?: string;
  label: string;
  variant?: 'regular' | 'danger' | 'separator';
  icon?: string;
  mask?: string;
  checkMask?: string;
  shortcut?: string;
  minVw?: number;
  maxVw?: number;
  onSelect?: () => void;
}

/** Fields every message in a MessageGroup can carry, whatever its kind. */
interface GroupMessageBase {
  /** The message's id: keeps its row when messages are added before it, and is written to the row's data-msg. */
  id?: string;
  time: string;
  /** Deleted messages render as a tombstone and get no menu (unless `menu`). */
  deleted?: boolean;
  /** A line over the message, resource key or literal text: a bot's reply's "@alice used /poll" (by hand, 2026-12-03). */
  byline?: string;
  /** A deleted message revealed: its content shows (a bin in its ticks' place, for the kinds that draw one), and its
   *  hover bar sits beside it, as a deleted one's does (by hand, 2026-11-20). */
  revealed?: boolean;
  /** A short note in the hover bar before its ⋯, plain text (a revealed message's "Deleted"); resource key or literal
   *  text (by hand, 2026-11-20). */
  barNote?: string;
  /** Whether it has a menu and hover bar (with the group's onMessageMenu); by default all but a deleted message. */
  menu?: boolean;
  /** What a left swipe does, as the host decides it: it calls onSwipeLeft, and a right swipe replies. Unset, the
   *  group decides (own text: right edits, left replies; else right replies, left forwards). */
  swipeLeft?: 'edit' | 'reply' | 'forward';
  reactions?: Reaction[];
  /** The tips it got, a chip per token before its reactions (by hand, web 5a). */
  tips?: Tip[];
  /** Replies in the message's thread: "N replies" under it (when the last came, `threadLastAt`), opening it (`onOpenThread`). */
  threadCount?: number;
  threadLastAt?: string;
  /** Up to three of those in the thread, as CSS backgrounds or image URLs: overlapping faces in the thread link. */
  threadFaces?: string[];
  /** Unread replies: "· N new" in the thread link. */
  threadNew?: number;
  /** Its thread is the one open: the thread link on the accent. */
  threadActive?: boolean;
  onOpenThread?: () => void;
}

/** Props a message kind takes from MessageGroup itself rather than from the message. */
type GroupOwned = 'side' | 'lastInGroup' | 'onToggleReaction';

type KindProps<C> = C extends Component<infer P> ? Omit<P, GroupOwned | 'time'> : never;

/** One message inside a MessageGroup; `kind` picks the component that renders it (text when absent). */
export type GroupMessage = GroupMessageBase &
  (
    | ({ kind?: 'text' } & KindProps<typeof ChatBubble>)
    | ({ kind: 'voice' } & KindProps<typeof VoiceMessage>)
    | ({ kind: 'image' | 'album' | 'video' | 'gif' } & Omit<KindProps<typeof MediaMessage>, 'kind'>)
    | ({ kind: 'file' } & KindProps<typeof FileMessage>)
    | ({ kind: 'link' } & KindProps<typeof LinkPreview>)
    | ({ kind: 'transfer' } & KindProps<typeof TransferMessage>)
    | ({ kind: 'swap' } & KindProps<typeof SwapOfferMessage>)
    | ({ kind: 'poll' } & KindProps<typeof PollMessage>)
    | ({ kind: 'prize' } & KindProps<typeof PrizeMessage>)
    | ({ kind: 'proposal' } & KindProps<typeof ProposalMessage>)
    | ({ kind: 'daily_result' } & KindProps<typeof DailyResultMessage>)
    | CustomGroupMessage
  );

/**
 * A message of a kind the library doesn't draw: the host draws it, with MessageGroup's `customContent` snippet for its
 * `customKind` (by hand, 2026-11-25). Reactions, tips, its thread link, the hover bar and menu are the group's, as for
 * any other kind. With no snippet for its kind it shows `fallback` (plain text) in a text bubble.
 */
export interface CustomGroupMessage {
  kind: 'custom';
  /** Which of the host's snippets draws it (MessageGroup `customContent`). */
  customKind: string;
  /** Resource key (or literal text) shown in a text bubble where the host has no snippet for `customKind`. */
  fallback?: string;
  /** Reply quote, as the other kinds': it shows above the host's content. */
  quoteName?: string;
  quoteText?: string;
  onQuote?: () => void;
}

/** One sender's run of messages, as rendered by MessageGroup (ThreadPanel `replies`). */
export interface MessageGroupItem {
  side?: 'received' | 'sent';
  name?: string;
  color?: 'violet' | 'blue' | 'teal' | 'amber' | 'plum';
  /** The sender's badges after their name (MessageGroup's senderBadges). */
  badges?: BadgeData | null;
  messages: GroupMessage[];
}

/** One row offered by TokenPicker. */
export interface TokenOption {
  /** Reported by onSelect when several options share a symbol (e.g. a ledger); defaults to the symbol. */
  id?: string;
  symbol: string;
  name?: string;
  /** Shown instead of name, e.g. why the token is unavailable. */
  note?: string;
  mark?: string;
  gradient?: string;
  /** Formatted balance; a non-empty value also counts the token as owned. */
  held?: string;
  owned?: boolean;
  disabled?: boolean;
  current?: boolean;
  title?: string;
}

export interface TokenRef {
  symbol: string;
  mark: string;
  gradient: string;
}

/** PrizeBuilderDialog form state, carried in `Prize.draft` so `initial` can reopen it. */
export interface PrizeDraft {
  /** The token's id (`PrizeToken.id`, else its symbol). */
  tok: string;
  amt: string;
  win: string;
  /** Index into the dialog's duration list (1h … 90d). */
  dur: number;
  even: boolean;
  /** Enabled gates by key (auth, diamond, lifetime, chit, streak). */
  gates: Record<string, boolean | number>;
  streak: number;
  chit: number;
  /** Minimum account age in days, for the `age` gate. */
  age?: number;
  /** Users who can't claim it (user ids). */
  excluded?: string[];
}

/** PrizeBuilderDialog `onAttach` value; pass it back as `initial` to edit. */
export type PrizeGateKind = 'auth' | 'diamond' | 'lifetime' | 'chit' | 'streak' | 'age';

export interface Prize {
  token: TokenRef;
  /** In the token's smallest unit. */
  amount: bigint;
  amountText: string;
  winners: number;
  even: boolean;
  endsIn: string;
  endsInLabel: string;
  /** Provisional end (attach time + durationMs); set the real end from durationMs when the prize is posted. */
  endsAt: number;
  durationMs: number;
  /** Display labels for the entry rules. */
  gates: { label: string; met: boolean }[];
  /** Machine-readable entry rules (min: CHIT amount or streak days). */
  rules: { kind: PrizeGateKind; min?: number }[];
  /** In the token's smallest unit. */
  fee: bigint;
  feeText: string;
  totalText: string;
  summary: string;
  draft: PrizeDraft;
}

/** SendCryptoDialog form state, carried in `Transfer.draft`. `to` is the recipient's user id. */
export interface TransferDraft {
  /** The token's id (`CryptoToken.id`, else its symbol). */
  tok: string;
  amt: string;
  to: string | null;
}

/** SendCryptoDialog `onAttach` value; pass it back as `initial` to edit. */
export interface Transfer {
  type: 'transfer';
  token: TokenRef;
  /** In the token's smallest unit. */
  amount: bigint;
  amountText: string;
  usd: number;
  usdText: string;
  /** `id` is the user id (principal) the funds go to. */
  recipient: { id: string; name: string; handle: string };
  /** In the token's smallest unit. */
  fee: bigint;
  feeText: string;
  totalText: string;
  title: string;
  summary: string;
  draft: TransferDraft;
}

/** One side of a swap offer, amounts already formatted. */
export interface SwapSide extends TokenRef {
  amount: string;
  usd: string;
}

/** SwapOfferDialog form state, carried in `SwapOffer.draft`. */
export interface SwapOfferDraft {
  /** The tokens' ids (`CryptoToken.id`, else their symbols). */
  give: string;
  get: string;
  amt: string;
  want: string;
  dur: number;
  /** Chosen price premium over market, or null once the ask is typed by hand. */
  prem: number | null;
}

/** SwapOfferDialog `onAttach` value; pass it back as `initial` to edit. */
export interface SwapOffer {
  type: 'swap';
  give: SwapSide;
  get: SwapSide;
  pair: [TokenRef, TokenRef];
  /** Exact amounts for the escrow, in each token's smallest unit (give/get carry the formatted text). */
  giveAmount: bigint;
  getAmount: bigint;
  /** Short display label, e.g. "1d". */
  expiresIn: string;
  expiresInMs: number;
  title: string;
  summary: string;
  hint: string;
  draft: SwapOfferDraft;
}

export type GroupRole = 'member' | 'moderator' | 'admin' | 'owner' | 'nobody';

/** AccessGates `onChange` value, stored as GroupSettings `gates`. */
export interface AccessGatesState {
  count: number;
  joiner: string;
  rules: AccessGateRule[];
  /** false while a rule is missing its token or a required amount: don't save the gates then (the dialogs block it). */
  complete: boolean;
  intervalOn: boolean;
  /** Re-check interval as shown ('1 month'); everyDays is the same in days. */
  every: string;
  everyDays?: number;
}

/** GroupSettingsDialog `onSave` value; also accepted (partially) as `value`. */
export interface GroupSettings {
  info: {
    name: string;
    about: string;
    color: string;
    coverKey: string;
    /** The existing cover image URL; null when there's none, when removed or when a new coverFile replaces it. */
    coverUrl: string | null;
    /** The existing photo URL; '' when removed or when a new avatarFile replaces it. */
    avatar: string;
    /** A newly picked photo, for the host to upload (onSave only). */
    avatarFile?: File | null;
    /** A newly picked cover image (onSave only). */
    coverFile?: File | null;
    /** An embedded channel's page, shown in place of its messages; absent for anything else. */
    url?: string;
    /** A community's primary language (its code), picked from the dialog's `languages`; absent for anything else. */
    language?: string;
  };
  /** `after` is the duration label ("12 hours"); `afterMs` the same in milliseconds (onSave only). */
  settings: { isPublic: boolean; history: boolean; disappearOn: boolean; after: string; afterMs?: number | null };
  gates: AccessGatesState | null;
  /** newVersion: the text changed and members must accept the rules again (onSave only). null: not loaded yet, or
   *  (onSave) not edited, so a save must leave them as they are. */
  rules: { enabled: boolean; text: string; newVersion?: boolean } | null;
  permissions: {
    /** Lowest role allowed per action (roles, edit, invite, …). */
    general: Record<string, GroupRole>;
    /** `default` role plus per content type a role or 'inherit'. */
    messages: Record<string, GroupRole | 'inherit'>;
    /** Same shape as messages; null when threads follow the message rules. */
    threads: Record<string, GroupRole | 'inherit'> | null;
  };
}

/** A file staged in MessageComposer, shown as a chip. */
export interface FileAttachment {
  type: 'file';
  title: string;
  summary: string;
  /** Tile colour behind the file icon. */
  tint?: string;
}

/** Photos / videos staged in MessageComposer, shown as a thumbnail tray (up to 10). */
export interface MediaAttachment {
  type: 'media';
  /** `credit`: who a GIF is from, over its thumbnail (by hand, #11211). */
  items: { kind: 'image' | 'video'; src?: string; bg?: string; dur?: string; credit?: MediaCredit }[];
}

/** Whose content a GIF is, as the provider's logo (by hand, #11211). */
export interface MediaCredit {
  /** The logo, an image URL. */
  src: string;
  /** What the logo says ("Powered by …"). */
  alt: string;
}

/** One photo, video or GIF in MediaViewer. `src` is an image URL (a video's poster), `bg` a CSS background in its
 *  place (placeholders). By hand (#10804): `video` a video's or GIF's playable file, `fallback` an image shown where
 *  `src` fails to load, and the message's own `sender`, `senderColor`, `senderAvatar`, `when`, `caption` and `selected`
 *  (the reader's reactions), over the viewer's, for a gallery of several messages. */
export interface MediaViewerItem {
  src?: string;
  bg?: string;
  w?: number;
  h?: number;
  kind?: 'image' | 'video' | 'gif';
  duration?: string;
  /** Resource key (or literal text); default "Image 2 of 5". */
  alt?: string;
  video?: string;
  fallback?: string;
  sender?: string;
  senderColor?: keyof typeof AVATAR_GRADIENTS;
  senderAvatar?: string;
  when?: string;
  caption?: string;
  selected?: string[];
}

/** Someone (a user, a group, everyone) MessageComposer offers to mention for the "@word" being typed. */
export interface ComposerMention {
  /** The same while it's the same user or group. */
  key: string;
  /** What's put in after the "@": a username, a group's name. */
  handle: string;
  /** The name shown, with "@handle" beside it. */
  name: string;
  /** Avatar image URL (a user's); without one, a user or group icon. */
  avatar?: string;
  /** A group (or everyone): the group icon. */
  group?: boolean;
}

/**
 * A host's own editor in MessageComposer's text box (its `editor` snippet, e.g. a rich-text editor), as the composer
 * drives it. The draft stays the composer's, as the text the editor gives (`onText`): what's sent, saved and checked
 * for being empty.
 */
export interface ComposerEditor {
  /** Takes the focus, synchronously (a phone raises its keyboard only for a focus inside the tap). */
  focus(): void;
  /** Replaces the text (a draft, an edit's text, emptied after a send), the caret at its end, without focusing. */
  setText(text: string): void;
  /** Puts text in at the caret (an emoji); `focus` takes the focus too (without, no keyboard opens). */
  insertText(text: string, focus: boolean): void;
  /** As Backspace, without focusing: the selection, or the character before the caret. */
  deleteBackward(): void;
  /** Puts the one picked from the composer's mention list in place of the "@word" at the caret. */
  insertMention(mention: ComposerMention): void;
  /** Puts in an image emoji picked (a custom emoji, by its code) at the caret as one; `focus` takes the focus too
   *  (without, no keyboard opens). Without it, its text. */
  insertEmoji?(code: string, focus: boolean): void;
  /** Puts the emoji picked from the composer's emoji suggestions (a character, or an image emoji by its code) in place
   *  of the ":name" (or ":name:") at the caret, focused. Without it, the editor gets no suggestions. */
  pickEmoji?(emoji: { kind: 'char'; char: string } | { kind: 'image'; code: string }): void;
  /** With `ComposerEditorArgs.emoticons`: the emoticon ending at the caret (emoticons' rules) turned into its emoji, as
   *  Enter sends. The editor turns the ones typed itself (finished with a space or ". , ! ?"; Backspace or undo straight
   *  after takes one back). */
  convertEmoticon?(): void;
}

/** The "@word" being typed in a host's editor: where its "@" is (the editor's position) and what's typed after it. */
export interface ComposerEditorMention {
  start: number;
  query: string;
}

/** The ":name" being typed in a host's editor (emojiQuery's rules): where its ":" is (the editor's position), what's
 *  typed after it, whether a second ":" closed it, and where that ":" is drawn (the viewport's px), for the strip. */
export interface ComposerEditorEmojiQuery {
  start: number;
  query: string;
  closed: boolean;
  anchor: { left: number; top: number };
}

/** What MessageComposer hands its `editor` snippet. The text box's least and greatest height (it grows with its text,
 *  then scrolls) are CSS, as they follow the text size: `--composer-text-min-h` and `--composer-text-max-h`. */
export interface ComposerEditorArgs {
  /** Translated: the placeholder, which is also the text box's label. */
  placeholder: string;
  /** The aria the composer's lists need on the text box (`aria-autocomplete`, `aria-controls`, `aria-activedescendant`). */
  aria: Record<string, string>;
  /** The text as the user changes it (typed, pasted, a mention or emoji put in). */
  onText: (text: string) => void;
  /** Every key first: the composer's lists, Enter to send. A key it handles is `defaultPrevented`. */
  onKeydown: (e: KeyboardEvent) => void;
  onFocus: () => void;
  onBlur: () => void;
  /** The "@word" at the caret as it changes; undefined once there's none. */
  onMention: (mention: ComposerEditorMention | undefined) => void;
  /** The ":name" at the caret as it changes (emojiQuery's `emojiQueryAt`, none in code); undefined once there's none.
   *  Only for an editor that can `pickEmoji`. */
  onEmojiQuery: (query: ComposerEditorEmojiQuery | undefined) => void;
  /** Text emoticons typed ("<3", ":)") turn into emoji as they're finished (emoticons.ts: the table and the rules; never
   *  pasted text), and Backspace or undo straight after takes one back. */
  emoticons: boolean;
  /** The editor is made: the composer drives it through `editor` until the returned function is called. */
  register: (editor: ComposerEditor) => () => void;
}

/** A GIF the composer's GIF tab shows (the host's search results). */
export interface ComposerGif {
  /** The same while it's the same GIF. */
  key: string;
  /** The image the tile shows (a small animated GIF). */
  src: string;
  /** Its size, for the tile's shape. */
  width: number;
  height: number;
  /** What it shows, for its accessible name. */
  title: string;
}

/** The GIF tab's results, as the host has them for the search the composer last asked for. */
export interface ComposerGifs {
  /** The GIFs found so far, in order (more are added as the grid is scrolled). */
  items: ComposerGif[];
  /** `loading`: a page is on its way (the first, or more); `failed`: the last page couldn't be loaded. */
  status: 'idle' | 'loading' | 'failed';
  /** The search found none: "No GIFs for …", with related terms to search for; with no terms, `items` are the
   *  trending GIFs shown under it. */
  notFound?: { query: string; terms: string[] };
  /** Who the GIFs are from (by hand, #11211): the provider's logo under them, and the search field's placeholder. */
  credit?: MediaCredit & { searchPlaceholder: string };
}

/** An emoji a host offers in EmojiPicker (its `source`): a character, or an image of the host's own (a custom emoji). */
export type PickerEmojiItem =
  | {
      kind: 'char';
      char: string;
      /** Literal text: its name, for its accessible name. */
      name: string;
      /** The host's: the emoji without its skin tone, where `char` has one (what the host counts its use by). */
      base?: string;
    }
  | {
      kind: 'image';
      /** The host's code for it: what its editor puts in (ComposerEditor's `insertEmoji`). */
      code: string;
      url: string;
      /** Literal text: its name, for its accessible name. */
      name: string;
      /** What a plain text box gets for it (the composer's textarea, without the host's editor). */
      text: string;
      /** Not the user's to use yet: drawn dimmed, and picking it is the host's (MessageComposer's `onLockedEmoji`). */
      locked: boolean;
      /** Literal text: with `locked`, what unlocking it costs (its pack's price), where it's shown on its own (the
       *  composer's emoji suggestions). */
      lockedNote?: string;
    };

/** A section of a host's emoji in EmojiPicker: a heading over its emoji, and a button on the category bar. */
export interface PickerEmojiSection {
  /** The same while it's the same section. */
  id: string;
  /** Literal text: the heading, and its category button's label. */
  label: string;
  /** What its category button shows. */
  icon: PickerEmojiItem;
  /** An icon key (`--icon-<key>`) its category button shows in place of `icon`, as a line icon. */
  glyph?: string;
  /** Literal text after the heading, with a lock (a locked pack's price); none for a section that's the user's. */
  lockedNote?: string;
  /** Its emoji, in order (none yet while the source is loading). */
  items: PickerEmojiItem[];
}

/**
 * The emoji a host gives EmojiPicker in place of its own small set: by section, with a category bar to go to one, and
 * what the host's search found for what's typed.
 */
export interface EmojiPickerSource {
  sections: PickerEmojiSection[];
  /** Sections the host is still getting show a spinner; `failed`'s text (translated) shows if they couldn't be had. */
  status: { kind: 'loading' } | { kind: 'ready' } | { kind: 'failed'; text: string };
  /** What the search found for the query last given to `onQuery`; undefined while there's none, or it's on its way. */
  matches: PickerEmojiItem[] | undefined;
  /** The search field's text as it changes ("" once it's cleared). */
  onQuery: (query: string) => void;
  /** The picker opened, its search empty: the host gets its emoji now if it hasn't yet. */
  onOpen: () => void;
  /** Translated: the category bar's accessible name. */
  categoriesLabel: string;
}

/** The emoji the composer suggests for the ":name" being typed (MessageComposer's `onEmojiQuery`), as the host found
 *  them. */
export interface ComposerEmojiSuggestions {
  /** The name they're for (without the ":"). */
  query: string;
  /** Best first; the strip shows them all (8 or so). */
  items: PickerEmojiItem[];
  /** The one named exactly that, if there's one: typing ":name:" puts it in (unless it's locked). */
  exact?: PickerEmojiItem;
}

/** A bot command the composer offers for the "/" typed at the start of the draft. */
export interface ComposerCommand {
  /** The same while it's the same command. */
  key: string;
  /** Its name, without the "/". */
  name: string;
  /** What it does (literal text). */
  description?: string;
  /** The bot it belongs to (literal text). */
  botName: string;
  /** The bot's avatar URL; without one, the bot icon. */
  avatar?: string;
  /** Its parameters, in order (literal text), the required ones marked. */
  params: { name: string; required: boolean }[];
}

/** What MessageComposer's + menu offers to attach. */
export type ComposerAttachKind = 'media' | 'file' | 'poll' | 'prize' | 'crypto' | 'swap' | 'memeFighter';

/** What MessageComposer can stage above the text: a prize, transfer or swap offer chip, a file chip or a media tray. */
export type ComposerAttachment = (Prize & { type?: 'prize' }) | Transfer | SwapOffer | FileAttachment | MediaAttachment;

/** Reply / edit strip above MessageComposer's input; a new `key` re-focuses the input (edit also pre-fills `text`). */
export interface ComposerContext {
  key: string;
  mode: 'reply' | 'edit';
  /** Who is being replied to. */
  name?: string;
  quote: string;
  /** CSS background for a media thumbnail. */
  thumb?: string;
  /** The thumbnail is a video's first frame: a play glyph over it. */
  thumbVideo?: boolean;
  /** Edit mode: the original text. */
  text?: string;
}

/** The parts of the wallet settings WalletPanel (and the native wallet, `walletHoldings`) reads. */
export interface WalletPanelSettings {
  currency?: string;
  /** false = only `tokens` are listed; otherwise holdings worth at least `minBalance` USD, the rest folded into
   *  "small balances" (the minimum never hides a supported token). */
  autoConfig?: boolean;
  minBalance?: string;
  /** The manual list: token ids (`id`, else the symbol). */
  tokens?: string[];
}

/** One transaction in the wallet's activity (rows are sorted by timestamp, newest first). */
export interface WalletActivity {
  id: string;
  symbol: string;
  /** The token's id (WalletToken `id`) when tokens share a symbol; defaults to the symbol. */
  token?: string;
  /** `own`: between two of your own wallets, neither in nor out (listed under All only, unsigned). */
  kind: 'send' | 'receive' | 'swap' | 'own';
  /** "Received from Lucy Linden", "Swapped to USDT" …; without it, worded from `kind` and `party`. */
  title?: string;
  /** The other side ("@lucy", a saved name, an account), for the worded title. */
  party?: string;
  /** ms epoch */
  timestamp: number;
  /** Shown after the time: "direct chat", "in The Awesome Group" … */
  context?: string;
  /** Whole tokens, unsigned. */
  amount: number;
  /** USD value. */
  fiat: number;
  status?: 'pending' | 'sent' | 'failed';
}

/** Something a wallet token's menu or page offers. */
export type WalletTokenAction = 'send' | 'receive' | 'swap' | 'refresh' | 'hide';

/** One token in the user's wallet, as the wallet screens (WalletMain, WalletPanel, WalletSend …) take it. */
export interface WalletToken {
  /** Identifies the token in callbacks, requests and activity when several share a symbol (e.g. its ledger);
   *  defaults to the symbol. */
  id?: string;
  symbol: string;
  name: string;
  mark: string;
  /** Brand gradient (CSS background); also its colour in the allocation and share bars. */
  grad: string;
  /** Logo image URL, shown in place of the mark. */
  logo?: string;
  /** Balance, in whole tokens. */
  held: number;
  /** The balance as plain digits, to the ledger's last decimal ("1.999999999999999999"), when `held`, a float, can't
   *  hold it exactly: Swap's quick picks are taken from it. */
  heldText?: string;
  /** USD per token. */
  price: number;
  /** Decimal places shown for amounts. */
  dp: number;
  /** Decimal places Send counts in and accepts, and Swap checks its amount in, when more than are shown; defaults to dp. */
  decimals?: number;
  /** Decimal places the amount input accepts, when fewer than dp (e.g. 8 for an 18-decimal token); defaults to dp. */
  inputDp?: number;
  /** Ledger transfer fee, in whole tokens. */
  fee?: number;
  /** The fee for a send to an OpenChat user, when it differs from `fee` (e.g. the approval it needs). */
  userFee?: number;
  /** Accepted for payments (e.g. Diamond membership). */
  payable?: boolean;
  /** Networks it can be sent on: icp, btc, eth … */
  nets?: string[];
  /** Price change over the last 24h, in percent (token page pill; hidden without it). */
  change24h?: number;
  /** Ledger canister id (token page; hidden without it). */
  ledger?: string;
  /** Token standard, e.g. "ICRC-1" (token page; hidden without it). */
  standard?: string;
  /** What its menu and page offer; all of them without it (Hide in a manual wallet only). */
  actions?: WalletTokenAction[];
}

/** One configured access gate (AccessGates rules, AccessGatesCards gates). `a` / `b` are the type's numeric fields as decimal strings with a "." mark ("1.5", also when typed "1,5"). */
export interface AccessGateRule {
  id: string;
  /** Gate type key: lifetime, diamond, neuron, payment, balance, credential, unique, locked, chit … */
  type: string;
  /** Canister id of the token ledger / SNS governance, for gate types that need one. */
  asset: string;
  a: string;
  b: string;
}

/** AccessGatesCards `onChange` value. */
export interface AccessGatesCardsState {
  count: number;
  /** How gates combine. */
  mode: 'All' | 'Any';
  gates: AccessGateRule[];
  /** false while a gate is missing its token or a required amount: don't save the gates then. */
  complete: boolean;
  /** Periodic re-check of the gates. */
  intervalOn: boolean;
  everyDays: number;
}

/** CreateGroupDialog `onCreate` value. */
export interface CreateGroupResult {
  name: string;
  about: string;
  /** Avatar gradient key when there is no photo. */
  color: string;
  coverKey: string;
  /** The picked photo file (upload it yourself; the dialog's preview URL is revoked when it closes). */
  avatarFile: File | null;
  kind: 'group' | 'community' | 'channel' | 'embedded';
  embedded: boolean;
  /** Communities only. */
  /** Communities only: a language code such as 'en' or 'fr'. */
  language: string | null;
  /** The picked cover image file, or null for a swatch (coverKey). */
  coverFile: File | null;
  /** Communities: the public channels to create. */
  channels: string[];
  /** Embedded channels: the page shown. */
  url: string;
  previewForNonMembers: boolean;
  isPublic: boolean;
  visibleHistory: boolean;
  /** e.g. "12 hours", or null when messages are kept. */
  disappearAfter: string | null;
  /** The same duration in milliseconds, or null when messages are kept. */
  disappearAfterMs: number | null;
  /** User ids added (channels) or invited (groups, communities). */
  members: string[];
  /** Channels: user ids invited from outside the community. */
  invites: string[];
  /** `{ count: 0 }` when no gate was touched. */
  gates: AccessGatesState | { count: 0 };
  rules: { enabled: boolean; text: string };
  permissions: GroupSettings['permissions'];
}

