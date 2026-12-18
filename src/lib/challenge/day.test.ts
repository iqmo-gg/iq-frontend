import { describe, expect, it } from 'vitest';
import { challengeDay, daySeed } from './day';

describe('the challenge day', () => {
  it('turns over at midnight US Eastern in winter', () => {
    expect(challengeDay(new Date('2026-12-18T04:59:00Z'))).toBe('2026-12-17');
    expect(challengeDay(new Date('2026-12-18T05:00:00Z'))).toBe('2026-12-18');
  });

  it('turns over at midnight US Eastern in summer', () => {
    expect(challengeDay(new Date('2026-07-02T03:59:00Z'))).toBe('2026-07-01');
    expect(challengeDay(new Date('2026-07-02T04:00:00Z'))).toBe('2026-07-02');
  });
});

describe('the day seed', () => {
  it('is stable, in range, and differs between games and between days', () => {
    const seed = daySeed('2026-12-17', 'math');
    expect(daySeed('2026-12-17', 'math')).toBe(seed);
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(2 ** 32);
    expect(daySeed('2026-12-17', 'chess')).not.toBe(seed);
    expect(daySeed('2026-12-18', 'math')).not.toBe(seed);
  });
});
