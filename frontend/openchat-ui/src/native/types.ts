// Types the native shell kit's components take (exported from src/native/index.ts).

/** A tab of the native tab bar. */
export type NativeTab = {
  id: string;
  /** Resource key (or literal text): the tab's accessible name (the bar shows icons only). */
  label: string;
  /** An icons.js name. */
  icon: string;
  /** Unread count, shown as a pill (Chats). 0 or none hides it. */
  count?: number;
  /** An accent dot (Activity). */
  dot?: boolean;
  /** The user's photo, in place of the icon (You), when they have one. */
  avatarUrl?: string;
};

/** A trailing icon button of a native page header. */
export type NativeHeaderAction = {
  /** An icons.js name. */
  icon: string;
  /** Resource key (or literal text): the button's accessible name. */
  label: string;
  /** Gets the button, to anchor a menu to. */
  onClick: (anchor: HTMLElement) => void;
  /** A call going on that this button joins: green, pulsing three times (native plan 09). */
  live?: boolean;
};

/** A row of the native menus (AnchoredMenu, LongPressMenu). */
export type NativeMenuItem = {
  id: string;
  /** Resource key (or literal text). */
  label: string;
  /** An icons.js name. */
  icon?: string;
  /** Destructive (Leave, Delete …): in the danger colour. */
  danger?: boolean;
  /** A divider above it (the notes: only above the destructive ones). */
  separator?: boolean;
  /** The current value, ticked (a value menu, a mute duration). */
  selected?: boolean;
  /** Picking it replaces the menu's rows with these, under a back row titled `title`. */
  submenu?: { title: string; items: NativeMenuItem[] };
};

/** A step of the Getting started card. */
export type GettingStartedCardStep = {
  id: string;
  /** An icons.js name, shown while the step is to do (a done one shows a tick). */
  icon: string;
  /** Resource key (or literal text). */
  label: string;
  /** Resource key (or literal text): the line under the label. */
  sub: string;
  done: boolean;
};

/** An over-the-air update, as the row above the tab bar shows it (UpdateRow). */
export type UpdateRowState =
  /** On its way: how much of it is here, 0 to 100, whole. */
  | { kind: 'downloading'; percent: number }
  /** All here: it runs once the app reloads. */
  | { kind: 'ready' };
