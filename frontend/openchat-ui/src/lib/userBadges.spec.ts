import { describe, expect, test } from 'vitest';
import { chitBand, streakIcon, streakTimeline, streakYear, userBadges } from './userBadges';

describe('userBadges', () => {
  test('shows Diamond, a streak from 3 days and CHIT earned from 10k, in that order', () => {
    expect(userBadges({ diamond: 'active', streak: 57, chit: 262_000 }).map((b) => b.kind)).toEqual(['diamond', 'streak', 'chit']);
    expect(userBadges({ diamond: '', streak: 2, chit: 9_999 })).toEqual([]);
    expect(userBadges({ streak: 3 }).map((b) => b.kind)).toEqual(['streak']);
  });

  test('Lifetime Diamond has its own icon and sapphire colour', () => {
    const [active] = userBadges({ diamond: 'active' });
    const [life] = userBadges({ diamond: 'lifetime' });
    expect(active.icon).toBe('diamond');
    expect(life.icon).toBe('diamond-lifetime');
    expect(life.color).not.toBe(active.color);
    expect(life.label.key).toBe('ui.userBadges.lifetimeMember');
  });

  test('CHIT earned shows its band, and progress to the next one', () => {
    expect(chitBand(9_999)).toBe('');
    expect(chitBand(262_000)).toBe('250k');
    expect(chitBand(5_000_000)).toBe('1m');
    const [b] = userBadges({ chit: 375_000 });
    expect(b.short).toBe('250k');
    expect(b.progress).toBeCloseTo(0.5);
    expect(userBadges({ chit: 1_000_000 })[0].progress).toBeNull();
  });

  test('a streak under a year: the outline flame in its band colour, progress to the next milestone', () => {
    const [b] = userBadges({ streak: 57 });
    expect(b.icon).toBe('flame');
    expect(b.short).toBe('57');
    expect(b.yearName).toBeNull();
    expect(b.progress).toBeCloseTo((57 - 30) / (100 - 30));
  });

  test('a streak of a year or more: the year scheme, its flame, and progress through the year', () => {
    const [b] = userBadges({ streak: 812 });
    expect(b.short).toBe('2y');
    expect(b.yearName).toBe('ui.userBadges.years.rose');
    expect(b.icon).toBe('flame-core');
    expect(b.ring).toBe('#FF8FC4');
    expect(b.progress).toBeCloseTo((812 - 730) / 365);
    expect(streakIcon(5)).toBe('flame-solid');
    expect(streakYear(9)?.name).toBe('ui.userBadges.years.prism');
    expect(streakYear(0)).toBeNull();
  });
});

describe('streakTimeline', () => {
  const today = new Date(2026, 11, 17);

  test('dates each tier from the day the streak started', () => {
    const tl = streakTimeline(812, today);
    expect(tl.years).toBe(2);
    expect(tl.daysToNext).toBe(1095 - 812);
    expect(tl.tiers.map((t) => [t.earned, t.current, t.next])).toEqual([
      [true, false, false],
      [true, true, false],
      [false, false, true],
      [false, false, false],
      [false, false, false],
    ]);
    const start = new Date(2026, 11, 17 - 812);
    expect(tl.tiers[0].reachedOn).toEqual(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 365));
  });

  test('under a year nothing is earned; from five years Prism stays current', () => {
    expect(streakTimeline(40, today).tiers.some((t) => t.earned)).toBe(false);
    const tl = streakTimeline(2000, today);
    expect(tl.years).toBe(5);
    expect(tl.tiers[4].current).toBe(true);
    expect(tl.tiers.every((t) => !t.next)).toBe(true);
  });
});
