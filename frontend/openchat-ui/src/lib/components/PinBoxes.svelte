<!-- A masked PIN as a row of boxes (WalletSend's PIN step): one real input, invisible over the boxes, so typing, paste
     and one-time-code autofill all go through it and a click anywhere on them focuses it. Anything but digits is
     dropped (pinBoxes.ts); each box shows a dot once its digit is in, and the next one is ringed in the accent while
     the field has focus. `error` rings them all in the danger colour. -->
<script lang="ts">
  import { useT } from '../i18n';
  import { PIN_LENGTH, typedPin } from '../pinBoxes';

  interface Props {
    /** The digits so far. */
    value: string;
    /** How many digits. */
    length?: number;
    /** The PIN was refused (a wrong PIN): the boxes turn the danger colour. */
    error?: boolean;
    /** Resource key (or literal text): the field's accessible name. */
    label: string;
    /** The digits as typed, pasted or autofilled: digits only, at most `length`. */
    onInput: (pin: string) => void;
    /** All `length` digits are in. */
    onComplete?: (pin: string) => void;
  }

  let { value, length = PIN_LENGTH, error = false, label, onInput, onComplete }: Props = $props();
  const t = useT();

  let input: HTMLInputElement;
  const filled = $derived(typedPin(value, length).digits.length);

  /** Moves the focus to the field. */
  export function focus() {
    input?.focus();
  }

  function typed(e: Event & { currentTarget: HTMLInputElement }) {
    const pin = typedPin(e.currentTarget.value, length);
    if (e.currentTarget.value !== pin.digits) e.currentTarget.value = pin.digits;
    onInput(pin.digits);
    if (pin.complete) onComplete?.(pin.digits);
  }
</script>

<label class="pin-boxes" class:error>
  <input
    class="pin-input"
    bind:this={input}
    {value}
    oninput={typed}
    type="password"
    inputmode="numeric"
    autocomplete="one-time-code"
    maxlength={length}
    aria-label={t(label)}
    aria-invalid={error || undefined}
  />
  {#each Array.from({ length }, (_, i) => i) as i (i)}<span class="pin-box" class:current={i === filled} aria-hidden="true"><span class="pin-dot" class:filled={i < filled}></span></span>{/each}
</label>

<style lang="scss">
  @use '../styles/mixins' as *;

  .pin-boxes {
    position: relative;
    display: flex;
    gap: var(--space-10);
    cursor: text;
  }

  /* the real input covers the boxes, invisible, so a tap anywhere on them focuses it. 16px, or iOS zooms in on focus */
  .pin-input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    opacity: 0;
    border: 0;
    padding: 0;
    font-size: 16px;
    caret-color: transparent;
  }

  .pin-box {
    width: 44px;
    height: 52px;
    border-radius: var(--radius-md);
    background: var(--overlay-1);
    box-shadow: inset 0 0 0 1px var(--btn-hover);
    @include flex-center;
  }

  .pin-box.current {
    box-shadow: inset 0 0 0 1px var(--accent);
  }

  .pin-boxes:focus-within .pin-box.current {
    box-shadow:
      inset 0 0 0 1px var(--accent),
      0 0 0 3px color-mix(in srgb, var(--accent) 25%, transparent);
  }

  .error .pin-box {
    box-shadow: inset 0 0 0 1px var(--status-danger);
  }

  .pin-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: transparent;
  }

  .pin-dot.filled {
    background: var(--ink);
  }
</style>
