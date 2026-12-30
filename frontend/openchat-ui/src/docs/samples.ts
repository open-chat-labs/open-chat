import { createRawSnippet } from 'svelte';
// Demo-only data for the docs page (components carry no sample data of their own).
import type { GroupMessage, MenuItem, MessageGroupItem, TokenOption } from '../lib/types';
import type { NativeTab } from '../native/types';
import type { LearnDoc } from '../pages/learnContent';

const icon = (n: string) => `var(--icon-${n}) center/contain no-repeat`;

const chats = [
  { id: 'chat-0', name: 'Lucy Linden', kind: 'Direct chat', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
  { id: 'chat-1', name: 'Design Guild', kind: 'Group · 112 members', grad: 'linear-gradient(140deg,#b06bff,#5b2a86)', radius: '11px' },
  { id: 'chat-2', name: 'Matt Rivers', kind: 'Direct chat', grad: 'linear-gradient(140deg,#ffb03d,#ff4d4d)' },
  { id: 'chat-3', name: '#general', kind: 'OpenChat community', grad: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', radius: '11px' },
];

// InviteDialog: everyone you can invite (frequent ones listed before you search) and invites not yet accepted
const invitePeople = [
  { id: 'u-emma_kovacs', name: 'Emma Kovacs', handle: '@emma_kovacs', color: 'plum' },
  { id: 'u-sam_okafor', name: 'Sam Okafor', handle: '@sam_okafor', color: 'blue' },
  { id: 'u-robert_lang', name: 'Robert Lang', handle: '@robert_lang', color: 'slate' },
  { id: 'u-alice_anderson', name: 'Alice Anderson', handle: '@alice_anderson', color: 'violet', frequent: true },
  { id: 'u-lucy_linden', name: 'Lucy Linden', handle: '@lucy_linden', color: 'teal', frequent: true },
  { id: 'u-priya_raman', name: 'Priya Raman', handle: '@priya_raman', color: 'amber', frequent: true },
  { id: 'u-danielle_m', name: 'Danielle Moreau', handle: '@danielle_m', color: 'blue', frequent: true },
  { id: 'u-jonah_weiss', name: 'Jonah Weiss', handle: '@jonah_weiss', color: 'violet', frequent: true },
  { id: 'u-nadia_r', name: 'Nadia Rahman', handle: '@nadia_r', color: 'teal' },
  { id: 'u-otto_l', name: 'Otto Lindqvist', handle: '@otto_l', color: 'blue' },
  { id: 'u-marcus_webb', name: 'Marcus Webb', handle: '@marcus_webb', color: 'amber' },
  { id: 'u-sofia_c', name: 'Sofia Castellanos', handle: '@sofia_c', color: 'violet' },
  { id: 'u-ravi_menon', name: 'Ravi Menon', handle: '@ravi_menon', color: 'teal' },
];
const invitePending = [
  { id: 'u-tom_beckett', title: 'Tom Beckett', handle: '@tom_beckett', color: 'blue' },
  { id: 'u-ines_duarte', title: 'Ines Duarte', handle: '@ines_duarte', color: 'plum' },
  { id: 'u-karl_osei', title: 'Karl Osei', handle: '@karl_osei', color: 'slate' },
];

const menuItems = [
  { label: 'docs.features.menu.addFavourites', mask: icon('heart') },
  { label: 'docs.features.menu.muteNotifications', mask: icon('bell-off') },
  { label: 'docs.features.menu.markRead', mask: icon('check') },
  { label: 'docs.features.menu.leaveGroup', variant: 'danger', mask: icon('leave') },
];

const walletTokens = [
  { symbol: 'ICP', name: 'Internet Computer', mark: '\u221E', grad: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', held: 0.5, price: 5.48, dp: 4, fee: 0.0001, payable: true, nets: ['icp'], change24h: 2.4, ledger: 'ryjl3-tyaaa-aaaaa-aaaba-cai', standard: 'ICRC-1' },
  { symbol: 'CHAT', name: 'OpenChat', mark: 'C', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)', held: 132.33, price: 0.053, dp: 4, fee: 0.001, payable: true, nets: ['icp'], change24h: -0.8, ledger: '2ouva-viaaa-aaaaq-aaamq-cai', standard: 'ICRC-1' },
  { symbol: 'BTC', name: 'Bitcoin', mark: '\u20BF', grad: 'linear-gradient(140deg,#F7A63B,#F7931A)', held: 0.0213, price: 62000, dp: 8, fee: 0.0000001, payable: true, nets: ['btc', 'icp'], change24h: 1.1, ledger: 'mxzaz-hqaaa-aaaar-qaada-cai', standard: 'ICRC-1' },
  { symbol: 'USDT', name: 'Tether', mark: 'T', grad: 'linear-gradient(140deg,#4BD6A8,#1E9E7E)', held: 250, price: 1, dp: 2, fee: 0.01, nets: ['eth', 'icp'], change24h: 0.0, ledger: 'cngnf-vqaaa-aaaar-qag4q-cai', standard: 'ICRC-1' },
];

// Opened from a button in the docs. Every *Dialog is treated as an overlay too.
// stand-ins for host work in the demos (the components themselves never fake it)
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const demoLinkCode = async () => {
  await wait(500);
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return { code: Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''), expiresAt: Date.now() + 180_000 };
};

// sample receiving addresses for the wallet demos (hosts pass the user's own)
export const receiveAddresses = { icp: '5sj6i-pqaaa-aaaaf-a3cmq-cai', eth: '0x7Bf3c9A1e64D25aB8f0C3e7d19A4b62F5dE81Ca0', btc: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh', xrpl: 'rPdvC6ccq8hCdPKSPJkPmyZ4Mi1oG2FFkT' };
// people for WalletSend's "OpenChat user" mode
const sendContacts = [
  { userId: 'u-jane', name: 'Jane Doe', handle: '@common_jane', grad: 'linear-gradient(140deg,#FFB35C,#FF6B6B)' },
  { userId: 'u-annie', name: 'Annie Schwartz', handle: '@anti_ice_cold', grad: 'linear-gradient(140deg,#8B7BFF,#FF6FD8)' },
  { userId: 'u-nikki', name: 'Nikki Laudia', handle: '@the_pineal', grad: 'linear-gradient(140deg,#5CD0FF,#4B7BFF)' },
  { userId: 'u-chris', name: 'Chris Hanls', handle: '@guru_of_thunder', grad: 'linear-gradient(140deg,#63E6A8,#2AA6FF)' },
  { userId: 'u-neil', name: 'Neil Armstrong', handle: '@i_walked_on_moon', grad: 'linear-gradient(140deg,#FFD166,#F2795C)' },
];
// demo PIN is 123456: anything else rejects, so the error state can be seen
const demoSend = async (x: { pin: string }) => {
  await wait(700);
  if (x.pin !== '123456') throw new Error('wrong PIN');
};
// WalletSend on its own resolves with a transaction id, which its receipt shows
const sendWithReceipt = async (x: { pin: string }) => {
  await demoSend(x);
  return { id: '18402117' };
};
const sendDemo = {
  contacts: sendContacts,
  onPickSaved: async () => {
    await wait(300);
    return '6fe2b-qpkus-3dzpo-iuc7d-nwyfk-7tqaf-2lhi4-cpm5c-ys7gz-wbf3a-dae';
  },
  onSent: demoSend,
};

const walletRecipients = [
  { id: 'r1', name: 'Ada — rent', address: '5sj6i-pqaaa-aaaaf-a3cmq-cai', token: 'CHAT', last: 'Sent 3 days ago' },
  { id: 'r2', name: 'Mum', address: 'rdmx6-jaaaa-aaaaa-aaadq-cai', token: 'ICP', last: 'Sent last week' },
  { id: 'r3', name: 'Hot wallet', address: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', token: null, last: 'Sent 2 months ago' },
  { id: 'r4', name: 'Ledger cold', address: 'bc1q9h7garjqr0fy4ypz8w3c2y0w8qk3n6vqx4m2lc', token: null, last: 'Never sent' },
  { id: 'r5', name: 'Kraken deposit', address: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F', token: null, last: 'Sent yesterday' },
];

// ---- wallet demo stand-ins (activity, recipients, swap, share, QR); the components never fake these themselves
const HOUR = 3600000;
const ago = (h: number) => Date.now() - h * HOUR;
const walletActivity = [
  { id: 'a1', symbol: 'CHAT', kind: 'receive', title: 'Received from Lucy Linden', timestamp: ago(1), context: 'in The Awesome Group', amount: 10.6, fiat: 0.56 },
  { id: 'a2', symbol: 'ICP', kind: 'send', title: 'Sent to Matt Rivers', timestamp: ago(20), context: 'direct chat', amount: 0.04, fiat: 0.22, status: 'sent' },
  { id: 'a3', symbol: 'BTC', kind: 'receive', title: 'Received from Ana Ferreira', timestamp: ago(26), context: 'direct chat', amount: 0.0012, fiat: 74.4 },
  { id: 'a4', symbol: 'USDT', kind: 'swap', title: 'Swapped to ICP', timestamp: ago(24 * 6), amount: 25, fiat: 25 },
  { id: 'a5', symbol: 'CHAT', kind: 'send', title: 'Sent to Ryan Rogers', timestamp: ago(24 * 13), context: '#general', amount: 4, fiat: 0.21, status: 'sent' },
  { id: 'a6', symbol: 'ICP', kind: 'receive', title: 'Received from Lucy Linden', timestamp: ago(24 * 14), context: 'direct chat', amount: 0.2, fiat: 1.1 },
] as const;
// mig-wallet: receivable tokens carry their networks (Receive picks the address from them; SOL isn't receivable here)
const receivableTokens = [
  { symbol: 'ckBTC', name: 'Chain-key Bitcoin', mark: '\u20BF', grad: 'linear-gradient(140deg,#F9C97E,#E07A2F)', nets: ['icp' as const] },
  { symbol: 'USDC', name: 'USD Coin', mark: '$', grad: 'linear-gradient(140deg,#7EB7FF,#2775CA)', nets: ['eth' as const, 'icp' as const] },
];
const recipientsDemo = {
  onAdd: async (r: { name: string; address: string; token?: string | null }) => {
    await wait(400);
    return { ...r, id: `r${Date.now()}`, last: '' };
  },
  onUpdate: () => wait(400),
  onRemove: () => wait(400),
};
const priceOf = (sym: string) => walletTokens.find((tk) => tk.symbol === sym)?.price ?? 1;
const swapDemo = {
  onQuote: async (r: { from: string; to: string; amount: number }) => {
    await wait(1200);
    const usdIn = r.amount * priceOf(r.from);
    const impactPct = Math.min(9, (usdIn / 40000) * 100);
    return { dex: 'ICPSwap', checked: 3, dexFee: '0.30%', out: (usdIn / priceOf(r.to)) * (1 - impactPct / 100) * 0.997, impactPct, networkFeeUsd: 0.01, expiresAt: Date.now() + 30000 };
  },
  // pass3-swap: the app's three steps (approve, swap, withdraw), unevenly paced like real ledger calls
  onSwap: async (r: { onStep: (step: number) => void }) => {
    const pace = [1400, 2200, 1700];
    for (let i = 0; i < 3; i++) {
      r.onStep(i);
      await wait(pace[i]);
    }
  },
};
const shareChats = [
  { id: 'c1', name: 'Lucy Linden', kind: 'Direct chat', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)', radius: '50%' },
  { id: 'c2', name: 'The Awesome Group', kind: 'Group · 248 members', grad: 'linear-gradient(140deg,#5FA8FF,#8C6BFF)', radius: '11px' },
  { id: 'c3', name: 'Matt Rivers', kind: 'Direct chat', grad: 'linear-gradient(140deg,#ffb03d,#ff4d4d)', radius: '50%' },
];
// the docs have no QR library: the host's renderer draws here. This svg is a stand-in pattern (not a scannable code),
// so the layout and Copy QR image can be tried.
const demoQr = createRawSnippet((address: () => string) => {
  // a few modules switched on by the address, so each address looks different
  let h = 2166136261;
  for (const ch of address()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const cells: string[] = [];
  for (let y = 0; y < 21; y++)
    for (let x = 0; x < 21; x++) {
      const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
      const ring = finder && (Math.max(Math.abs((x % 14) - 3), Math.abs((y % 14) - 3)) === 3 || Math.max(Math.abs((x % 14) - 3), Math.abs((y % 14) - 3)) <= 1);
      h = Math.imul(h ^ (x * 31 + y), 16777619) >>> 0;
      if (finder ? ring : h % 3 === 0) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
  return { render: () => `<svg viewBox="0 0 21 21" shape-rendering="crispEdges" fill="#0b0b10" role="img" aria-label="QR code">${cells.join('')}</svg>` };
});
const receiveDemo = { chats: shareChats, onShare: () => wait(500), qr: demoQr };
const sendExtras = {
  btcFees: { btc: 0.0000042, ckbtc: 0.0000001 },
  onSearchUsers: async (q: string) => {
    await wait(250);
    const needle = q.toLowerCase();
    return sendContacts.filter((c) => c.name.toLowerCase().includes(needle) || c.handle.includes(needle));
  },
};

// WalletSettingsDialog's PIN lives "on the server" here; the demo accepts the PIN that was last set (initially 123456)
let demoPin = '123456';
const pinDemo = {
  onSetPin: async (pin: string) => {
    await wait(400);
    demoPin = pin;
  },
  onChangePin: async (current: string, next: string) => {
    await wait(400);
    if (current !== demoPin) throw new Error('wrong PIN');
    demoPin = next;
  },
  onDisablePin: async (current: string) => {
    await wait(400);
    if (current !== demoPin) throw new Error('wrong PIN');
  },
};

// SendCryptoDialog / SwapOfferDialog demo tokens and members (hosts pass live balances, fees and prices, in each
// token's smallest unit)
const cryptoTokens = [
  { symbol: 'CHAT', name: 'OpenChat', mark: 'C', gradient: 'linear-gradient(140deg,#ff5f9e,#ffb03d)', decimals: 8, bal: 13_233_213_600n, fee: 100_000n, min: 1_000_000n, usd: 0.053, dp: 4 },
  { symbol: 'ICP', name: 'Internet Computer', mark: '∞', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', decimals: 8, bal: 421_530_000n, fee: 10_000n, min: 10_000n, usd: 4.8, dp: 4 },
  { symbol: 'ckBTC', name: 'Chain-key Bitcoin', mark: '₿', gradient: 'linear-gradient(140deg,#ffb03d,#f7931a)', decimals: 8, bal: 213_000n, fee: 10n, min: 10n, usd: 62000, dp: 8 },
  { symbol: 'ckUSDC', name: 'Chain-key USDC', mark: '$', gradient: 'linear-gradient(140deg,#2775ca,#1FB6FF)', decimals: 6, bal: 48_500_000n, fee: 10_000n, min: 10_000n, usd: 1, dp: 2 },
  { symbol: 'STK', name: 'Stake', mark: 'S', gradient: 'linear-gradient(140deg,#1b2a6b,#4fc3ff)', decimals: 8, bal: 0n, fee: 10_000n, min: 100_000_000n, usd: 0.0021, dp: 2 },
];
const cryptoMembers = [
  { id: 'u-alice', name: 'Alice Anderson', handle: '@alice_anderson', grad: 'linear-gradient(140deg,#ff5f9e,#6a2bff)' },
  { id: 'u-lucy', name: 'Lucy Linden', handle: '@lucy_linden', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
  { id: 'u-ryan', name: 'Ryan Rogers', handle: '@ryan_rogers', grad: 'linear-gradient(140deg,#ffb03d,#ff4d4d)' },
];
// DiamondDialog: the backend's own prices in CHAT and ICP (only those offered), each token's approval fee, and a
// purchase that resolves with the new membership end
const diamondDemo = {
  planEnd: (plan: string, now: number, from = now) => from + (plan === '1y' ? 365 : plan === '3m' ? 91 : 30) * 864e5,
  prices: { '1m': 2, '3m': 5, '1y': 15, life: 60 },
  tokenPrices: { CHAT: { '1m': 2, '3m': 5, '1y': 15, life: 60 }, ICP: { '1m': 0.15, '3m': 0.35, '1y': 1, life: 4 } },
  approvalFees: { CHAT: 0.001, ICP: 0.0001 },
  onUpgrade: async (p: { lifetime: boolean; until: string | null }) => {
    await wait(1200);
    return { until: p.lifetime ? null : p.until };
  },
  onRefreshBalance: () => wait(900),
};

// sample deposit address for the top-up rows (hosts pass the user's own)
export const depositAddress = 'wq4pz-ixa3f-ubm7c-2jtw4-7d41e-cai';

export const overlays = ['DialogShell', 'ChatPicker', 'MessageActions'];

// Group / chat fixtures the panels used to carry inline (GroupPanel, GroupStats, ChatListPanel, ActivityPanel, ThreadPanel, UserDialog).
const groupStats = {
  mix: [
    { label: 'docs.features.groupStats.text', count: 1286 },
    { label: 'docs.features.groupStats.images', count: 56 },
    { label: 'docs.features.groupStats.files', count: 25 },
    { label: 'docs.features.groupStats.gifs', count: 21 },
    { label: 'docs.features.groupStats.pollsVideoAudio', count: 29 },
  ],
  weeks: [186, 241, 198, 274, 312, 268, 355, 298, 389, 341, 402, 447],
  people: [
    { name: 'Priya Raman', count: 312, gradient: 'linear-gradient(145deg,#8FE3C6,#3FB99A)' },
    { name: 'Danielle Moreau', count: 268, gradient: 'linear-gradient(145deg,#C9B4FF,#8A6BE0)' },
    { name: 'Jonah Weiss', count: 191, gradient: 'linear-gradient(145deg,#FFD79A,#E8A13C)' },
  ],
  engagement: [
    { count: '462', label: 'docs.features.groupStats.reactions' },
    { count: '75', label: 'docs.features.groupStats.replies' },
    { count: '11', label: 'docs.features.groupStats.pollVotes' },
    { count: '5', label: 'docs.features.groupStats.deleted' },
  ],
  totalPrev: 1298,
  otherPeople: 37,
  onlineMinutes: 1659,
  onlineMinutesPrev: 1521,
};

const groupPanel = {
  ownerHandle: '@jane_smith',
  // the demo viewer is an owner with every permission; the component defaults to the least powerful
  viewerRole: 'Owner',
  canModerate: true,
  canChangeRoles: true,
  canInvite: true,
  canManageBots: true,
  canEdit: true,
  canDelete: true,
  canManageUserGroups: true,
  canPin: true,
  visibleHistory: true,
  disappearOn: true,
  disappearAfter: '12 hours',
  onMuteChange: () => wait(200),
  onMuteEveryoneChange: () => wait(200),
  onRoleChange: () => wait(300),
  onRemoveMember: () => wait(300),
  onUnblock: () => wait(300),
  onRemoveBlocked: () => wait(300),
  members: [
    { title: 'Jane Smith', handle: '@jane_smith', tag: 'OWNER', color: 'violet' },
    { title: 'John Smith', handle: '@john_smith', tag: 'YOU', color: 'blue' },
    { title: 'Alice Anderson', handle: '@alice_anderson', tag: 'ADMIN', color: 'rose', online: true, activity: 'typing' },
    { title: 'Lucy Linden', handle: '@lucy_linden', tag: 'ADMIN', color: 'teal', online: true, activity: 'now' },
    { title: 'Ryan Rogers', handle: '@ryan_rogers', tag: '', color: 'amber', online: true, activity: '2m' },
    { title: 'Christina Cameron', handle: '@christina_cameron', tag: '', color: 'plum', activity: '3h' },
    { title: 'Marcus Webb', handle: '@marcus_webb', tag: '', color: 'slate', activity: '1d' },
    { title: 'Priya Raman', handle: '@priya_raman', tag: '', color: 'teal' },
  ],
  lapsed: [
    { title: 'Tom Hayes', handle: '@tom_hayes', tag: 'LAPSED', color: 'amber' },
    { title: 'Nadia Rahman', handle: '@nadia_r', tag: 'LAPSED', color: 'teal' },
    { title: 'Otto Lindqvist', handle: '@otto_l', tag: 'LAPSED', color: 'violet' },
  ],
  blocked: [
    { title: 'Vic Palmer', handle: '@vic_palmer', tag: 'BLOCKED', color: 'blue' },
    { title: 'Rex Duvall', handle: '@rex_duvall', tag: 'BLOCKED', color: 'amber' },
  ],
  bots: [
    { id: 'bot-llamabot', variant: 'bot', title: 'LlamaBot', subtitle: 'Sends prompts to the Llama 3 LLM and posts the reply in the thread.', color: 'slate' },
    { id: 'bot-welcomebot', variant: 'bot', title: 'WelcomeBot', subtitle: 'Greets new members with a custom message when they join.', color: 'plum' },
  ],
  webhooks: [
    { id: 'hook-ci_builds', variant: 'webhook', title: 'ci_builds', subtitle: '', color: 'blue', url: 'https://oc.app/webhook/eypkj-sqjl7-lhksa-5j6vq/155810f3b90cb851aa633fc4aa435482' },
    { id: 'hook-monitoring_alerts', variant: 'webhook', title: 'monitoring_alerts', subtitle: '', color: 'plum', url: 'https://oc.app/webhook/eypkj-sqjl7-lhksa-5j6vq/8d2c47ae91b05f7361ce0b4482da19f7' },
  ],
  recommendedBots: [
    { id: 'bot-reminderbot', variant: 'bot', title: 'ReminderBot', subtitle: 'Sends one-off and recurring reminder messages.', color: 'slate' },
    { id: 'bot-youtubebot', variant: 'bot', title: 'YoutubeBot', subtitle: 'Subscribe to a YouTube channel to get updates about new video releases.', color: 'rose' },
    { id: 'bot-discordbot', variant: 'bot', title: 'DiscordBot', subtitle: 'Proxy messages from your Discord community into OpenChat.', color: 'blue' },
    { id: 'bot-adventurebot', variant: 'bot', title: 'AdventureBot', subtitle: 'Play a selection of classic text-based adventures in chat.', color: 'amber' },
    { id: 'bot-moderationbot', variant: 'bot', title: 'ModerationBot', subtitle: 'Performs automated moderation using rules you configure.', color: 'teal' },
  ],
  userGroups: [
    { key: 'ug0', title: 'Developers', mention: '@developers', color: 'blue', members: [] },
    { key: 'ug1', title: 'Designers', mention: '@designers', color: 'plum', members: [] },
  ],
  gateState: {
    rules: [
      { id: 'g1', type: 'lifetime' },
      { id: 'g2', type: 'unique' },
      // assets are canister ids (CHAT ledger, OpenChat SNS governance), as AccessGates stores them
      { id: 'g3', type: 'balance', asset: '2ouva-viaaa-aaaaq-aaamq-cai', a: '100' },
      { id: 'g4', type: 'neuron', asset: '2jvtu-yqaaa-aaaaq-aaama-cai', a: '90' },
    ],
    joiner: 'All',
    intervalOn: true,
    every: '3 months',
    everyDays: 90,
  },
  rules: {
    enabled: true,
    text: ['Do not impersonate others in a deceptive or misleading manner.', 'Do not intentionally share false or misleading information.', 'Keep messages relevant to the group.']
      .map((r) => '• ' + r)
      .join('\n'),
  },
  stats: groupStats,
};

const activityItems = [
  { id: 'a1', icon: 'emoji', day: 'Today', title: 'Bob and two others reacted to your message', context: 'The Awesome Group', preview: 'You / The illustration slot is in — take a look at the spacing on mobile', time: '44 min', unread: true, color: 'teal', kind: 'group', reactions: [{ emoji: '😎', count: 3 }, { emoji: '👍', count: 1 }, { emoji: '🙏', count: 1 }], type: 'reaction', chatId: 'g-awesome', messageId: 'm-1041' },
  { id: 'a2', icon: 'at', day: 'Today', title: 'Marcus mentioned you', context: 'Design Guild', preview: 'Marcus / @you can we get the audit numbers into the deck?', time: '2 h', unread: true, color: 'violet', kind: 'group', type: 'mention', chatId: 'g-design', messageId: 'm-2210' },
  { id: 'a3', icon: 'reply', day: 'Yesterday', title: 'Danielle quote replied', context: 'Private chat', preview: "Danielle / Agreed — let's ship the shorter version", time: '1 d', unread: false, color: 'blue', kind: 'user', type: 'reply', chatId: 'dm-danielle', messageId: 'm-3302' },
  { id: 'a4', icon: 'coins', day: 'Monday', title: 'Priya sent 150 CHAT', context: 'Release Train', preview: 'Priya / for the release notes, thanks again', time: '3 d', unread: false, color: 'teal', kind: 'group', type: 'payment', chatId: 'g-release', messageId: 'm-4417' },
  { id: 'a5', icon: 'emoji', day: 'Monday', title: 'Robert reacted to your message', context: 'Private chat', preview: 'You / Okay mate, that sounds good', time: '3 d', unread: false, color: 'amber', kind: 'user', reactions: [{ emoji: '😎', count: 1 }, { emoji: '👍', count: 1 }], type: 'reaction', chatId: 'dm-robert', messageId: 'm-5120' },
  { id: 'a6', icon: 'coins', day: 'Friday 14th Nov 2025', title: 'Marcus sent 10 USDT', context: 'Private chat', preview: 'Marcus / covering the audit tooling', time: '1 w', unread: false, color: 'blue', kind: 'user', type: 'payment', chatId: 'dm-marcus', messageId: 'm-6008' },
];

const chatListRows = [
  { id: 'dm-danielle', title: 'Danielle Moreau', section: 'Pinned', preview: 'Pushed the updated flow', time: '10:42', unreadCount: 3, color: 'violet', online: true, verified: false, selected: true },
  { id: 'g-awesome', title: 'The Awesome Group', kind: 'group', section: 'Pinned', preview: 'Priya: see you at 4', time: '09:18', unreadCount: 0, color: 'teal', online: true, verified: true, selected: false },
  { id: 'dm-marcus', title: 'Marcus Webb', preview: 'Okay mate, that sounds good', previewIcon: 'forward', time: 'Yest', unreadCount: 0, color: 'amber', online: false, verified: false, selected: false },
];

// CreateGroupDialog's built-in demo people from the export
const createGroupPeople = [
  { userId: 'u-alice', name: 'Alice Anderson', handle: '@alice_anderson', color: 'violet' },
  { userId: 'u-lucy', name: 'Lucy Linden', handle: '@lucy_linden', color: 'teal' },
  { userId: 'u-priya', name: 'Priya Raman', handle: '@priya_raman', color: 'amber' },
  { userId: 'u-danielle', name: 'Danielle Moreau', handle: '@danielle_m', color: 'blue' },
  { userId: 'u-jonah', name: 'Jonah Weiss', handle: '@jonah_weiss', color: 'violet' },
  { userId: 'u-robert', name: 'Robert Rodriguez', handle: '@robert_r', color: 'amber' },
  { userId: 'u-nadia', name: 'Nadia Rahman', handle: '@nadia_r', color: 'teal' },
  { userId: 'u-otto', name: 'Otto Lindqvist', handle: '@otto_l', color: 'blue' },
];

// names the demo treats as taken (channel and group name checks)
const takenNames = ['general', 'announcements', 'openchat', 'the awesome group'];
const demoCheckName = async (name: string) => {
  await wait(300);
  return takenNames.includes(name.trim().toLowerCase()) ? ('taken' as const) : ('ok' as const);
};

// Explore: a spread of sizes, languages and activity so every sort and the language filter have something to do.
const exploreCommunities = [
  { key: 'oc', name: 'OpenChat', about: 'The official OpenChat community: product news, feedback and support.', members: 48210, active: 98, created: 1, verified: true, pin: 'rose', channels: [{ title: 'general' }, { title: 'announcements' }, { title: 'feedback' }] },
  { key: 'icp', name: 'Internet Computer', about: 'Developers and enthusiasts building on the Internet Computer.', members: 31544, active: 91, created: 2, verified: true, pin: 'violet', channels: [{ title: 'general' }, { title: 'dev' }] },
  { key: 'design', name: 'Design Guild', about: 'Critique, tools and inspiration for product designers.', members: 6120, active: 74, created: 7, pin: 'plum', cover: 'violet', channels: [{ title: 'crit' }, { title: 'jobs' }] },
  { key: 'dragon', name: 'Dragon Paladins', about: 'Weekly raids, guild events and loot talk.', members: 12890, active: 86, created: 5, pin: 'sunset', channels: [{ title: 'raids' }, { title: 'trading' }, { title: 'officers', visibility: 'Private' as const }] },
  { key: 'cafe', name: 'Café Crypto', about: 'Discussions sur les cryptomonnaies, en français.', members: 3405, active: 52, created: 9, language: 'French', pin: 'amber', channels: [{ title: 'général' }] },
  { key: 'tokyo', name: '東京 Builders', about: '東京のWeb3ビルダーのためのコミュニティ。', members: 2210, active: 61, created: 11, language: 'Japanese', pin: 'teal', channels: [{ title: 'general' }] },
  { key: 'photo', name: 'Analog Photography', about: 'Film stocks, darkroom tips and weekly photo threads.', members: 1876, active: 40, created: 12, pin: 'blue', channels: [{ title: 'gallery' }, { title: 'gear' }] },
  { key: 'es', name: 'Comunidad ICP', about: 'La comunidad hispanohablante del Internet Computer.', members: 4502, active: 58, created: 8, language: 'Spanish', pin: 'teal', verified: true, channels: [{ title: 'general' }] },
];

// AccessGates / AccessGatesCards: the tokens (ledger canister ids) and nervous systems (governance canister ids) the
// host offers. The well-known ids are real; the rest are stand-ins for the demo.
const assetIds: Record<string, string> = {
  CHAT: '2ouva-viaaa-aaaaq-aaamq-cai',
  ICP: 'ryjl3-tyaaa-aaaaa-aaaba-cai',
  BTC: 'mxzaz-hqaaa-aaaar-qaada-cai',
  ETH: 'ss2fx-dyaaa-aaaar-qacoq-cai',
  USDC: 'xevnm-gaaaa-aaaar-qafnq-cai',
  USDT: 'cngnf-vqaaa-aaaar-qag4q-cai',
  OpenChat: '2jvtu-yqaaa-aaaaq-aaama-cai',
};
const featuredTokens = ['CHAT', 'ICP', 'BTC', 'BOB', 'USDC', 'USDT'];
const featuredSystems = ['OpenChat', 'ICPanda', 'Dragginz', 'WaterNeuron', 'Gold DAO'];
export const gateTokens = 'CHAT|OpenChat·ICP|Internet Computer·BTC|ckBTC — Bitcoin·ETH|ckETH — Ethereum·USDC|ckUSDC·USDT|ckUSDT·BOB|BOB·KINIC|Kinic·GLDGov|Gold DAO·OGY|Origyn·MOD|Modclub·BOOM|Boom DAO·CTZ|Catalyze·NUA|Nuance·TRAX|Trax·SONIC|Sonic·HOT|HotOrNot·GHOST|Ghost·ICL|ICLighthouse·ELNA|ELNA AI·NTN|Neutrinite·DCD|DecideAI·DKP|Dragginz Karma Points·ICS|ICPSwap·SEER|Seers·WTN|WaterNeuron·ALICE|ALICE DAO·YUKU|Yuku DAO·NFIDW|NFID Wallet·PANDA|ICPanda·TACO|TACO DAO·MOTOKO|Motoko·KONG|KongSwap·EXE|Windoge98·DOGMI|DOGMI·SNEED|Sneed DAO·NICP|Neuron ICP·CLOWN|Clown·ND64|ND64·TENDY|Tendy·DAMONIC|Damonic·WUMBO|Wumbo·CLOUD|Cloud·SWAMP|Swampies·FOMO|FOMO·ckLINK|ckLINK·ckUNI|ckUNI·ckPEPE|ckPEPE·ckSHIB|ckSHIB·ckWBTC|ckWBTC·ckWSTETH|ckwstETH·ckXAUT|ckXAUt·ckOCT|ckOCT·ckEURC|ckEURC'
  .split('·')
  .map((entry) => {
    const [symbol, name] = entry.split('|');
    return { id: assetIds[symbol] ?? `ledger-${symbol.toLowerCase()}`, symbol, name, featured: featuredTokens.includes(symbol) };
  });
export const gateSystems = 'OpenChat|CHAT — messaging;Motoko|MOTOKO — developer tooling;ICPanda|PANDA — community;TACO DAO|TACO — treasury;Dragginz|DKP — game;WaterNeuron|WTN — liquid staking;Gold DAO|GLDGov — tokenized gold;Origyn|OGY — digital certificates;Modclub|MOD — moderation;Boom DAO|BOOM — gaming;Catalyze|CTZ — communities;Nuance|NUA — publishing;Trax|TRAX — music;Sonic|SONIC — DEX;HotOrNot|HOT — short video;Ghost|GHOST — meme;ICLighthouse|ICL — trading;ELNA AI|ELNA — AI agents;Neutrinite|NTN — analytics;DecideAI|DCD — AI;ICPSwap|ICS — DEX;Seers|SEER — prediction markets;ALICE DAO|ALICE — quant trading;Yuku DAO|YUKU — NFTs;NFID Wallet|NFIDW — identity;KongSwap|KONG — DEX;Sneed DAO|SNEED — community;Windoge98|EXE — meme;Cecil the Lion|CECIL — meme;FomoWell|FOMO — social;Swampies|SWAMP — game;Cycles Transfer Station|CTS — infrastructure;Personal DAO|PDAO — tooling;EstateDAO|EST — real estate;Kinic|KINIC — search;SNS-1|SNS1 — first SNS;Dolr AI|DOLR — video;Funded|FND — crowdfunding;CyclOps|CYC — cycles management;Konecta|KONECTA — AI;Pogo|POGO — social;Nuance Labs|NUAL — publishing'
  .split(';')
  .map((entry) => {
    const [name, about] = entry.split('|');
    const symbol = about.split(' — ')[0];
    return { id: assetIds[name] ?? `governance-${symbol.toLowerCase()}`, symbol, name, featured: featuredSystems.includes(name) };
  });

// BotDialog: what each bot's definition declares (creator, the permissions it asks for, its commands)
export const botCatalog = {
  ReminderBot: {
    id: 'bot-reminder',
    name: 'ReminderBot',
    creator: '@jane_smith',
    color: 'slate',
    description: 'Sends one-off and recurring reminder messages into this chat.',
    perms: ['read', 'send'],
    commands: [
      { name: '/remind_at', about: 'One-off reminder at a date and time', needs: ['send'] },
      { name: '/remind_recurring', about: 'Repeating reminder on a schedule', needs: ['send'] },
      { name: '/list_reminders', about: 'Show every reminder set in this chat', needs: ['read', 'send'] },
      { name: '/delete_reminder', about: 'Cancel a reminder you set', needs: ['read'] },
    ],
  },
  LlamaBot: {
    id: 'bot-llama',
    name: 'LlamaBot',
    creator: '@openchat_labs',
    color: 'slate',
    description: 'Sends prompts to the Llama 3 LLM and posts the reply in the thread.',
    perms: ['read', 'summary', 'send'],
    commands: [
      { name: '/ask', about: 'Answer a question in the thread', needs: ['send'] },
      { name: '/summarise', about: 'Summarise the recent conversation', needs: ['summary', 'send'] },
    ],
  },
  WelcomeBot: {
    id: 'bot-welcome',
    name: 'WelcomeBot',
    creator: '@jane_smith',
    color: 'plum',
    description: 'Greets new members with a custom message when they join.',
    perms: ['read', 'send'],
    commands: [
      { name: '/set_welcome', about: 'Set the message new members see', needs: ['send'] },
      { name: '/preview_welcome', about: 'Show the current welcome message', needs: ['read'] },
    ],
  },
  YoutubeBot: {
    id: 'bot-youtube',
    name: 'YoutubeBot',
    creator: '@tubetools',
    color: 'rose',
    description: 'Subscribe to a YouTube channel to get updates about new video releases.',
    perms: ['send'],
    commands: [
      { name: '/subscribe', about: 'Follow a channel and post its new videos', needs: ['send'] },
      { name: '/unsubscribe', about: 'Stop following a channel', needs: ['send'] },
    ],
  },
  DiscordBot: {
    id: 'bot-discord',
    name: 'DiscordBot',
    creator: '@bridgeworks',
    color: 'blue',
    description: 'Proxy messages from your Discord community into OpenChat.',
    perms: ['read', 'send'],
    commands: [
      { name: '/link_channel', about: 'Bridge a Discord channel to this chat', needs: ['send'] },
      { name: '/unlink_channel', about: 'Remove a bridged channel', needs: ['read'] },
    ],
  },
  AdventureBot: {
    id: 'bot-adventure',
    name: 'AdventureBot',
    creator: '@mira_dev',
    color: 'amber',
    description: 'Play a selection of classic text-based adventures in chat.',
    perms: ['read', 'send', 'images', 'react'],
    commands: [
      { name: '/play', about: 'Start an adventure in this chat', needs: ['send'] },
      { name: '/inventory', about: 'Show what your party is carrying', needs: ['read', 'send'] },
      { name: '/quit', about: 'End the current game', needs: ['read'] },
    ],
  },
  ModerationBot: {
    id: 'bot-moderation',
    name: 'ModerationBot',
    creator: '@openchat_labs',
    color: 'teal',
    description: 'Performs automated moderation using rules you configure.',
    perms: ['read', 'summary', 'members', 'pinned', 'threads', 'send', 'remove', 'pin', 'everyone'],
    commands: [
      { name: '/watchlist', about: 'Manage the words and links it acts on', needs: ['read'] },
      { name: '/purge', about: 'Remove the last N messages from a member', needs: ['remove'] },
      { name: '/pin_rules', about: 'Pin the group rules to the top', needs: ['pin'] },
    ],
  },
};

// WebhookDialog: the secret is issued "by the server" (here: the browser's CSPRNG, for the demo only)
const demoSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

// ProfileDialog's CHIT calendar: a synthetic claim history back to the join month (moved out of the component)
const demoToday = Date.UTC(2026, 8, 23);
const demoJoined = Date.UTC(2021, 10, 1);
const claimTier = (d: number) => (d >= 365 ? 600 : d >= 100 ? 500 : d >= 30 ? 400 : d >= 14 ? 300 : d >= 7 ? 200 : d >= 3 ? 150 : 100);
function demoClaimHistory(runLength: number, insuredDays: string[]) {
  const DAY = 864e5;
  const key = (t: number) => new Date(t).toISOString().slice(0, 10);
  const out: { day: string; streakDay: number; amount?: number; minute?: number; insured?: boolean }[] = [];
  const runStart = demoToday - runLength * DAY;
  let t = demoJoined, run = 0, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (t < runStart - DAY) {
    if (rnd() < 0.1) run = 0;
    else {
      run++;
      out.push({ day: key(t), streakDay: run, amount: claimTier(run), minute: 300 + Math.floor(rnd() * 960) });
    }
    t += DAY;
  }
  for (let i = 0; i < runLength; i++) {
    const k = key(runStart + i * DAY);
    out.push(insuredDays.includes(k) ? { day: k, streakDay: i + 1, insured: true } : { day: k, streakDay: i + 1, amount: claimTier(i + 1), minute: 300 + ((i * 137 + 61) % 960) });
  }
  return out;
}

const demoChitEvents = [
  { daysAgo: 1, hour: 9, label: 'Send a text message', amount: 500 },
  { daysAgo: 1, hour: 14, label: 'Premium item', amount: -2500 },
  { daysAgo: 4, hour: 18, label: 'Daily puzzle solved', amount: 100 },
].map(({ daysAgo, hour, ...event }) => {
  const at = demoToday - daysAgo * 864e5 + hour * 36e5;
  return { ...event, at, day: new Date(at).toISOString().slice(0, 10) };
});

// PollBuilderDialog's limits as the app passes the backend's: up to 10 answers of 100 bytes each
export const pollLimits = { questionMax: 250, answersMax: 10, answerMax: 100, answerLength: (a: string) => new TextEncoder().encode(a).length };

export const samples: Record<string, Record<string, unknown>> = {
  CreateGroupDialog: {
    gateTokens,
    gateSystems,
    people: createGroupPeople,
    invitePeople: createGroupPeople,
    preselected: ['u-alice', 'u-lucy'],
    isDiamond: true,
    checkName: demoCheckName,
    onSearchPeople: async (q: string) => {
      await wait(300);
      return [{ userId: 'u-sam', name: 'Sam Okafor', handle: '@sam_okafor', color: 'teal' }].filter((p) => `${p.name} ${p.handle}`.toLowerCase().includes(q));
    },
    onCreate: () => wait(600),
  },
  GroupSettingsDialog: { gateTokens, gateSystems, isDiamond: true, checkName: demoCheckName, onSave: () => wait(500), onMuteChange: () => wait(300), onFavouriteChange: () => wait(300) },
  NewChannelDialog: { checkName: demoCheckName, onCreate: () => wait(600) },
  ConvertToCommunityDialog: {
    onConfirm: async () => {
      await wait(900);
      return { communityId: 'c-awesome' };
    },
  },
  GroupPanel: groupPanel,
  DeleteGroupDialog: { onConfirm: () => wait(500) },
  ManageDialog: {
    title: 'Hikers',
    subtitle: 'Public group · 1,204 members',
    color: 'teal',
    nav: [
      {
        label: 'ui.manageDialog.general',
        items: [
          { key: 'main', label: 'ui.manageDialog.overview', icon: 'main' },
          { key: 'members', label: 'ui.manageDialog.members', icon: 'members' },
          { key: 'invite', label: 'ui.manageDialog.invite', icon: 'invite' },
          { key: 'rules', label: 'ui.manageDialog.rules', icon: 'rules' },
        ],
      },
      {
        label: 'ui.manageDialog.advanced',
        items: [
          { key: 'permissions', label: 'ui.manageDialog.permissions', icon: 'permissions' },
          { key: 'gates', label: 'ui.manageDialog.gates', icon: 'gates' },
        ],
      },
    ],
    current: 'main',
    onSelect: () => {},
    danger: { kind: 'delete', noun: 'group', onPress: () => {} },
    onClose: () => {},
  },
  ManageChannels: {
    channels: [
      { key: 'general', title: 'general', sub: 'Everything else', meta: '1,204 · Public', color: 'teal', current: true },
      { key: 'hikes', title: 'hikes', sub: 'Weekend walks', meta: '312 · Public', color: 'amber' },
      { key: 'board', title: 'board', sub: 'No description', meta: '9 · Private', color: 'violet' },
    ],
    onSelect: () => {},
    onNew: () => {},
    onClose: () => {},
  },
  UserGroupDialog: {
    people: [
      { userId: 'u-alice', name: 'Alice Anderson', handle: '@alice_anderson', color: 'rose' },
      { userId: 'u-lucy', name: 'Lucy Linden', handle: '@lucy_linden', color: 'teal' },
      { userId: 'u-ryan', name: 'Ryan Rogers', handle: '@ryan_rogers', color: 'amber' },
      { userId: 'u-christina', name: 'Christina Cameron', handle: '@christina_cameron', color: 'plum' },
      { userId: 'u-marcus', name: 'Marcus Webb', handle: '@marcus_webb', color: 'slate' },
      { userId: 'u-priya', name: 'Priya Raman', handle: '@priya_raman', color: 'teal' },
    ],
    takenNames: ['Developers', 'Designers'],
    onSave: () => wait(400),
    onDelete: () => wait(400),
  },
  GroupStats: groupStats,
  ActivityPanel: { items: activityItems, build: <T,>(item: T): T => item, onOpenChat: () => {}, onMarkRead: () => wait(200), onMarkAllRead: () => wait(200) },
  ChatListPanel: { rows: chatListRows },
  ThreadPanel: { root: { author: 'Ana Ferreira', color: 'violet', text: "Agreed. Let's decide on the scale before anyone touches a component.", time: '11:15' } },
  ThreadList: { groups: [] },
  UserDialog: {
    onMessage: () => {},
    onBlock: () => wait(500),
    onUnblock: () => wait(500),
    onToggleFavourite: () => wait(300),
    onMuteChange: () => wait(300),
    facts: [
      { label: 'docs.features.userFacts.memberSince', value: '1 Nov 2021' },
      { label: 'docs.features.userFacts.chitEarned', value: '339,400', highlight: true },
      { label: 'docs.features.userFacts.status', value: 'docs.features.userFacts.onlineNow', dot: true },
    ],
  },
  Menu: { items: menuItems },
  StepIndicator: { steps: ['Details', 'Quote', 'Swap'] },
  WalletMain: { tokens: walletTokens, handle: '@you', addresses: receiveAddresses, ...sendDemo, ...sendExtras, activity: walletActivity, receivable: receivableTokens, recipients: walletRecipients, ...{ onAddRecipient: recipientsDemo.onAdd, onUpdateRecipient: recipientsDemo.onUpdate, onRemoveRecipient: recipientsDemo.onRemove }, ...swapDemo, ...receiveDemo, onMessage: () => {} },
  WalletPanel: { tokens: walletTokens, onRefresh: () => wait(800) },
  WalletReceive: { tokens: walletTokens, addresses: receiveAddresses, ...receiveDemo },
  WalletSend: { tokens: walletTokens, ...sendDemo, ...sendExtras, onSent: sendWithReceipt, onDone: () => {}, canOpenChat: true },
  WalletSwap: { tokens: walletTokens, ...swapDemo },
  WalletRecipients: { tokens: walletTokens, recipients: walletRecipients, ...recipientsDemo },
  // review2-rollback: a timed member always has a future end date
  // DiamondDialog takes DiamondContent's props, so its defaults are given here rather than by its meta entry
  DiamondDialog: { tokens: walletTokens, balance: 60501, depositAddress: depositAddress, memberUntil: new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10), ...diamondDemo },
  SendCryptoDialog: { tokens: cryptoTokens.slice(0, 4), members: cryptoMembers },
  SwapOfferDialog: { tokens: cryptoTokens },
  BotDialog: { bot: botCatalog.ReminderBot, canManage: true, onInstall: () => wait(500), onRemove: () => wait(500) },
  InviteDialog: {
    people: invitePeople,
    pending: invitePending,
    canInvite: true,
    shareLink: 'https://oc.app/group/the-awesome-group-8f2a',
    chats: chats.slice(0, 3),
    onInvite: () => wait(400),
    onCancelInvite: () => {},
    onAdd: () => wait(400),
    onShareToggle: () => wait(300),
    onResetLink: async () => {
      await wait(400);
      return { link: 'https://oc.app/group/the-awesome-group-3c91' };
    },
    onShareToChat: () => wait(400),
  },
  AccessGates: { isDiamond: true, tokens: gateTokens, nervousSystems: gateSystems },
  AccessGatesCards: { isDiamond: true, tokens: gateTokens, nervousSystems: gateSystems },
  ExploreCommunities: { communities: exploreCommunities, joinedKeys: ['oc'] },
  CommunityPreviewBar: { community: 'DAO Builders Guild', onBack: () => {}, onJoin: () => {} },
  WalletSettingsDialog: {
    tokens: walletTokens,
    value: { recipients: walletRecipients.map(({ id, name, address, token }) => ({ id, name, address, token })) },
    ...pinDemo,
    // review-wallet: recipients are saved and removed through the host (it assigns the id)
    onSaveRecipient: async (r: { id?: string; name: string; address: string; token?: string | null }) => {
      await wait(400);
      return { ...r, id: r.id ?? `r-${r.address.slice(0, 6)}` };
    },
    onRemoveRecipient: () => wait(400),
  },
  ChatRow: { menuItems },
  ChatPicker: { item: { title: 'Invite link', sub: 'oc.app/group/the-awesome-group-8f2a', icon: 'link' }, chats },
  ProgressTimeline: {
    density: 'compact',
    steps: [
      { label: 'Approve ICPSwap to take 100 CHAT', state: 'done', meta: '0:03' },
      { label: 'Swap CHAT for ICP', state: 'active', hint: 'Trading at the quoted price, within 0.5% slippage' },
      { label: 'Receive 2.19425 ICP in your wallet', state: 'todo' },
      { label: 'Swap complete', state: 'todo' },
    ],
    funds: { text: '100 CHAT is at ICPSwap, being swapped', tone: 'active' },
  },
  MessageGroup: {
    messages: [
      { text: 'The illustration slot is in — take a look', time: '10:41' },
      { text: 'Happy to iterate on the colours', time: '10:42' },
    ],
  },
  AvatarStack: { people: ['linear-gradient(140deg,#FFB86B,#FF5672)', 'linear-gradient(140deg,#7FD1FF,#5C7CFF)', 'linear-gradient(140deg,#2EE6A8,#1FB6FF)', 'linear-gradient(140deg,#B48CFF,#6A5CFF)', 'linear-gradient(140deg,#FFC061,#FF8A3D)'] },
  SortableInputList: { values: ['Pizza', 'Tacos', 'Sushi'] },
  Countdown: { to: Date.now() + 3 * 3600e3 + 12 * 60e3 },
  MiniCall: { start: Date.now() - 754000 },
  PollBuilderDialog: { limits: pollLimits },
  WebhookDialog: {
    dialogMode: 'edit',
    webhook: { id: 'wh-ci', name: 'ci_builds', color: 'blue', url: 'https://oc.app/webhook/eypkj-sqjl7-lhksa-5j6vq/155810f3b90cb851aa633fc4aa435482' },
    guideUrl: 'https://github.com/open-chat-labs/open-chat-bots',
    takenNames: ['ci_builds', 'monitoring_alerts'],
    nameMin: 3,
    nameMax: 15,
    onSave: () => wait(500),
    onRegenerate: async () => {
      await wait(500);
      return { url: `https://oc.app/webhook/eypkj-sqjl7-lhksa-5j6vq/${demoSecret()}` };
    },
  },
  PrizeBuilderDialog: {
    tokens: [
      { symbol: 'CHAT', mark: 'C', gradient: 'linear-gradient(140deg,#ff5f9e,#ffb03d)', decimals: 8, bal: 13_233_213_600n, fee: 100_000n, minPer: 10_000_000n, dp: 4 },
      { symbol: 'ICP', mark: '∞', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', decimals: 8, bal: 421_530_000n, fee: 10_000n, minPer: 1_000_000n, dp: 4 },
      { symbol: 'ckBTC', mark: '₿', gradient: 'linear-gradient(140deg,#ffb03d,#f7931a)', decimals: 8, bal: 213_000n, fee: 10n, minPer: 100n, dp: 8 },
      { symbol: 'ckUSDC', mark: '$', gradient: 'linear-gradient(140deg,#2775ca,#1FB6FF)', decimals: 6, bal: 48_500_000n, fee: 10_000n, minPer: 100_000n, dp: 2 },
    ],
  },
  MemeFighterDialog: {
    // the demo "host" takes the meme (and frees its preview URL)
    onAttach: async ({ src }: { src: string }) => {
      await wait(300);
      URL.revokeObjectURL(src);
    },
    // placeholder art: gradient "panels", text boxes in % of the image
    templates: [
      { id: 'distracted', name: 'Distracted', vibes: ['lol'], ar: 1.5, cols: 1, cells: ['linear-gradient(150deg,#d8b48a,#5b7a96)'], boxes: [[12, 60, 34, 22], [46, 40, 26, 18], [73, 46, 25, 28]] },
      { id: 'approve', name: 'Nope / Yep', vibes: ['happy', 'lol'], ar: 1, cols: 2, cells: ['linear-gradient(150deg,#f2b45a,#c2562f)', '#f4f1ea', 'linear-gradient(150deg,#f2b45a,#7a3a1f)', '#f4f1ea'], boxes: [[52, 4, 46, 42], [52, 54, 46, 42]] },
      { id: 'panik', name: 'Panik, kalm, panik', vibes: ['anxiety'], ar: 0.9, cols: 2, cells: ['#f4f1ea', 'linear-gradient(150deg,#e8c3a0,#a87454)', '#f4f1ea', 'linear-gradient(150deg,#e8c3a0,#a87454)', '#f4f1ea', 'linear-gradient(150deg,#e8c3a0,#7d4a2f)'], boxes: [[3, 3, 44, 28], [3, 36, 44, 28], [3, 69, 44, 28]] },
      { id: 'buttons', name: 'Two buttons', vibes: ['anxiety'], ar: 0.8, cols: 1, cells: ['linear-gradient(180deg,#e04646,#f3d36b)'], boxes: [[10, 8, 36, 16], [54, 4, 36, 16], [10, 72, 80, 22]] },
      { id: 'brain', name: 'Expanding brain', vibes: ['fresh', 'lol'], ar: 0.8, cols: 2, cells: ['#f4f1ea', 'linear-gradient(150deg,#6aa7ff,#1b2a6b)', '#f4f1ea', 'linear-gradient(150deg,#8cc8ff,#2b4ab5)', '#f4f1ea', 'linear-gradient(150deg,#b5e0ff,#4a6fd6)', '#f4f1ea', 'linear-gradient(150deg,#ffffff,#7fb2ff)'], boxes: [[3, 2, 45, 21], [3, 27, 45, 21], [3, 52, 45, 21], [3, 77, 45, 21]] },
      { id: 'butterfly', name: 'Is this a…?', vibes: ['fresh'], ar: 1.2, cols: 1, cells: ['linear-gradient(150deg,#86a8c8,#e3c9a0)'], boxes: [[56, 4, 40, 18], [4, 66, 44, 20], [52, 80, 44, 16]] },
      { id: 'mind', name: 'Change my mind', vibes: ['angry'], ar: 1.4, cols: 1, cells: ['linear-gradient(150deg,#9bbf7a,#3d5a2f)'], boxes: [[40, 52, 52, 30]] },
      { id: 'fine', name: 'This is fine', vibes: ['anxiety', 'angry'], ar: 1.6, cols: 1, cells: ['linear-gradient(150deg,#ff9a3d,#8a2b14)'], boxes: [[6, 4, 88, 20], [6, 76, 88, 20]] },
    ],
  },
  AuthDialog: {
    referrers: [
      { name: 'Hamish', handle: 'hamish', grad: 'linear-gradient(140deg,#8B7BFF,#5B3FD9)' },
      { name: 'Ana Ribeiro', handle: 'ana_r', grad: 'linear-gradient(140deg,#5CB8FF,#2F6BFF)' },
      { name: 'Julian', handle: 'julian_jelfs', grad: 'linear-gradient(140deg,#2EE6A8,#1FA6B8)' },
      { name: 'Matt Grogan', handle: 'matt', grad: 'linear-gradient(140deg,#FFC061,#F58A2E)' },
      { name: 'Hannah', handle: 'hannah_k', grad: 'linear-gradient(140deg,#FF8FA8,#E0456A)' },
    ],
    checkUsername: async (name: string) => {
      await wait(300);
      return !['openchat', 'hamish', 'admin', 'julian_jelfs', 'matt'].includes(name);
    },
    onMethod: () => wait(1600),
    onRequestEmailLink: () => wait(600),
    onSignup: () => wait(1200),
    languages: [{ code: 'en', name: 'English' }, { code: 'fr', name: 'Français' }, { code: 'ar', name: 'العربية' }],
    language: 'en',
    onLanguage: () => {},
  },
  NavRail: {
    items: [{ icon: 'messages', label: 'docs.features.navRail.chats', dot: true, count: 3 }, { icon: 'bell', label: 'ui.navRail.notifications' }, { icon: 'wallet', label: 'ui.navRail.wallet' }],
    profileOnline: true,
    pins: [{ id: 'c1', color: 'sunset', name: 'Community 01' }, { id: 'c2', color: 'blue', name: 'Community 02' }, { id: 'c3', color: 'teal', name: 'Community 03', dot: true }, { id: 'c4', color: 'plum', name: 'Community 04' }],
  },
  CallPanel: { people: [{ id: 'u-julian', name: 'julian_jelfs', initial: 'J', grad: 'linear-gradient(140deg,#9BD94B,#4E8F2B)', speaking: true }], onToggleCamera: () => wait(200), onToggleShare: () => wait(200) },
  LeaderboardDialog: {
    initialPeriod: 'september',
    boards: {
      august: {
        label: 'docs.features.leaderboard.august',
        rows: [['SKYE_TERRIER', 64200], ['AKMANNURIYE', 61500], ['KEYTAATGLU', 52800], ['ZARINAZARI', 44100], ['KAY', 38900], ['HAFSAT001', 33200], ['0XCLD', 31800], ['VA867', 29400], ['PIKO_NETWORK', 25600], ['BRITTANY91', 24900]],
        you: { rank: 312, score: 17800 },
      },
      september: {
        label: 'docs.features.leaderboard.september',
        rows: [['AKMANNURIYE', 70800], ['SKYE_TERRIER', 70800], ['ZARINAZARI', 70600], ['KEYTAATGLU', 38400], ['HAFSAT001', 37000], ['KAY', 36800], ['VA867', 36000], ['0XCLD', 34600], ['BRITTANY91', 31500], ['PIKO_NETWORK', 27700]],
        you: { rank: 245, score: 21400 },
      },
      all: {
        label: 'docs.features.leaderboard.allTime',
        rows: [['AKMANNURIYE', 3853800], ['SKYE_TERRIER', 3577200], ['KEYTAATGLU', 2894400], ['ZARINAZARI', 2706900], ['KAY', 2344500], ['0XCLD', 2117700], ['HAFSAT001', 2064600], ['VA867', 1838100], ['BRITTANY91', 1678200], ['PIKO_NETWORK', 1494300]],
        you: { rank: 188, score: 539400 },
      },
    },
  },
  MessageActions: { open: true, point: { x: 240, y: 240 } },
  // copy props whose meta.json demo value is English: pass keys so the docs language switch reaches them
  UpgradeBanner: { text: 'docs.features.upgradeBanner.publicGroups', actionLabel: 'ui.upgradeBanner.upgrade' },
  // design pass 7: the prominent confirmation after a wallet send, with its detail line
  UndoToast: {
    tone: 'success',
    size: 'lg',
    icon: 'check',
    message: 'docs.general.toasts.sent',
    detail: 'docs.general.toasts.confirmed',
    actionLabel: 'docs.general.toasts.view',
    onAction: () => {},
  },
  LeaveGroupDialog: { body: 'ui.leaveGroupDialog.body', onConfirm: () => wait(500) },
  PanelCover: { actions: ['close'], trailActions: ['favourite'] },
  TileButtons: { tiles: ['video', 'mute', 'search'] },
  TypingIndicator: { names: ['Danielle', 'Priya'], colors: ['violet', 'teal'] },
  ComposerBar: { typingNames: ['Danielle', 'Priya'] },
  StatsDonut: {
    slices: [
      { type: 'text', label: 'ui.statsDonut.types.text', count: 1286 },
      { type: 'image', label: 'ui.statsDonut.types.image', count: 56 },
      { type: 'video', label: 'ui.statsDonut.types.video', count: 11 },
      { type: 'audio', label: 'ui.statsDonut.types.audio', count: 3 },
      { type: 'file', label: 'ui.statsDonut.types.file', count: 25 },
      { type: 'poll', label: 'ui.statsDonut.types.poll', count: 12 },
      { type: 'crypto', label: 'ui.statsDonut.types.crypto', count: 3 },
      { type: 'gif', label: 'ui.statsDonut.types.gif', count: 21 },
    ],
    extras: [
      { label: 'docs.features.statsDonut.pollVotes', count: '11' },
      { label: 'docs.features.statsDonut.replies', count: '75' },
      { label: 'docs.features.statsDonut.reactions', count: '462' },
      { label: 'docs.features.statsDonut.deleted', count: '5' },
    ],
  },
  // the export rendered an empty community with no gates by default
  JoinGateDialog: { community: { name: '' }, gates: [], ownerShare: 0.98 },
  ImportToCommunityDialog: {
    communities: [
      { id: 'c-one', name: 'Community One', members: 1234, channels: 10 },
      { id: 'c-two', name: 'Community Two', members: 1234, channels: 10 },
    ],
    onConfirm: () => wait(800),
  },
  PollMessage: { options: [{ label: 'Tuesday evening', votes: 12 }, { label: 'Wednesday lunch', votes: 31 }, { label: 'Thursday evening', votes: 7 }] },
  SegmentedTabs: { labels: ['All', 'Direct', 'Groups', 'Unread'] },
  PrizeMessage: { token: { symbol: 'ICP', mark: '\u221E', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', edge: '#7a2f8f', edge2: '#5c2370' } },
  SwapOffer: {
    give: { amount: '20', symbol: 'ICP', mark: '\u221E', usd: '$1,095.87', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)' },
    get: { amount: '100', symbol: 'CHAT', mark: 'C', usd: '$1,113.35', gradient: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
  },
  // the export's built-in demo data, now passed in
  ProfileDialog: {
    onRequestLinkCode: demoLinkCode,
    joined: demoJoined,
    icHost: 'https://icp-api.io',
    storageIndex: 'rturd-qaaaa-aaaaf-aabaq-cai',
    publicKey: '-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEquEHzJr9605Oy796e4z7LKow46DVNUnDOQWavi86vEhRAAfdbVh/Lgmxfi44LPb6S0wnCRm9kI/XdK1DYw2Eaw==\n-----END PUBLIC KEY-----',
    inviteRewards: [
      { label: 'ui.profileDialog.invite.rewardDiamond', amount: 5000 },
      { label: 'ui.profileDialog.invite.rewardLifetime', amount: 15000 },
    ],
    onSave: () => wait(400),
    checkHandle: async (h: string) => {
      await wait(300);
      return !['admin', 'openchat'].includes(h.toLowerCase());
    },
    // the Profile section's Language row; the flags are the library's, by code
    languages: [
      { code: 'en', name: 'English' },
      { code: 'de', name: 'Deutsch' },
      { code: 'fr', name: 'Français' },
      { code: 'jp', name: '日本' },
      { code: 'ar', name: 'عربي' },
    ],
    language: 'de',
    onLanguage: () => {},
    onLogout: () => wait(800),
    onDeleteAccount: () => wait(1200),
    onClearCache: () => wait(1000),
    onCommunityName: () => wait(300),
    onLinkMethod: async (type: 'passkey' | 'ii') => {
      await wait(900);
      return type === 'passkey'
        ? { type, id: 'k3m9q-demo1-lnk1d-cai', title: 'Passkey on this device', short: 'passkey on this device', used: 'Just linked' }
        : { type, id: '7hq2m-demo2-ne9kd-cai', title: 'Internet Identity', short: 'Internet Identity', used: 'Just linked' };
    },
    // the demo link is "followed" a few seconds after it's sent
    onLinkEmail: async (email: string, onSent: (code: string) => void) => {
      await wait(600);
      onSent('123');
      await wait(4000);
      return { type: 'email' as const, id: email, title: email, short: 'email', used: 'Just linked' };
    },
    onUnlinkMethod: () => wait(400),
    chitEarned: 539400,
    achievementsLeft: 12,
    onlineMinutes: 2942,
    onlineMinutesPrev: 3965,
    reported: 5,
    storageUsedMB: 83.4,
    version: '2.0.2054',
    messageMix: [
      { label: 'Text', count: 1286 },
      { label: 'Images', count: 56 },
      { label: 'Files', count: 25 },
      { label: 'GIFs', count: 21 },
      { label: 'Polls, video, audio & crypto', count: 34 },
    ],
    engagement: [
      { count: '462', label: 'Reactions' },
      { count: '75', label: 'Replies' },
      { count: '11', label: 'Poll votes' },
      { count: '5', label: 'Deleted' },
    ],
    communities: [
      { id: 'c-oc-devs', name: 'OpenChat Devs', color: 'teal' },
      { id: 'c-design', name: 'Design Guild', color: 'violet' },
      { id: 'c-pixel', name: 'Pixel Art Club', color: 'amber' },
      { id: 'c-icp', name: 'ICP Builders', color: 'blue' },
      { id: 'c-crypto', name: 'Crypto Chat', color: 'plum' },
      { id: 'c-owls', name: 'Night Owls', color: 'rose' },
      { id: 'c-runners', name: 'Weekend Runners', color: 'slate' },
    ],
    communityNames: { 'c-design': 'James · Product', 'c-icp': 'jsmith.icp', 'c-owls': 'Jimmy' },
    signinMethods: [
      { type: 'passkey', id: 'l45dg-bz7s…-ob25p-cae', title: 'Passkey in 1Password', short: '1Password passkey', used: 'In use now', current: true },
      { type: 'passkey', id: 'vpzuo-ist3…-aal7i-rqe', title: 'Passkey in 1Password', used: 'Last used 3 weeks ago' },
      { type: 'passkey', id: 'c5qvb-shzm…-3ye3o-7qe', title: 'Passkey in NordPass', used: 'Last used in March' },
      { type: 'ii', id: '62mzz-hssh…-xvcvl-rqe', title: 'Internet Identity', used: 'Last used 2 days ago' },
      { type: 'email', id: 'james.smith@proton.me', title: 'james.smith@proton.me', used: 'Last used in June' },
    ],
  },
};

// ─── General · icons … token avatars ─────────────────────────────────────────────────────────────────

// Demo data for the General group, sections icons … token-avatars (merged into samples.ts later).


export const contextMenuItems: MenuItem[] = [
  { label: 'docs.general.samples.menu.addToFavourites', mask: icon('heart') },
  { label: 'docs.general.samples.menu.muteNotifications', mask: icon('bell-off') },
  { label: 'docs.general.samples.menu.markAsRead', mask: icon('check') },
  { label: 'docs.general.samples.menu.leaveGroup', variant: 'danger', mask: icon('leave') },
];

export const menuDemo: MenuItem[] = [
  { label: 'ui.common.reply', icon: 'reply', shortcut: 'R' },
  { label: 'docs.general.samples.menu.forward', icon: 'forward' },
  { label: 'docs.general.samples.menu.copyText', icon: 'copy', shortcut: '⌘C' },
  { label: 'ui.common.delete', variant: 'danger', icon: 'trash' },
];

export const sortMenu: MenuItem[] = [
  { label: 'docs.general.samples.sort.newestFirst', checkMask: icon('check') },
  { label: 'docs.general.samples.sort.oldestFirst' },
  { label: 'docs.general.samples.sort.mostMembers' },
];

export const contextRows = [
  { title: 'Design Guild', preview: 'Ana: Agreed — scale first, then components.', time: '11:15', kind: 'group', color: 'violet', unreadCount: 4 },
  { title: 'Lucy Linden', preview: 'See you at the meetup!', time: '10:02', kind: 'user', color: 'teal', online: true, verified: true },
  { title: 'announcements', preview: 'v3 ships next week 🎉', time: 'Tue', kind: 'channel', color: 'amber', unreadCount: 12, muted: true },
] as const;

export const pickerTokens: TokenOption[] = [
  { symbol: 'ICP', name: 'Internet Computer', mark: '∞', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)', held: '0.5' },
  { symbol: 'CHAT', name: 'OpenChat', mark: 'C', gradient: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)', held: '132.33' },
  { symbol: 'BTC', name: 'Bitcoin', mark: '₿', gradient: 'linear-gradient(140deg,#F7A63B,#F7931A)', held: '0.0213' },
  { symbol: 'USDT', name: 'Tether', mark: 'T', gradient: 'linear-gradient(140deg,#4BD6A8,#1E9E7E)' },
  { symbol: 'ETH', name: 'Ethereum', mark: 'Ξ', gradient: 'linear-gradient(140deg,#8C9EFF,#5C6BC0)' },
  { symbol: 'GHOST', note: 'Not supported for swaps yet', mark: 'G', gradient: 'linear-gradient(140deg,#B48CFF,#6A5CFF)' },
];

// ─── General · page header … progress timeline ───────────────────────────────────────────────────────

// Demo data for the General group, page-header … progress-timeline (merged into samples.ts later).

export const tokenIcp = { symbol: 'ICP', mark: '∞', gradient: 'linear-gradient(140deg,#ff5f9e,#6a2bff)' };
export const tokenChat = { symbol: 'CHAT', mark: 'C', gradient: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' };
export const tokenBtc = { symbol: 'BTC', mark: '₿', gradient: 'linear-gradient(140deg,#F7A63B,#F7931A)' };

export const transactions = [
  { title: 'Received from Lucy Linden', sub: '10:42 · in The Awesome Group', amount: '+385.60 ICP', fiat: '$2,113.47', kind: 'receive' as const, ...tokenIcp, fresh: true },
  { title: 'Sent to Matt Rivers', sub: 'Yesterday · direct chat', amount: '−12.00 CHAT', fiat: '$0.64', kind: 'send' as const, ...tokenChat },
  { title: 'Swapped CHAT → ICP', sub: 'Mon · ICPSwap', amount: '+2.19 ICP', fiat: '$12.02', kind: 'swap' as const, ...tokenIcp, status: 'docs.general.samples.status.pending', statusTone: 'warning' as const },
  { title: 'Sent to bc1qar0…5mdq', sub: '12 Oct · Bitcoin network', amount: '−0.0012 BTC', fiat: '$74.40', kind: 'send' as const, ...tokenBtc, status: 'docs.general.samples.status.failed', statusTone: 'danger' as const },
];

// people as CSS backgrounds built from theme tokens, so the stack follows mode and accent
export const stackPeople = [
  { grad: 'linear-gradient(140deg, var(--accent-bright), var(--accent))', name: 'Lucy Linden', initial: 'L' },
  { grad: 'linear-gradient(140deg, var(--category-a), var(--status-verified))', name: 'Matt Rivers', initial: 'M' },
  { grad: 'linear-gradient(140deg, var(--category-b), var(--category-a))', name: 'Ana Ferreira', initial: 'A' },
  { grad: 'linear-gradient(140deg, var(--category-c), var(--status-chit))', name: 'Priya Raman', initial: 'P' },
  { grad: 'linear-gradient(140deg, var(--status-online), var(--category-b))', name: 'Sam Okafor', initial: 'S' },
  { grad: 'linear-gradient(140deg, var(--status-warning), var(--accent))', name: 'Nadia Rahman', initial: 'N' },
  { grad: 'linear-gradient(140deg, var(--category-a), var(--accent))', name: 'Otto Lindqvist', initial: 'O' },
];

export const thresholds = [
  { at: 0.5, label: 'docs.general.samples.thresholds.majorityAdoptedWhenVotingEnds' },
  { at: 0.75, label: 'docs.general.samples.thresholds.adoptedImmediately', strong: true },
];

// pass3-swap: the timeline demos are flat steps (approve, swap, withdraw, complete) with a funds line
const tl = 'docs.general.samples.timeline.';
export const timelineRunning = {
  steps: [
    { label: tl + 'approve', state: 'done' as const, meta: '0:03' },
    { label: tl + 'swapChatForIcp', state: 'active' as const, hint: tl + 'swapHint' },
    { label: tl + 'receive', state: 'todo' as const },
    { label: tl + 'complete', state: 'todo' as const },
  ],
  funds: { text: tl + 'fundsAtDex', tone: 'active' as const },
  elapsed: '0:07',
};

export const timelineDone = {
  steps: [
    { label: tl + 'approve', state: 'done' as const, meta: '0:03' },
    { label: tl + 'swapChatForIcp', state: 'done' as const, meta: '0:09' },
    { label: tl + 'receive', state: 'done' as const, meta: '0:12' },
    { label: tl + 'complete', state: 'done' as const },
  ],
  funds: { text: tl + 'fundsDone', tone: 'done' as const },
  elapsed: 'Took 0:24',
};

export const timelineFailed = {
  steps: [
    { label: tl + 'approve', state: 'done' as const, meta: '0:03' },
    { label: tl + 'swapChatForIcp', state: 'failed' as const, error: tl + 'swapRejected' },
    { label: tl + 'receive', state: 'todo' as const },
    { label: tl + 'complete', state: 'todo' as const },
  ],
  funds: { text: tl + 'fundsSafe', tone: 'warn' as const },
  elapsed: '0:11',
};

export const sortableStart = ['Pizza', 'Tacos', 'Sushi'];

// ─── App · chat summaries … wallet blocks ────────────────────────────────────────────────────────────

// Demo data for the App group's first sections (chat summaries … wallet blocks). Colours come from tokens
// (var(--cover-*)) or reuse the gradients already in samples.ts, so nothing new is hard-coded here.

const people = samples.AvatarStack.people as string[];
const swap = samples.SwapOffer as { give: { gradient: string; mark: string }; get: { gradient: string; mark: string } };
const tokens = samples.WalletMain.tokens as { symbol: string; mark: string; grad: string; held: number; price: number }[];

export const chatRowMenu = samples.ChatRow.menuItems as MenuItem[];

export const reactions = [
  { emoji: '👍', count: 4, mine: true },
  { emoji: '🔥', count: 2 },
  { emoji: '😂', count: 1 },
];

export const album = [
  { bg: 'var(--cover-teal)', w: 4, h: 3 },
  { bg: 'var(--cover-violet)', w: 3, h: 4 },
  { bg: 'var(--cover-amber)', w: 1, h: 1 },
  { bg: 'var(--cover-plum)', w: 4, h: 3 },
];
export const wide = [{ bg: 'var(--cover-violet)', w: 16, h: 9 }];
export const upload = [{ bg: 'var(--cover-slate)', w: 4, h: 3 }];

export const icp = { symbol: 'ICP', mark: swap.give.mark, gradient: swap.give.gradient };
export const chat = { symbol: 'CHAT', mark: swap.get.mark, gradient: swap.get.gradient };
export const prizeToken = samples.PrizeMessage.token as { symbol: string; mark?: string; gradient?: string; edge?: string; edge2?: string };
export const swapLegs = { give: samples.SwapOffer.give, get: samples.SwapOffer.get } as {
  give: { amount: string; symbol: string; mark?: string; usd?: string; gradient?: string };
  get: { amount: string; symbol: string; mark?: string; usd?: string; gradient?: string };
};

export const poll = {
  question: 'When should we run the design review?',
  options: [
    { label: 'Tuesday evening', votes: 12, voters: people.slice(0, 3) },
    { label: 'Wednesday lunch', votes: 31, voters: people.slice(1, 5) },
    { label: 'Thursday evening', votes: 7, voters: people.slice(3, 4) },
  ],
};

export const faces = people.slice(0, 4);
export const groupedCalls = [
  { state: 'ended' as const, media: 'video' as const, startedBy: 'Lucy', duration: '12:40', time: '09:12' },
  { state: 'missed' as const, media: 'voice' as const, startedBy: 'Lucy', time: '09:40' },
  { state: 'ended' as const, media: 'voice' as const, startedBy: 'You', duration: '3:05', time: '10:02' },
];

export const mediaTray = {
  type: 'media' as const,
  items: [
    { kind: 'image' as const, bg: 'var(--cover-teal)' },
    { kind: 'image' as const, bg: 'var(--cover-violet)' },
    { kind: 'video' as const, bg: 'var(--cover-amber)', dur: '0:42' },
  ],
};

export const navRail = samples.NavRail as {
  items: { icon: 'messages' | 'bell' | 'wallet'; label?: string; dot?: boolean; count?: number }[];
  pins: { id: string; color: 'sunset' | 'blue' | 'teal' | 'plum'; name?: string; dot?: boolean }[];
};

export const allocation = (() => {
  const values = tokens.map((t) => t.held * t.price);
  const total = values.reduce((a, b) => a + b, 0);
  return tokens.map((t, i) => ({ share: values[i] / total, gradient: t.grad }));
})();
export const walletCoins = tokens.map((t) => ({ symbol: t.symbol, mark: t.mark, gradient: t.grad }));

export const longName = 'Bartholomew Montgomery-Fitzgerald the Third, Keeper of Very Long Display Names';
export const longGroup = 'The International Association of Decentralised Messaging Enthusiasts — Europe, Middle East & Africa chapter';

// ─── App · patterns, call, puzzle, threads, dialogs ──────────────────────────────────────────────────

// Demo data for the App group's pattern / call / puzzle / thread / dialog sections (merged into samples.ts later).


export const headerMenu: MenuItem[] = [
  { label: 'docs.features.menu.communityDetails', mask: icon('info') },
  { label: 'docs.features.menu.muteNotifications', mask: icon('bell-off') },
  { label: 'ui.chatListHeader.leaveCommunity', variant: 'danger', mask: icon('leave') },
];

export const patternRows = [
  { id: 'dm-danielle', title: 'Danielle Moreau', section: 'Pinned', preview: 'Pushed the updated flow', time: '10:42', unreadCount: 3, color: 'violet', online: true, selected: true, userBadges: { diamond: 'lifetime', streak: 812, chit: 262000 } },
  { id: 'g-awesome', title: 'The Awesome Group', kind: 'group', section: 'Pinned', preview: 'Priya: see you at 4', time: '09:18', color: 'teal', typing: true },
  { id: 'g-release', title: 'Release Train', kind: 'group', preview: 'Julian: v2.0.2054 is on prod test', time: '08:02', unreadCount: 12, color: 'amber', muted: true },
  { id: 'dm-marcus', title: 'Marcus Webb', preview: 'Okay mate, that sounds good', previewIcon: 'forward', time: 'Yest', color: 'blue', verified: true },
  { id: 'dm-lucy', title: 'Lucy Linden', preview: 'Voice message · 0:14', time: 'Mon', color: 'plum', liveCall: 'voice' },
  { id: 'ch-announcements', title: '#announcements', kind: 'channel', preview: 'Diamond members get early access', time: 'Sun', color: 'teal' },
] as const;

// People a search found outside the list (ChatListPanel's `people`): the docs' panel filters them by title as it does its rows.
export const patternPeople = [
  { id: 'found:lucia', title: 'Lucia Martins', preview: '@lucia', time: '', color: 'teal' },
  { id: 'found:luca', title: 'Luca Rossi', preview: '@luca_r', time: '', color: 'blue' },
  { id: 'found:marcus2', title: 'Marcus Lund', preview: '@mlund', time: '', color: 'amber' },
  { id: 'found:lumi', title: 'Lumi', preview: 'Answers questions about OpenChat', time: '', color: 'plum' },
  { id: 'found:lux', title: 'Lux Okafor', preview: '@lux', time: '', color: 'violet' },
] as const;

// public groups a search found (the chat list's Groups tab)
export const patternGroups = [
  { id: 'found:group:lunar', title: 'Lunar Lounge', preview: '1,204 members', time: '', kind: 'group', color: 'blue' },
  { id: 'found:group:lute', title: 'Lute & Lyre', preview: '87 members', time: '', kind: 'group', color: 'amber' },
  { id: 'found:group:lumen', title: 'Lumen Photography', preview: '3,512 members', time: '', kind: 'group', color: 'teal' },
  { id: 'found:group:lux', title: 'Lux Builders', preview: '42 members', time: '', kind: 'group', color: 'plum' },
] as const;

export const infoDetails = [
  { label: 'docs.features.info.username', value: '@alice_anderson' },
  { label: 'docs.features.info.memberSince', value: 'Nov 2021' },
];

const day = (time: string, text: string, extra: Record<string, unknown> = {}): GroupMessage => ({ text, time, ...extra }) as GroupMessage;

// Pattern dividers: a short history with date dividers and the unread marker before the newest messages.
export const dividerThread: ({ divider: string; tone: 'accent' | 'neutral' } | MessageGroupItem)[] = [
  { divider: 'Monday', tone: 'neutral' },
  { side: 'received', name: 'Priya Raman', color: 'teal', messages: [day('16:02', 'Did anyone check the staging build?'), day('16:03', 'The chat list jumps when a new message lands')] },
  { side: 'sent', messages: [day('16:10', 'On it — looks like the scroll anchor resets on resize', { status: 'delivered' })] },
  { divider: 'docs.features.divider.yesterday', tone: 'neutral' },
  { side: 'received', name: 'Danielle Moreau', color: 'violet', messages: [day('09:41', 'Fixed in the latest push. Pinning to newest now survives image loads.'), day('09:42', 'Can someone confirm on mobile?', { reactions: [{ emoji: '👍', count: 2 }] })] },
  { side: 'sent', messages: [day('11:20', 'Confirmed on iOS and Android', { status: 'delivered' }), day('11:20', 'Nice work 🎉', { status: 'delivered' })] },
  { divider: 'ui.unreadDivider.unread', tone: 'accent' },
  { side: 'received', name: 'Jonah Weiss', color: 'amber', messages: [day('08:05', 'Morning! Release train leaves at 3'), day('08:06', 'Please get your PRs merged before lunch'), day('08:06', "I'll post the changelog in the thread")] },
];

export const receivedGroup: GroupMessage[] = [
  { text: 'The illustration slot is in — take a look at the spacing on mobile', time: '10:41' },
  { text: 'Agreed, the shorter one reads better', time: '10:41', quoteName: 'You', quoteText: "Let's ship the shorter version of the copy" },
  { text: 'Happy to iterate on the colours', time: '10:42', reactions: [{ emoji: '❤️', count: 3, mine: true }, { emoji: '🔥', count: 1 }] },
];

export const sentGroup: GroupMessage[] = [
  { text: 'Looks great, merging now', time: '10:44', status: 'delivered' },
  { text: 'Forwarding the release note', time: '10:45', status: 'delivered', forwarded: true },
  { text: 'Typo fixed', time: '10:46', status: 'sent', edited: true },
  { text: 'Shipping in 5', time: '10:46', status: 'sending' },
];

export const callPeople = [
  { id: 'u-julian', name: 'julian_jelfs', initial: 'J', grad: 'linear-gradient(140deg,#9BD94B,#4E8F2B)', speaking: true },
  { id: 'u-alice', name: 'alice_anderson', initial: 'A', grad: 'linear-gradient(140deg,#B48CFF,#6A5CFF)', muted: true },
  { id: 'u-priya', name: 'priya_raman', initial: 'P', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
];

export const tiles = [
  { nameLabel: 'alice_anderson', ratio: 4 / 3, box: '4 / 3', w: '280px', grad: 'linear-gradient(140deg,#B48CFF,#6A5CFF)', speaking: true },
  { nameLabel: 'julian_jelfs', ratio: 16 / 9, box: '16 / 9', w: '320px', grad: 'linear-gradient(140deg,#9BD94B,#4E8F2B)', muted: true },
  { nameLabel: 'priya_raman', ratio: 3 / 4, box: '3 / 4', w: '180px', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
];

export const coinSizes = [
  { symbol: 'ICP', mark: '∞', size: 80 },
  { symbol: 'CHAT', mark: 'C', size: 64, gradient: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)', edge: '#1a8f7a', edge2: '#126b5c' },
  { symbol: 'BTC', mark: '₿', size: 48, gradient: 'linear-gradient(140deg,#F7A63B,#F7931A)', edge: '#b8650c', edge2: '#8a4c09' },
  { symbol: 'USDT', mark: 'T', size: 32, gradient: 'linear-gradient(140deg,#4BD6A8,#1E9E7E)', edge: '#167560', edge2: '#0f5747' },
];

export const threadGroups = [
  {
    name: 'The Awesome Group',
    grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)',
    radius: '11px',
    threads: [
      { author: 'Ana Ferreira', grad: 'linear-gradient(140deg,#B48CFF,#6A5CFF)', time: '11:15', text: "Agreed. Let's decide on the scale before anyone touches a component.", count: '6 replies', unread: 2, selected: true },
      { author: 'Priya Raman', grad: 'linear-gradient(140deg,#FFC061,#FF8A3D)', time: '09:02', text: 'Release checklist for v2.0.2054', count: '4 replies' },
    ],
  },
  {
    name: 'Danielle Moreau',
    grad: 'linear-gradient(140deg,#B48CFF,#6A5CFF)',
    radius: '50%',
    threads: [{ author: 'Danielle Moreau', grad: 'linear-gradient(140deg,#B48CFF,#6A5CFF)', time: 'Yest', text: 'Onboarding copy, round two', count: '2 replies', followOnly: true }],
  },
];

export const threadRoot = { author: 'Ana Ferreira', color: 'violet', text: "Agreed. Let's decide on the scale before anyone touches a component.", time: '11:15' };
export const threadReplies: MessageGroupItem[] = [
  { side: 'received', name: 'Jonah Weiss', color: 'amber', messages: [{ text: 'Spacing first, then type?', time: '11:18' }] },
  { side: 'sent', messages: [{ text: 'Yes — 2/4/6/8 up to 32, nothing in between', time: '11:20', status: 'delivered' }] },
  { side: 'received', name: 'Ana Ferreira', color: 'violet', messages: [{ text: "Works for me. I'll draft the tokens", time: '11:24' }] },
];
export const threadFaces = ['linear-gradient(140deg,#B48CFF,#6A5CFF)', 'linear-gradient(140deg,#FFC061,#FF8A3D)', 'linear-gradient(140deg,#2EE6A8,#1FB6FF)'];
// design pass 8: a text bubble's thread link under its reactions, received with faces and new replies, sent with its thread open
export const threadBubbleReceived = {
  side: 'received' as const,
  text: 'Which scale do we start from?',
  time: '09:11',
  reactions: [{ emoji: '👍', count: 3 }, { emoji: '👀', count: 1 }],
  threadCount: 7,
  threadLastAt: '12m ago',
  threadFaces,
  threadNew: 2,
};
export const threadBubbleSent = {
  side: 'sent' as const,
  text: 'Thread open beside the chat',
  time: '09:28',
  reactions: [{ emoji: '👍', count: 1, mine: true }],
  threadCount: 2,
  threadLastAt: '09:40',
  threadFaces: threadFaces.slice(0, 2),
  threadActive: true,
};

export const joinGate = {
  depositAddress,
  ownerShare: 0.98,
  onRecheck: () => wait(700),
  community: { name: 'OpenChat Devs', members: 2481, grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
  gates: [
    { kind: 'pay', symbol: 'CHAT', ledger: '2ouva-viaaa-aaaaq-aaamq-cai', amount: 50 },
    { kind: 'balance', symbol: 'ICP', ledger: 'ryjl3-tyaaa-aaaaa-aaaba-cai', amount: 10 },
    { kind: 'neuron', label: 'docs.features.joinGate.neuron', detail: 'docs.features.joinGate.neuronDetail', confirm: 'docs.features.joinGate.neuronConfirm' },
  ] as const,
  tokens: [
    { symbol: 'CHAT', held: 132.33, mark: 'C', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
    { symbol: 'ICP', held: 0.5, mark: '∞', grad: 'linear-gradient(140deg,#ff5f9e,#6a2bff)' },
  ],
};

// MessageActions takes the bare mask image (it adds the positioning itself)
export const messageActionItems = [
  { label: 'ui.common.reply', mask: 'var(--icon-reply)' },
  { label: 'docs.features.menu.copyText', mask: 'var(--icon-copy)' },
  { label: 'docs.features.menu.forward', mask: 'var(--icon-forward)' },
  { variant: 'separator', label: '' },
  { label: 'ui.common.delete', variant: 'danger', mask: 'var(--icon-trash)' },
] as const;

// ── rewards & games demos (the components get all of this from the host) ──
// the achievements catalogue with the sample account's progress
export const demoAchievements = [
  { id: 'tipAMessage', group: 'messaging', reward: 1000, done: false, band: 'mid' as const, icon: 'coin' },
  { id: 'sendAPrizeMessage', group: 'messaging', reward: 1000, done: false, band: 'mid' as const, icon: 'gift' },
  { id: 'receiveAMessageTip', group: 'messaging', reward: 1000, done: false, band: 'mid' as const, icon: 'coin' },
  { id: 'sendAMemeMessage', group: 'messaging', reward: 500, done: false, band: 'quick' as const, icon: 'image' },
  { id: 'followAThread', group: 'messaging', reward: 500, done: false, band: 'quick' as const, icon: 'chat' },
  { id: 'sendATextMessage', group: 'messaging', reward: 500, done: true },
  { id: 'reactToAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'sendADirectMessage', group: 'messaging', reward: 500, done: true },
  { id: 'receiveADirectMessage', group: 'messaging', reward: 500, done: true },
  { id: 'editAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'deleteAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'forwardAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'sendAnImage', group: 'messaging', reward: 500, done: false, band: 'quick' as const, icon: 'image' },
  { id: 'sendAFile', group: 'messaging', reward: 500, done: true },
  { id: 'sendAPoll', group: 'messaging', reward: 500, done: true },
  { id: 'sendACryptoMessage', group: 'messaging', reward: 1000, done: true },
  { id: 'receiveACryptoMessage', group: 'messaging', reward: 1000, done: true },
  { id: 'sendAVideo', group: 'messaging', reward: 500, done: true },
  { id: 'sendAnAudioMessage', group: 'messaging', reward: 500, done: true },
  { id: 'sendAnAnimatedGif', group: 'messaging', reward: 500, done: true },
  { id: 'quoteReplyToAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'startAReplyInAThread', group: 'messaging', reward: 500, done: true },
  { id: 'sendAReminder', group: 'messaging', reward: 500, done: true },
  { id: 'receiveAReactionOnAMessage', group: 'messaging', reward: 500, done: true },
  { id: 'voteOnAPoll', group: 'messaging', reward: 500, done: true },
  { id: 'updateYourProfileBio', group: 'profile', reward: 500, done: false, band: 'quick' as const, icon: 'user' },
  { id: 'uploadYourProfileAvatar', group: 'profile', reward: 500, done: true },
  { id: 'updateYourDisplayName', group: 'profile', reward: 500, done: true },
  { id: 'upgradeToDiamondMembership', group: 'profile', reward: 5000, done: true },
  { id: 'upgradeToLifetimeDiamondMembership', group: 'profile', reward: 20000, done: true },
  { id: 'acceptASwapOffer', group: 'wallet', reward: 2000, done: false, band: 'mid' as const, icon: 'wallet' },
  { id: 'setAPinNumberOnYourWallet', group: 'wallet', reward: 500, done: true },
  { id: 'swapATokenFromTheWallet', group: 'wallet', reward: 1000, done: true },
  { id: 'sendAP2PSwapOffer', group: 'wallet', reward: 1000, done: true },
  { id: 'joinACommunity', group: 'community', reward: 500, done: true },
  { id: 'joinAGroup', group: 'community', reward: 500, done: true },
  { id: 'joinACall', group: 'community', reward: 500, done: true },
  { id: 'markAChatAsAFavourite', group: 'community', reward: 500, done: true },
  { id: 'pinAChatToTheTopOfTheList', group: 'community', reward: 500, done: true },
  { id: 'setACommunityDisplayName', group: 'community', reward: 500, done: true },
  { id: 'achieveA3DayStreak', group: 'streaks', reward: 500, done: true },
  { id: 'achieveA7DayStreak', group: 'streaks', reward: 1000, done: true },
  { id: 'achieveA14DayStreak', group: 'streaks', reward: 2000, done: true },
  { id: 'achieveA30DayStreak', group: 'streaks', reward: 5000, done: true },
  { id: 'achieveA100DayStreak', group: 'streaks', reward: 10000, done: true },
  { id: 'achieveA365DayStreak', group: 'streaks', reward: 25000, done: true },
  { id: 'referYour1stVerifiedUser', group: 'referrals', reward: 5000, done: false, band: 'big' as const, icon: 'users' },
  { id: 'referYour3rdVerifiedUser', group: 'referrals', reward: 7500, done: false, band: 'big' as const, icon: 'users' },
  { id: 'referYour10thVerifiedUser', group: 'referrals', reward: 10000, done: false, band: 'big' as const, icon: 'users' },
  { id: 'referYour20thVerifiedUser', group: 'referrals', reward: 15000, done: false },
  { id: 'referYour50thVerifiedUser', group: 'referrals', reward: 25000, done: false },
];
// today's Bridges board; the demo "server" knows the solution, the component never does
export const demoPuzzle = {
  id: 'daily-20734',
  number: 20734,
  grid: 7,
  islands: [[0, 0, 3], [3, 0, 3], [6, 0, 3], [0, 2, 4], [2, 2, 4], [5, 2, 1], [2, 4, 3], [4, 4, 4], [6, 4, 4], [0, 6, 3], [4, 6, 4], [6, 6, 2]] as [number, number, number][],
};
const demoSolution: [number, number, number][] = [[0, 1, 2], [1, 2, 1], [0, 3, 1], [2, 8, 2], [3, 4, 2], [4, 5, 1], [4, 6, 1], [6, 7, 2], [7, 8, 1], [7, 10, 1], [3, 9, 1], [9, 10, 2], [10, 11, 1], [8, 11, 1]];
const pairKey = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);
export const puzzleDemo = {
  puzzle: demoPuzzle,
  hintCost: 100,
  hintsAllowed: 3,
  onHint: async ({ bridges }: { bridges: Record<string, number> }) => {
    await wait(300);
    const next = demoSolution.find(([i, j, n]) => (bridges[pairKey(i, j)] || 0) !== n);
    if (!next) throw new Error('nothing to hint');
    return next;
  },
  onSolved: () => wait(400),
};
Object.assign(samples, {
  AchievementsDialog: { achievements: demoAchievements },
  ChitDialog: { claimable: true, achievements: { total: 51, left: 13 }, onClaim: () => wait(500) },
  // streak 57, today still claimable: the run ends yesterday
  ClaimHistoryDialog: {
    streak: 57,
    claimable: true,
    claimHistory: demoClaimHistory(56, ['2026-09-07']),
    events: demoChitEvents,
    today: demoToday,
    joined: demoJoined,
    utcOffsetMinutes: 120,
    insured: 3,
    used: 1,
    onClaim: () => wait(500),
    onInsurance: () => {},
  },
  ClaimCalendar: {
    claimable: true,
    claimHistory: demoClaimHistory(56, ['2026-09-07']),
    events: demoChitEvents,
    today: demoToday,
    joined: demoJoined,
    utcOffsetMinutes: 120,
  },
  StreakInsuranceDialog: { prices: [1, 2, 4, 12, 28, 60, 124], onBuy: () => wait(600) },
  PuzzleDialog: puzzleDemo,
});

// review-groups: GroupPanel names its gate assets
Object.assign(samples.GroupPanel, { gateTokens, gateSystems });

// Pages: the docs stand in for the app's routes ('#' placeholders; the page frames in Features.svelte stop every link,
// these and the pages' own #section links, from navigating), its featured communities and its auth (AuthDialog's demo
// handlers; entering the app is a no-op here). Learn's routing props (page, post, learnPageHref, onNavigate) are set
// where it's rendered.
const pageLinks = { homeHref: '#', exploreHref: '#' };
Object.assign(samples, {
  Landing: {
    ...pageLinks,
    learnPageHref: () => '#',
    communities: [
      { name: 'OpenChat', about: 'News, feature requests and support from the team building it.', members: 62504, color: 'amber' },
      { name: 'Gamers Lounge', about: 'LFG, tournaments and weekly game nights.', members: 44310, color: 'blue' },
      { name: 'DAO Builders Guild', about: 'Governance design, treasury tooling and proposal reviews.', members: 21480, color: 'violet' },
      { name: 'Arte Digital', about: 'Ilustración, 3D y NFTs en el Internet Computer.', members: 5210, color: 'plum' },
    ],
    playStoreHref: '#',
    apkHref: '#',
    proposalsHref: '#',
    termsHref: '#',
    privacyHref: '#',
    auth: samples.AuthDialog,
    onEnterApp: () => {},
  },
  Learn: { ...pageLinks, auth: samples.AuthDialog, onEnterApp: () => {} },
});

// A doc page outside Learn's tabs (its `doc`), as the app's legal pages are: a preamble, numbered clauses with titles
// and clauses of their own, terms and their meanings, bullets
export const learnDocPage: LearnDoc = {
  kicker: 'Legal',
  title: 'Terms and Conditions',
  intro: ['IT IS IMPORTANT YOU READ THESE TERMS CAREFULLY BEFORE USING THE PLATFORM.'],
  sections: [
    {
      id: '1',
      title: 'Section A: General terms',
      blocks: [
        {
          kind: 'clauses',
          items: [
            {
              number: 'A1',
              title: 'Introduction',
              body: [
                {
                  kind: 'clauses',
                  items: [
                    { number: '1.1)', body: [{ kind: 'para', text: 'We operate the **Platform**, which enables you to use our Services.' }] },
                    {
                      number: '1.2)',
                      body: [
                        { kind: 'para', text: 'These Terms apply as follows:' },
                        {
                          kind: 'clauses',
                          items: [
                            { number: '1.2.1)', body: [{ kind: 'para', text: 'Section A: General terms applicable to all Services' }] },
                            { number: '1.2.2)', body: [{ kind: 'para', text: 'Schedule 1: Content Standards' }] },
                          ],
                        },
                      ],
                    },
                    {
                      number: '1.3)',
                      title: 'Interpretation',
                      body: [
                        { kind: 'para', text: 'In these Terms, the following words have the following meanings:' },
                        {
                          kind: 'definitions',
                          items: [
                            { term: '"Channel"', meaning: 'refers to chats within Communities;' },
                            { term: '"Platform"', meaning: 'refers to the platform we provide, available at [https://oc.app](https://oc.app/);' },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: '2',
      title: 'Schedule 1: Content Standards',
      blocks: [
        { kind: 'para', text: 'You may not:' },
        { kind: 'bullets', items: ['threaten to harm another person', 'persistently send spam messages'] },
      ],
    },
  ],
};

// ── Native shell kit (groups/Native.svelte) ──

// the user's photo: the prototype's violet gradient, as an image (a host passes a real photo's URL)
const nativePhoto =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#B48CFF"/><stop offset="1" stop-color="#6A5CFF"/></linearGradient></defs><rect width="26" height="26" fill="url(#g)"/></svg>',
  );

export const nativeTabsNoPhoto: NativeTab[] = [
  { id: 'chats', label: 'docs.native.tabs.chats', icon: 'chat', count: 3 },
  { id: 'communities', label: 'docs.native.tabs.communities', icon: 'community' },
  { id: 'wallet', label: 'docs.native.tabs.wallet', icon: 'wallet' },
  { id: 'activity', label: 'docs.native.tabs.activity', icon: 'bell', dot: true },
  { id: 'you', label: 'docs.native.tabs.you', icon: 'user' },
];
export const nativeTabs: NativeTab[] = nativeTabsNoPhoto.map((t) => (t.id === 'you' ? { ...t, avatarUrl: nativePhoto } : t));
export const nativePeople: { name: string; handle: string; color: 'violet' | 'blue' | 'teal' | 'amber' | 'plum' }[] = [
  { name: 'Lucy Linden', handle: '@lucy', color: 'plum' },
  { name: 'Julian Jelfs', handle: '@julian_jelfs', color: 'blue' },
  { name: 'Matt Grogan', handle: '@matt', color: 'amber' },
  { name: 'Hamish', handle: '@hamish', color: 'teal' },
  { name: 'Priya Raman', handle: '@priya_raman', color: 'violet' },
  { name: 'Otto Lindqvist', handle: '@otto_l', color: 'blue' },
];
export const nativeChats: {
  id: string;
  title: string;
  preview: string;
  time: string;
  kind: 'user' | 'group';
  color: 'violet' | 'blue' | 'teal' | 'amber' | 'plum';
  unreadCount?: number;
  pinned?: boolean;
  online?: boolean;
}[] = [
  { id: 'devs', title: 'OpenChat Devs', preview: 'Matt: The native tab bar is in', time: '10:42', kind: 'group', color: 'violet', unreadCount: 4, pinned: true },
  { id: 'julian', title: 'Julian Jelfs', preview: 'Release is out 🎉', time: '09:58', kind: 'user', color: 'blue', online: true },
  { id: 'awesome', title: 'The Awesome Group', preview: 'Lucy: Which tab bar do we prefer?', time: '09:31', kind: 'group', color: 'teal', unreadCount: 12 },
  { id: 'lucy', title: 'Lucy Linden', preview: 'Menu feels great', time: 'Yesterday', kind: 'user', color: 'plum', online: true },
  { id: 'hamish', title: 'Hamish', preview: 'Backend, mostly.', time: 'Mon', kind: 'user', color: 'amber' },
  { id: 'design', title: 'Design Crit', preview: 'Priya: Icon-only for me', time: 'Sun', kind: 'group', color: 'blue' },
];
export const nativeCommunities: { name: string; members: string; grad: string }[] = [
  { name: 'OpenChat Labs', members: '12.9k members', grad: 'linear-gradient(140deg,#ff5f9e,#6a2bff)' },
  { name: 'Weekend Climbers', members: '3.2k members', grad: 'linear-gradient(140deg,#2EE6A8,#1FB6FF)' },
  { name: 'SNS Launchpad', members: '15.8k members', grad: 'linear-gradient(140deg,#B4C3FF,#5B6FE0)' },
  { name: 'Gamers Lounge', members: '44.3k members', grad: 'linear-gradient(140deg,#ffb03d,#ff4d4d)' },
];
// Appearance's accent swatches: each accent's colour (the host reads them from its theme)
export const nativeAccents: { id: string; label: string; colour: string }[] = [
  { id: 'pink', label: 'docs.native.settings.pink', colour: 'var(--swatch-pink)' },
  { id: 'orange', label: 'docs.native.settings.orange', colour: 'var(--swatch-orange)' },
  { id: 'blue', label: 'docs.native.settings.blue', colour: 'var(--swatch-blue)' },
  { id: 'green', label: 'docs.native.settings.green', colour: 'var(--swatch-green)' },
];
