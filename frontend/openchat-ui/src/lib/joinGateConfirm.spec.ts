import { describe, expect, test } from 'vitest';
import { toggleConfirmed } from './joinGateConfirm';

describe('confirming a neuron requirement (#11348)', () => {
  test('invariant 1: in an "any" gate the one confirmed last is the only one', () => {
    expect(toggleConfirmed(['a'], 'b', true)).toEqual(['b']);
  });

  test('invariant 2: in an "all" gate each is confirmed, and taken back, by itself', () => {
    expect(toggleConfirmed([], 'a', false)).toEqual(['a']);
    expect(toggleConfirmed(['a'], 'b', false)).toEqual(['a', 'b']);
    expect(toggleConfirmed(['a', 'b'], 'a', false)).toEqual(['b']);
  });
});
