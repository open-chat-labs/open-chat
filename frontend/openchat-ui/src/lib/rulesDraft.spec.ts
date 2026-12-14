import { describe, expect, test } from 'vitest';
import { followRules, rulesEdited } from './rulesDraft';

const on = (rulesText: string) => ({ rulesOn: true, rulesText });
const off = (rulesText: string) => ({ rulesOn: false, rulesText });

describe('newer rules while they can be edited', () => {
  // #11100 invariant 1: rules that arrive and haven't been edited are the ones shown, and don't count as an edit
  test('rules the user has not edited become the newer ones', () => {
    const draft = followRules(on('Be kind.'), on('Be kind.'), off('Be brief.'));
    expect(draft).toEqual(off('Be brief.'));
    expect(rulesEdited(draft, off('Be brief.'))).toBe(false);
  });

  test('what the user typed stays, and stays switched on', () => {
    expect(followRules(on('Be kind!'), on('Be kind.'), off('Be brief.'))).toEqual(on('Be kind!'));
  });

  // or switching them back on later would bring back the older text
  test('rules the user only switched off take the newer text', () => {
    expect(followRules(off('Be kind.'), on('Be kind.'), on('Be brief.'))).toEqual(off('Be brief.'));
  });
});
