// A user's badges (Diamond, streak, CHIT earned) as UserBadges draws them: which ones show, their colours, fills, ring,
// icon and words (resource keys with their params). Pure, so the rules are tested without mounting anything.

export type DiamondStatus = '' | 'active' | 'lifetime';
export type BadgeKind = 'diamond' | 'streak' | 'chit';

/** A streak year's scheme: one per year to five, the fifth for every year after. */
export interface StreakYear {
  /** Resource key of its name (Amethyst … Prism). */
  name: string;
  /** Its colour as one value (text, a plain fill). */
  solid: string;
  /** Gradient stops, for the years drawn as a gradient. */
  stops: string[] | null;
  /** The gradient drifts (Sunset and up). */
  shimmer: boolean;
  /** A ring drawn inside the disc's edge (Rose and up): a colour, or a gradient. */
  ring: string | null;
  /** A soft glow around it (Sunset and up). */
  glow: string | null;
  /** The chip's hairline where the ring is a gradient. */
  hairline?: string;
}

export const STREAK_YEARS: StreakYear[] = [
  { name: 'ui.userBadges.years.amethyst', solid: '#9C8CFF', stops: null, shimmer: false, ring: null, glow: null },
  { name: 'ui.userBadges.years.rose', solid: '#FF8FC4', stops: ['#FF5FA2', '#9C8CFF'], shimmer: false, ring: '#FF8FC4', glow: null },
  { name: 'ui.userBadges.years.sunset', solid: '#FFB25A', stops: ['#FFC94D', '#FF7A59', '#FF5FA2', '#FF7A59', '#FFC94D'], shimmer: true, ring: '#FFC94D', glow: 'rgba(255,122,89,.55)' },
  { name: 'ui.userBadges.years.aurora', solid: '#5AD8FF', stops: ['#2EE6A8', '#5AD8FF', '#9C8CFF', '#5AD8FF', '#2EE6A8'], shimmer: true, ring: '#5AD8FF', glow: 'rgba(90,216,255,.5)' },
  { name: 'ui.userBadges.years.prism', solid: '#FFFFFF', stops: ['#FFC94D', '#FF5FA2', '#9C8CFF', '#5AD8FF', '#2EE6A8', '#FFC94D'], shimmer: true, ring: 'conic-gradient(from 210deg,#FFC94D,#FF5FA2,#9C8CFF,#5AD8FF,#2EE6A8,#FFC94D)', glow: 'rgba(255,95,162,.6)', hairline: 'rgba(255,95,162,.55)' },
];

/** Streak bands under a year (the outline flame, tinted): the first one reached, from the top. */
export const STREAK_BANDS: [number, string][] = [[100, '#F4F4F8'], [30, '#FF5A4E'], [14, '#FF9F45'], [7, '#F25BFF'], [3, '#2EE6A8']];
const STREAK_STEPS = [3, 7, 14, 30, 100, 365];
/** CHIT-earned bands, from the top: the amount and its short label. */
export const CHIT_BANDS: [number, string][] = [[1_000_000, '1m'], [500_000, '500k'], [250_000, '250k'], [100_000, '100k'], [50_000, '50k'], [25_000, '25k'], [10_000, '10k']];

/** Diamond is ice blue; Lifetime a deeper sapphire, with a line down the middle of its icon. */
export const DIAMOND_ICE = '#8FD6FF';
export const DIAMOND_SAPPHIRE = '#6E8BFF';
const CHIT_INK = 'var(--status-chit)';

/** Whole years in a streak (0 under a year). */
export const streakYears = (days: number) => Math.max(0, Math.floor(days / 365));

/** The scheme for a streak of `years` (1 and up); null under a year. */
export function streakYear(years: number): StreakYear | null {
  return years >= 1 ? STREAK_YEARS[Math.min(years, 5) - 1] : null;
}

/** The icon for a streak: the outline flame under a year, solid with a hollow core to four years, full from five. */
export const streakIcon = (years: number) => (years >= 5 ? 'flame-solid' : years >= 1 ? 'flame-core' : 'flame');

/** The CHIT-earned band's short label ('250k'), or '' under the first band. */
export function chitBand(earned: number): string {
  return CHIT_BANDS.find(([n]) => earned >= n)?.[1] ?? '';
}

