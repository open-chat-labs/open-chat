// Which network an address belongs to, read off its own shape. Shared by Send and saved recipients so an address
// saved as valid is judged the same way when sending.
export type AddressNetwork = 'BTC' | 'ETH' | 'XRP' | 'ICP' | 'SOL';

const TESTS: [AddressNetwork, RegExp][] = [
  ['BTC', /^(bc1[a-z0-9]{20,}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/],
  ['ETH', /^0x[0-9a-fA-F]{40}$/],
  ['XRP', /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/],
  // textual principal (groups of 5, shorter last group), optionally an ICRC-1 account's checksum and subaccount, or a
  // 64-hex account identifier
  ['ICP', /^([a-z0-9]{5}-){2,10}[a-z0-9]{1,5}(-[a-z2-7]{7}\.[0-9a-f]{1,64})?$|^[0-9a-f]{64}$/],
  // a 32-byte key in base58; last, as a short one can look like a Bitcoin or XRP address
  ['SOL', /^[1-9A-HJ-NP-Za-km-z]{32,44}$/],
];

/** Why an address can't be sent to: the token isn't on its network, or the host refuses it for a reason of its own (the
 *  user's own wallet, say). Undefined when it can be. */
export function addressProblem(network: string, tokenNets: string[], accepted: boolean): 'wrong_network' | 'refused' | undefined {
  if (!tokenNets.includes(network)) return 'wrong_network';
  return accepted ? undefined : 'refused';
}

/** null for an empty address, 'unknown' when no network matches. */
export function detectNetwork(address: string): AddressNetwork | 'unknown' | null {
  const v = (address || '').trim();
  if (!v) return null;
  return TESTS.find(([, re]) => re.test(v))?.[0] ?? 'unknown';
}
