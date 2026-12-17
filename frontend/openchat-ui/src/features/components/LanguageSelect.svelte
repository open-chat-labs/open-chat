<!-- A community's language, as CreateGroupDialog and GroupSettingsDialog ask for it: a field showing the language
     picked (its flag and name) that opens a searchable list over the content, below the field or above it when there's
     no room (it never scrolls the form). A click outside, Esc, a scroll or a resize closes the list (the Esc is handled
     here, so an enclosing dialog stays open). Codes are what reach the host. With `trigger`, the host's own element (a
     settings row) opens the list as a menu in place of the field. -->
<script lang="ts">
  import { onMount, untrack, type Snippet } from 'svelte';
  import Field from '../../lib/components/Field.svelte';
  import { useT } from '../../lib/i18n';
  import { LANGUAGES, languageFlag } from '../../lib/languages';

  interface Props {
    /** The code picked. */
    value: string;
    /** The languages offered; each shows a flag (its own, else its code's). Without them, the library's list. */
    languages?: { code: string; label: string; flag?: string }[];
    /** Resource key (or literal text). */
    label?: string;
    /** Resource key (or literal text): under the field. */
    hint?: string;
    onChange: (code: string) => void;
    /** In place of the field (its label, box and hint): what opens the list, such as a settings row, given the language
     * picked and whether the list is open. The list is then a menu, at most MENU_WIDTH wide, lined up with its end. */
    trigger?: Snippet<[{ flag: string; label: string; open: boolean }]>;
  }

  let { value, languages: languagesProp, label = 'ui.createGroupDialog.language', hint = 'ui.createGroupDialog.languageHint', onChange, trigger }: Props = $props();
  const t = useT();

  // without the host's list, the library's; codes are what reach the host
  const languageList = $derived<{ code: string; label: string; flag?: string }[]>(languagesProp?.length ? languagesProp : LANGUAGES);
  const flagOf = (l: { code: string; flag?: string }) => l.flag ?? languageFlag(l.code);
  const picked = $derived(languageList.find((l) => l.code === value));
  const pickedLabel = $derived(picked?.label ?? value);
  const pickedFlag = $derived(picked ? flagOf(picked) : languageFlag(value));
  let open = $state(false);
  let query = $state('');
  let box = $state<HTMLDivElement>();
  let dropdown = $state<HTMLDivElement>();
  // where the list sits (a fixed box), shown once placed
  let place = $state({ top: 0, left: 0, width: 0, placed: false });
  const shown = $derived(languageList.filter((l) => !query.trim() || l.label.toLowerCase().includes(query.trim().toLowerCase())));

  const MARGIN = 12;
  const GAP = 6;
  const MENU_WIDTH = 280;

  // as wide as the field; a menu (from a trigger) no wider than MENU_WIDTH
  const listWidth = (a: DOMRect) => (trigger ? Math.min(MENU_WIDTH, a.width) : a.width);

  function toggle() {
    open = !open;
    query = '';
    place = { top: 0, left: 0, width: box ? listWidth(box.getBoundingClientRect()) : 0, placed: false };
  }

  // closed; focus that was in the list (gone with it) goes back to the field, so a keyboard user keeps their place
  function close() {
    const hadFocus = !!dropdown && dropdown.contains(document.activeElement);
    open = false;
    if (hadFocus) box?.focus({ preventScroll: true });
  }

  // below the field, or above it when it doesn't fit below and does above. Measured against where it actually sits:
  // a fixed box inside a transformed ancestor is offset by it (as ContextMenu does)
  function position() {
    if (!box || !dropdown) return;
    const a = box.getBoundingClientRect();
    const r = dropdown.getBoundingClientRect();
    const offX = r.left - place.left, offY = r.top - place.top;
    let y = a.bottom + GAP;
    if (y + r.height > window.innerHeight - MARGIN && a.top - GAP - r.height >= MARGIN) y = a.top - GAP - r.height;
    const width = listWidth(a);
    // a menu lines up with the trigger's end (its right, or its left right-to-left)
    const x = trigger && getComputedStyle(box).direction !== 'rtl' ? a.right - width : a.left;
    place = { top: y - offY, left: x - offX, width, placed: true };
  }

  // placed when it opens, and again as its height changes (a search narrowing the list)
  $effect(() => {
    const el = dropdown;
    if (!el) return;
    const ro = new ResizeObserver(() => untrack(position));
    ro.observe(el);
    return () => ro.disconnect();
  });

  onMount(() => {
    // before a dialog's own Esc (use:modal, DialogShell listen on window), which then leaves it alone
    const key = (e: KeyboardEvent) => {
      if (!open || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    // the field moved from under it: closed, as a menu is
    const gone = (e: Event) => {
      if (open && !(e.target instanceof Node && dropdown?.contains(e.target))) open = false;
    };
    document.addEventListener('keydown', key);
    document.addEventListener('scroll', gone, true);
    window.addEventListener('resize', gone);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('scroll', gone, true);
      window.removeEventListener('resize', gone);
    };
  });
</script>

<div class="field-block">
  {#if trigger}
    <div class="trigger" bind:this={box} onclick={toggle} role="button" tabindex="0" aria-haspopup="listbox" aria-expanded={open}>
      {@render trigger({ flag: pickedFlag, label: pickedLabel, open })}
    </div>
  {:else}
    <span class="field-label">{t(label)}</span>
    <div class="input-box" class:open bind:this={box} onclick={toggle} role="button" tabindex="0" aria-haspopup="listbox" aria-expanded={open}>
      <span class="flag" aria-hidden="true">{pickedFlag}</span>
      <span class="value">{pickedLabel}</span>
      <span class="chevron" class:open></span>
    </div>
    <span class="hint">{t(hint)}</span>
  {/if}
  {#if open}
    <div class="catcher" onclick={close} role="presentation"></div>
    <div
      class="dropdown"
      bind:this={dropdown}
      style:top="{place.top}px"
      style:left="{place.left}px"
      style:width="{place.width}px"
      style:visibility={place.placed ? 'visible' : 'hidden'}
    >
      <div class="cell"><Field placeholder={t('ui.createGroupDialog.searchLanguages')} value={query} onInput={(e) => (query = e.currentTarget.value)} onClear={() => (query = '')} showShortcut={false} /></div>
      <div class="dropdown-list" role="listbox" aria-label={t(label)}>
        {#each shown as l (l.code)}
          <div
            class="option"
            class:selected={l.code === value}
            onclick={() => {
              onChange(l.code);
              close();
            }}
            tabindex="0"
            role="option"
            aria-selected={l.code === value}
          >
            <span class="option-flag" aria-hidden="true">{flagOf(l)}</span>
            <span class="option-label">{l.label}</span>
            <span class="option-check"></span>
          </div>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style lang="scss">
  .field-block {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    min-width: 0;
  }

  .field-label {
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-2);
  }

  .trigger {
    min-width: 0;
    cursor: pointer;
    user-select: none;
  }

  .input-box {
    display: flex;
    align-items: center;
    gap: var(--space-12);
    min-width: 0;
    padding: 0 var(--space-16);
    height: 52px;
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--field);
    box-shadow: inset 0 0 0 1px var(--line-2);
    cursor: pointer;
    user-select: none;

    &.open {
      box-shadow: inset 0 0 0 1px var(--accent);
    }
  }

  .flag {
    flex: none;
    font: 400 19px/1 var(--font-sans);
  }

  .value {
    flex: 1;
    min-width: 0;
    font: var(--weight-semibold) var(--text-base) / 1.3 var(--font-sans);
    color: var(--ink);
  }

  .chevron {
    flex: none;
    width: 16px;
    height: 16px;
    background: var(--ink-3);
    mask: var(--icon-chevron-down) center/contain no-repeat;

    &.open {
      transform: rotate(180deg);
    }
  }

  .hint {
    font: var(--weight-regular) var(--text-sm) / 1.4 var(--font-sans);
    color: var(--ink-4);
    text-wrap: pretty;
  }

  .catcher {
    position: fixed;
    inset: 0;
    z-index: 89;
  }

  .dropdown {
    position: fixed;
    z-index: 90;
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    max-height: 300px;
    padding: var(--space-8);
    box-sizing: border-box;
    border-radius: var(--radius-lg);
    background: var(--surface-2);
    box-shadow:
      inset 0 0 0 1px var(--line-2),
      var(--shadow-panel);
  }

  .cell {
    flex: none;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }

  .dropdown-list {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .option {
    display: flex;
    align-items: center;
    gap: var(--space-10);
    min-height: 40px;
    padding: 0 var(--space-12);
    border-radius: var(--radius-sm);
    background: transparent;
    cursor: pointer;
    user-select: none;

    &.selected {
      background: color-mix(in srgb, var(--accent) 10%, transparent);
    }

    &:hover {
      background: var(--overlay-1);
    }
  }

  .option-flag {
    flex: none;
    width: 22px;
    text-align: center;
    font: 400 17px/1 var(--font-sans);
  }

  .option-label {
    flex: 1;
    min-width: 0;
    font: var(--weight-medium) var(--text-md) / 1 var(--font-sans);
    color: var(--ink);
  }

  .selected .option-label {
    color: var(--accent-bright);
  }

  .option-check {
    flex: none;
    width: 15px;
    height: 15px;
    background: var(--accent);
    mask: var(--icon-check) center/contain no-repeat;
    opacity: 0;
  }

  .selected .option-check {
    opacity: 1;
  }
</style>