export function rgba(hex: string, a: number): string {
  return `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
}

export function gradient(stops: string[], alpha: number | null, shimmer: boolean): string {
  return `linear-gradient(${shimmer ? 110 : 135}deg,${stops.map((c) => (alpha == null ? c : rgba(c, alpha))).join(',')})`;
}

/** A translatable piece of copy: a resource key and its params. */
export interface Copy {
  key: string;
  params?: Record<string, string | number>;
}

export interface UserBadge {
  kind: BadgeKind;
  /** The badge's colour as one value. */
  color: string;
  /** Its glyph and text: a colour or a gradient. */
  ink: string;
  shimmer: boolean;
  ring: string | null;
  glow: string | null;
  hairline: string | null;
  icon: string;
  /** The chip's tint. */
  soft: string;
  /** An opaque version of the tint, for gradient years (overlapping discs mustn't show through). */
  softOpaque: string | null;
  /** The chip's short text ('57', '2y', '250k'); '' for none. */
  short: string;
  /** The chip's long text (size md). */
  long: Copy;
  /** What a screen reader hears. */
  label: Copy;
  /** The popover's eyebrow and title. */
  eyebrow: Copy;
  title: Copy;
  /** Progress to the next band or year, 0 to 1; null when there's none to show (Diamond, the top CHIT band). */
  progress: number | null;
  /** The year's name key, for streaks of a year or more. */
  yearName: string | null;
}

function diamondBadge(status: 'active' | 'lifetime'): UserBadge {
  const life = status === 'lifetime';
  const c = life ? DIAMOND_SAPPHIRE : DIAMOND_ICE;
  return {
    kind: 'diamond', color: c, ink: c, shimmer: false, ring: null, glow: null, hairline: null,
    icon: life ? 'diamond-lifetime' : 'diamond',
    soft: `color-mix(in oklch,${c} 22%,transparent)`, softOpaque: null,
    short: '',
    long: { key: life ? 'ui.userBadges.lifetime' : 'ui.userBadges.diamond' },
    label: { key: life ? 'ui.userBadges.lifetimeMember' : 'ui.userBadges.diamondMember' },
    eyebrow: { key: 'ui.userBadges.diamondEyebrow' },
    title: { key: life ? 'ui.userBadges.lifetimeDiamond' : 'ui.userBadges.diamondMember' },
    progress: null, yearName: null,
  };
}

function chitBadge(earned: number): UserBadge {
  const band = chitBand(earned);
  const steps = CHIT_BANDS.map(([n]) => n).reverse();
  const lo = [...steps].reverse().find((s) => earned >= s) ?? 0;
  const hi = steps.find((s) => s > earned);
  return {
    kind: 'chit', color: CHIT_INK, ink: CHIT_INK, shimmer: false, ring: null, glow: null, hairline: null, icon: 'chit',
    soft: `color-mix(in oklch,${CHIT_INK} 22%,transparent)`, softOpaque: null,
    short: band,
    long: { key: 'ui.userBadges.chitLong', params: { band } },
    label: { key: 'ui.userBadges.chitLabel', params: { band } },
    eyebrow: { key: 'ui.userBadges.chitEyebrow' },
    title: { key: 'ui.userBadges.chitTitle', params: { band } },
    progress: hi ? (earned - lo) / (hi - lo) : null, yearName: null,
  };
}

function streakBadge(days: number): UserBadge {
  const years = streakYears(days);
  const y = streakYear(years);
  if (y) {
    return {
      kind: 'streak', color: y.solid, ink: y.stops ? gradient(y.stops, null, y.shimmer) : y.solid,
      shimmer: y.shimmer, ring: y.ring, glow: y.glow, hairline: y.hairline ?? y.ring, icon: streakIcon(years),
      soft: y.stops ? gradient(y.stops, 0.24, y.shimmer) : `color-mix(in oklch,${y.solid} 22%,transparent)`,
      softOpaque: y.stops ? gradient(y.stops, 0.26, y.shimmer) : null,
      short: `${years}y`,
      long: { key: 'ui.userBadges.streakLong', params: { days } },
      label: { key: 'ui.userBadges.streakYearsLabel', params: { days, years } },
      eyebrow: { key: 'ui.userBadges.streakYearsEyebrow', params: { years } },
      title: { key: 'ui.userBadges.streakLong', params: { days } },
      progress: (days - 365 * years) / 365, yearName: y.name,
    };
  }
  const c = (STREAK_BANDS.find(([n]) => days >= n) ?? STREAK_BANDS[STREAK_BANDS.length - 1])[1];
  const next = STREAK_STEPS.find((s) => s > days) ?? 365;
  const prev = [...STREAK_STEPS].reverse().find((s) => s <= days) ?? 0;
  return {
    kind: 'streak', color: c, ink: c, shimmer: false, ring: null, glow: null, hairline: null, icon: 'flame',
    soft: `color-mix(in oklch,${c} 22%,transparent)`, softOpaque: null,
    short: String(days),
    long: { key: 'ui.userBadges.streakLong', params: { days } },
    label: { key: 'ui.userBadges.streakLabel', params: { days } },
    eyebrow: { key: 'ui.userBadges.streakEyebrow' },
    title: { key: 'ui.userBadges.streakLong', params: { days } },
    progress: (days - prev) / (next - prev), yearName: null,
  };
}

/**
 * The badges a user shows, in order: Diamond (active or lifetime), the streak from 3 days, CHIT earned from the first
 * band (10k). Nothing for a lapsed Diamond, a shorter streak or less CHIT.
 */
export function userBadges(u: { diamond?: DiamondStatus; streak?: number; chit?: number }): UserBadge[] {
  const out: UserBadge[] = [];
  if (u.diamond === 'active' || u.diamond === 'lifetime') out.push(diamondBadge(u.diamond));
  if ((u.streak ?? 0) >= 3) out.push(streakBadge(u.streak!));
  if (chitBand(u.chit ?? 0)) out.push(chitBadge(u.chit!));
  return out;
}

/** A ring's paint as a background layer: a gradient as given, a colour as a flat gradient. */
export const ringPaint = (ring: string) => (ring.includes('gradient') ? ring : `linear-gradient(${ring},${ring})`);

/** The chip's (and popover icon tile's) hairline for a ringed badge. */
export function badgeHairline(b: UserBadge): string {
  if (!b.ring) return 'none';
  const h = b.hairline;
  const line = h && !h.includes('gradient') ? (h.startsWith('rgba') ? h : rgba(h, 0.5)) : 'rgba(255,95,162,.55)';
  return `inset 0 0 0 1px ${line}`;
}

/** One of the five streak-year tiers as Streak years lists it. */
export interface YearTier {
  /** 1 to 5 (five stands for every year after). */
  tier: 1 | 2 | 3 | 4 | 5;
  year: StreakYear;
  earned: boolean;
  /** The tier the streak is in now. */
  current: boolean;
  /** The next tier to reach. */
  next: boolean;
  /** The day it was reached, or will be if the streak carries on. */
  reachedOn: Date;
  /** Days until it's reached (0 or less once earned). */
  daysTo: number;
}

/**
 * A streak's years against the calendar: when each tier was (or will be) reached, counting from the day the streak
 * started (`days` before `today`), and how far through the current year it is.
 */
export function streakTimeline(days: number, today: Date = new Date()) {
  const d = Math.max(0, Math.floor(days));
  const years = streakYears(d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - d);
  const reachOf = (n: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + 365 * n);
  const tiers: YearTier[] = ([1, 2, 3, 4, 5] as const).map((tier) => ({
    tier,
    year: STREAK_YEARS[tier - 1],
    earned: tier <= years,
    current: years >= 1 && tier === Math.min(years, 5),
    next: tier === years + 1,
    reachedOn: reachOf(tier),
    daysTo: 365 * tier - d,
  }));
  return {
    years,
    /** Days to the next year (year 6, 7 … after five). */
    daysToNext: 365 * (years + 1) - d,
    /** The next year's date. */
    nextOn: reachOf(years + 1),
    /** How far through the current year, 0 to 1. */
    progress: (d - 365 * years) / 365,
    tiers,
  };
}

/** A person's badges as the rows, headers and sender names take them (UserBadges' data); null or empty for none. */
export interface BadgeData {
  diamond?: DiamondStatus;
  streak?: number;
  chit?: number;
}
