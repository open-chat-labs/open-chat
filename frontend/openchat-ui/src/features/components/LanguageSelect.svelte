<!-- A community's language, as CreateGroupDialog and GroupSettingsDialog ask for it: a field showing the language
     picked (its flag and name) that opens a searchable list below it, scrolled into view. A click outside or Esc closes
     the list (the Esc is handled here, so an enclosing dialog stays open). Codes are what reach the host. -->
<script lang="ts">
  import { onMount } from 'svelte';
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
  }

  let { value, languages: languagesProp, label = 'ui.createGroupDialog.language', hint = 'ui.createGroupDialog.languageHint', onChange }: Props = $props();
  const t = useT();

  // without the host's list, the library's; codes are what reach the host
  const languageList = $derived<{ code: string; label: string; flag?: string }[]>(languagesProp?.length ? languagesProp : LANGUAGES);
  const flagOf = (l: { code: string; flag?: string }) => l.flag ?? languageFlag(l.code);
  const picked = $derived(languageList.find((l) => l.code === value));
  const pickedLabel = $derived(picked?.label ?? value);
  const pickedFlag = $derived(picked ? flagOf(picked) : languageFlag(value));
  let open = $state(false);
  let query = $state('');
  let dropdown = $state<HTMLDivElement>();
  const shown = $derived(languageList.filter((l) => !query.trim() || l.label.toLowerCase().includes(query.trim().toLowerCase())));

  // the list opens below the field: scrolled into view when the field sits low in a scrolling form
  $effect(() => {
    dropdown?.scrollIntoView({ block: 'nearest' });
  });

  onMount(() => {
    // before a dialog's own Esc (use:modal, DialogShell listen on window), which then leaves it alone
    const key = (e: KeyboardEvent) => {
      if (!open || e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      open = false;
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
</script>

<div class="field-block">
  <span class="field-label">{t(label)}</span>
  <div
    class="input-box"
    class:open
    onclick={() => {
      open = !open;
      query = '';
    }}
    role="button"
    tabindex="0"
  >
    <span class="flag" aria-hidden="true">{pickedFlag}</span>
    <span class="value">{pickedLabel}</span>
    <span class="chevron" class:open></span>
  </div>
  <span class="hint">{t(hint)}</span>
  {#if open}
    <div class="catcher" onclick={() => (open = false)} role="presentation"></div>
    <div class="dropdown" bind:this={dropdown}>
      <div class="cell"><Field placeholder={t('ui.createGroupDialog.searchLanguages')} value={query} onInput={(e) => (query = e.currentTarget.value)} onClear={() => (query = '')} showShortcut={false} /></div>
      <div class="dropdown-list">
        {#each shown as l (l.code)}
          <div
            class="option"
            class:selected={l.code === value}
            onclick={() => {
              onChange(l.code);
              open = false;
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
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
    min-width: 0;
  }

  .field-label {
    font: var(--weight-semibold) var(--text-sm) / 1 var(--font-sans);
    color: var(--ink-2);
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
    z-index: 19;
  }

  .dropdown {
    position: absolute;
    inset-inline: 0;
    top: 84px;
    z-index: 20;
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
