import { describe, expect, test } from 'vitest';
import { embedUrlOk } from './embedUrl';

describe('embedUrlOk', () => {
  // Invariant: an embedded channel's URL that isn't https is never saved (it's never framed)
  test('accepts a full https URL', () => {
    expect(embedUrlOk('https://dapp.example.com/app?x=1')).toBe(true);
    expect(embedUrlOk('  https://dapp.example.com ')).toBe(true);
  });

  test.each(['http://dapp.example.com', 'https://', 'https://localhost', 'dapp.example.com', ''])('refuses %s', (url) => {
    expect(embedUrlOk(url)).toBe(false);
  });
});
