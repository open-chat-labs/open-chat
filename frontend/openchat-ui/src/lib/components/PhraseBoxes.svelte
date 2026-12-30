<!-- A recovery phrase's 12 words, each in a numbered box: to type or paste them into, or `readonly`, to show a new one.
     A whole phrase pasted into any box fills them all; a space or Enter moves on to the next, and Backspace in an empty
     one goes back (phraseBoxes.ts). size: md (13px, a desktop dialog) | lg (16px, the number over the word: a phone, where
     anything smaller makes iOS zoom in on focus). -->
<script lang="ts">
  import { useT } from '../i18n';
  import { boxWords, placeWords, type PlacedWords } from '../phraseBoxes';

  interface Props {
    /** The words, a space between boxes. */
    value: string;
    /** Resource key (or literal text): what the words are, for a screen reader. Each box's name is this and its number. */
    label: string;
    readonly?: boolean;
    size?: 'md' | 'lg';
    /** Boxes in a row. */
    columns?: number;
    disabled?: boolean;
    /** The words were changed by the user. */
    onEdit?: () => void;
    /** Enter, with every box filled. */
    onSubmit?: () => void;
  }

  let { value = $bindable(), label, readonly = false, size = 'md', columns = 3, disabled = false, onEdit, onSubmit }: Props = $props();
  const t = useT();

  const words = $derived(boxWords(value));
  const inputs: HTMLInputElement[] = $state([]);

  /** Moves the focus to the first empty box. */
  export function focus() {
    inputs[Math.max(words.indexOf(''), 0)]?.focus();
  }

  function place(at: number, { words: placed, focus: next }: PlacedWords) {
    value = placed.join(' ');
    // what isn't part of a word is dropped, which `value` alone wouldn't show if it left the word as it was
    if (inputs[at].value !== placed[at]) inputs[at].value = placed[at];
    onEdit?.();
    if (next !== at) inputs[next].focus();
  }

  // from the clipboard, as a field of one line would run words on separate lines together
  function pasted(e: ClipboardEvent, at: number) {
    const text = e.clipboardData?.getData('text') ?? '';
    if (!/\p{L}[^\p{L}]+\p{L}/u.test(text)) return;
    e.preventDefault();
    place(at, placeWords(words, at, text));
  }

  function key(e: KeyboardEvent, at: number) {
    if (e.isComposing) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (e.key === 'Enter' && !words.includes('')) onSubmit?.();
      else if (words[at] !== '') inputs[at + 1]?.focus();
    } else if (e.key === 'Backspace' && words[at] === '' && at > 0) {
      e.preventDefault();
      inputs[at - 1].focus();
    }
  }
</script>

<div class="phrase-boxes {size}" class:readonly style:--columns={columns} role="group" aria-label={t(label)}>
  {#each words as word, i (i)}
    {#if readonly}
      <span class="phrase-word"><span class="n">{i + 1}</span><span class="word">{word}</span></span>
    {:else}
      <label class="phrase-word">
        <span class="n" aria-hidden="true">{i + 1}</span>
        <input
          class="word"
          bind:this={inputs[i]}
          value={word}
          oninput={(e) => place(i, placeWords(words, i, e.currentTarget.value))}
          onpaste={(e) => pasted(e, i)}
          onkeydown={(e) => key(e, i)}
          aria-label="{t(label)} {i + 1}"
          type="text"
          autocomplete="off"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint={i === words.length - 1 ? 'go' : 'next'}
          {disabled}
        />
      </label>
    {/if}
  {/each}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .phrase-boxes {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    gap: var(--space-8);
  }

  .phrase-word {
    display: flex;
    align-items: center;
    gap: var(--space-8);
    min-width: 0;
    height: 38px;
    padding: 0 12px;
    box-sizing: border-box;
    border-radius: var(--radius-sm);
    background: var(--overlay-1);
    font: var(--weight-semibold) text-size(13px) / 1.2 var(--font-sans);
    color: var(--ink);
  }

  label.phrase-word {
    box-shadow: inset 0 0 0 1px var(--line-2);
    cursor: text;
    transition: box-shadow 120ms;

    &:focus-within {
      box-shadow:
        inset 0 0 0 1px var(--accent),
        0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
    }
  }

  .n {
    flex: none;
    color: var(--ink-4);
    font-variant-numeric: tabular-nums;
  }

  /* every word starts at the same place, under a one-digit number or a two-digit one */
  .md .n {
    min-width: 2ch;
  }

  .word {
    flex: 1;
    min-width: 0;
  }

  input {
    width: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    font: inherit;
    color: inherit;
    text-transform: lowercase;
  }

  .lg .phrase-word {
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 3px;
    height: 58px;
    padding: 0 var(--space-10);
    border-radius: var(--radius-lg);
    font-size: max(16px, text-size(16px));
  }

  .lg .n {
    font-size: text-size(11px);
    line-height: 1;
  }

  .lg .word {
    flex: none;
  }
</style>
