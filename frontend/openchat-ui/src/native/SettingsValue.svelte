<!-- Settings row for a value picked from a few (native design notes §1 Structure 4: the anchored menu): the label,
     the current value and a chevron down; a tap opens an AnchoredMenu of the options from the row, the current one
     ticked. The menu is the row's own: a host that closes what's open itself (Android's back) gets its close through
     `onMenuChange`. -->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import AnchoredMenu from './AnchoredMenu.svelte';
  import SettingsLink from './SettingsLink.svelte';
  import type { NativeMenuItem } from './types';

  interface Props {
    /** Resource key (or literal text). */
    label: string;
    /** Resource key (or literal text). */
    help?: string;
    /** The options: ids and labels (resource keys or literal text). */
    options: { id: string; label: string }[];
    /** The current option's id. */
    value: string;
    /** The value in the accent: a setting changed from its default. */
    accent?: boolean;
    /** An icons.js name, before the label. */
    icon?: string;
    /** Dimmed and not pressable: the setting doesn't apply yet. */
    disabled?: boolean;
    /** Shown, not changeable: the same row with no chevron and no menu (SettingsLink's `readOnly`). */
    readOnly?: boolean;
    onChange: (id: string) => void;
    /** The menu opened, with how to close it, or closed (undefined). */
    onMenuChange?: (close: (() => void) | undefined) => void;
  }

  let {
    label,
    help = '',
    options,
    value,
    accent = false,
    icon,
    disabled = false,
    readOnly = false,
    onChange,
    onMenuChange,
  }: Props = $props();

  let anchor = $state<HTMLElement | null>(null);
  const current = $derived(options.find((o) => o.id === value)?.label ?? '');
  const items = $derived<NativeMenuItem[]>(options.map((o) => ({ id: o.id, label: o.label, selected: o.id === value })));

  function setAnchor(row: HTMLElement | null) {
    anchor = row;
    onMenuChange?.(row === null ? undefined : () => setAnchor(null));
  }

  // a row that goes with its menu open: the host's close goes with it
  onDestroy(() => {
    if (anchor !== null) onMenuChange?.(undefined);
  });
</script>

<SettingsLink
  {label}
  {help}
  value={current}
  {accent}
  {icon}
  {disabled}
  {readOnly}
  chevron="down"
  onClick={setAnchor} />
{#if !readOnly}
  <AnchoredMenu {anchor} {items} {label} onSelect={onChange} onClose={() => setAnchor(null)} />
{/if}
