import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { OPEN_FOCUS_MS, openFocus } from './openFocus';

describe("a dialog's first field", () => {
  const byId = (id: string) => document.getElementById(id)!;

  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<input id="behind" /><div id="dialog" role="dialog" tabindex="-1"><input id="first" /><input id="second" /></div>';
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  // the dialog itself takes the focus as it opens, and the field behind it may still have it
  test.each(['behind', 'dialog'])('takes the focus from %s once the dialog has opened', (id) => {
    byId(id).focus();
    openFocus(() => byId('first'));
    vi.advanceTimersByTime(OPEN_FOCUS_MS);
    expect(document.activeElement?.id).toBe('first');
  });

  // #11084 invariant 1
  test("never takes the focus from a field of the dialog that's being filled in", () => {
    openFocus(() => byId('first'));
    byId('second').focus();
    vi.advanceTimersByTime(OPEN_FOCUS_MS);
    expect(document.activeElement?.id).toBe('second');
  });
});
