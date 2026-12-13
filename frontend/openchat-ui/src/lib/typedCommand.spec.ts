import { describe, expect, test } from 'vitest';
import { typedCommand } from './typedCommand';
import type { ComposerCommand } from './types';

const command = (key: string, name: string): ComposerCommand => ({ key, name, botName: key, params: [] });
const offered = [command('a/send_tokens', 'send_tokens'), command('a/echo', 'echo'), command('b/echo', 'echo')];

describe('the command Send runs', () => {
  // Invariant: a command typed by its name is run, never posted as a message
  test('is the one named, the highlighted one of two with its name', () => {
    expect(typedCommand('/echo hello', offered, 0)?.key).toBe('a/echo');
    expect(typedCommand('/Echo', offered, 2)?.key).toBe('b/echo');
  });

  test('is none for text that only matches part of one', () => {
    expect(typedCommand('/send', offered, 0)).toBeUndefined();
    expect(typedCommand('/', offered, 0)).toBeUndefined();
    expect(typedCommand(undefined, offered, 0)).toBeUndefined();
  });
});
