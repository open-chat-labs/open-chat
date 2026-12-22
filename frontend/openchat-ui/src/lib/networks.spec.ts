import { describe, expect, test } from 'vitest';
import { addressProblem, detectNetwork } from './networks';

// #11237 invariant 8: an address is only called another network's when it is
test("an address the host refuses on the token's own network isn't called the wrong network's", () => {
  expect(addressProblem('btc', ['icp'], false)).toBe('wrong_network');
  expect(addressProblem('icp', ['icp'], false)).toBe('refused');
  expect(addressProblem('icp', ['icp'], true)).toBeUndefined();
});

describe('detectNetwork', () => {
  test.each([
    ['bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', 'BTC'],
    ['1BvBMSEYstWetqTFn5Au4m4GFg7xJaNVN2', 'BTC'],
    ['0x4E2a9F07c1B3dD58e7A9b2c06F1d3E8a5C7b9D21', 'ETH'],
    ['rPEPPER7kfTD9w2To4CQk6UCfuHM9c6GDY', 'XRP'],
    ['5sj6i-pqaaa-aaaaf-a3cmq-cai', 'ICP'],
    ['6fe2b-qpkus-3dzpo-iuc7d-nwyfk-7tqaf-2lhi4-cpm5c-ys7gz-wbf3a-dae', 'ICP'],
    ['a'.repeat(64), 'ICP'],
    ['So11111111111111111111111111111111111111112', 'SOL'],
    // an ICRC-1 account with a subaccount
    ['k2t6j-2nvnp-4zjm3-25dtz-6xhaa-c7boj-5gayf-oj3xs-i43lp-teztq-6ae-dfxgiyy.102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f20', 'ICP'],
  ])('%s is %s', (address, network) => expect(detectNetwork(address)).toBe(network));

  test('trims whitespace', () => expect(detectNetwork('  5sj6i-pqaaa-aaaaf-a3cmq-cai \n')).toBe('ICP'));
  test('empty is null', () => expect(detectNetwork('   ')).toBeNull());
  test.each(['hello', '0x123', 'bc1short', '5sj6i', '5sj6i-pqaaa-aaaaf-a3cmq-cai.0102'])('%s is unknown', (address) => expect(detectNetwork(address)).toBe('unknown'));
});
