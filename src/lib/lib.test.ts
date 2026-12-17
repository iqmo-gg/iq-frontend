import { describe, expect, it } from 'vitest';
import { begin, isOver, round2, secondsSince, secondsUsed, wireSeconds } from './anchored';
import type { Snapshot } from './contract';
import { formatClock, formatCountdown, formatLimit, formatResult } from './format';
import { pick, randomInt, seededRng, shuffled } from './random';

const snapshot = (overrides: Partial<Snapshot<null>> = {}): Snapshot<null> => ({
  status: 'playing',
  started_at: null,
  seconds: 0,
  penalty_seconds: 0,
  state: null,
  ...overrides,
});

describe('formatting', () => {
  it('shows a running clock in tenths and never ahead of the real time', () => {
    expect(formatClock(0)).toBe('0:00.0');
    expect(formatClock(0.09)).toBe('0:00.0');
    expect(formatClock(9.99)).toBe('0:09.9');
    expect(formatClock(31.45)).toBe('0:31.4');
    expect(formatClock(59.99)).toBe('0:59.9');
    expect(formatClock(60)).toBe('1:00.0');
    expect(formatClock(119.99)).toBe('1:59.9');
    expect(formatClock(120)).toBe('2:00.0');
    expect(formatClock(-3)).toBe('0:00.0');
  });

  it('survives values that are a hair off because of floating point', () => {
    // 0.1 + 0.2 is 0.30000000000000004, and 0.7 * 3 is 2.0999999999999996.
    expect(formatClock(0.1 + 0.2)).toBe('0:00.3');
    expect(formatClock(0.7 * 3)).toBe('0:02.1');
    expect(formatCountdown(0.1 + 0.2)).toBe('0.3');
  });

  it('shows time left rounded up, so zero means zero', () => {
    expect(formatCountdown(15)).toBe('15.0');
    expect(formatCountdown(14.91)).toBe('15.0');
    expect(formatCountdown(14.9)).toBe('14.9');
    expect(formatCountdown(0.01)).toBe('0.1');
    expect(formatCountdown(0)).toBe('0.0');
    expect(formatCountdown(-1)).toBe('0.0');
  });

  it('shows a final time to the hundredth', () => {
    expect(formatResult(0.1)).toBe('0.10s');
    expect(formatResult(44.25)).toBe('44.25s');
    expect(formatResult(59.994)).toBe('59.99s');
    expect(formatResult(59.996)).toBe('1:00.00');
    expect(formatResult(94.2)).toBe('1:34.20');
    expect(formatResult(120)).toBe('2:00.00');
    expect(formatResult(150)).toBe('2:30.00');
  });

  it('shows limits as people say them', () => {
    expect(formatLimit(15)).toBe('15s');
    expect(formatLimit(120)).toBe('2:00');
    expect(formatLimit(150)).toBe('2:30');
  });
});

describe('seeded random numbers', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const first = seededRng(123);
    const second = seededRng(123);
    const other = seededRng(124);
    const a = [first(), first(), first()];
    expect([second(), second(), second()]).toEqual(a);
    expect([other(), other(), other()]).not.toEqual(a);
  });

  it('stays inside its range and reaches both ends', () => {
    const rng = seededRng(9);
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const value = rng();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
      seen.add(randomInt(rng, 2, 12));
    }
    expect([...seen].sort((x, y) => x - y)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('spreads its picks roughly evenly', () => {
    const rng = seededRng(77);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 8000; i++) {
      const index = randomInt(rng, 0, 3);
      counts[index] = (counts[index] ?? 0) + 1;
    }
    for (const count of counts) {
      expect(count).toBeGreaterThan(1800);
      expect(count).toBeLessThan(2200);
    }
  });

  it('picks from a list and refuses an empty one', () => {
    const rng = seededRng(5);
    expect(['a', 'b', 'c']).toContain(pick(rng, ['a', 'b', 'c']));
    expect(pick(rng, ['only'])).toBe('only');
    expect(() => pick(rng, [])).toThrow();
  });

  it('shuffles without losing, adding or changing the original', () => {
    const original = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const copy = [...original];
    const result = shuffled(seededRng(3), original);
    expect(original).toEqual(copy);
    expect([...result].sort((x, y) => x - y)).toEqual(copy);
    expect(result).not.toEqual(copy);
    expect(shuffled(seededRng(3), original)).toEqual(result);
  });
});

describe('time on a snapshot', () => {
  it('knows which statuses are final', () => {
    expect(isOver('waiting')).toBe(false);
    expect(isOver('playing')).toBe(false);
    expect(isOver('solved')).toBe(true);
    expect(isOver('unsolved')).toBe(true);
  });

  it('keeps counting only while the game is being played', () => {
    const playing = { snap: snapshot({ seconds: 10 }), at: 5000 };
    expect(secondsSince(playing, 7500)).toBe(2.5);
    expect(secondsUsed(playing, 7500)).toBe(12.5);
    // A clock that jumps backwards never takes time away.
    expect(secondsUsed(playing, 1000)).toBe(10);
    const over = { snap: snapshot({ status: 'solved', seconds: 10 }), at: 5000 };
    expect(secondsUsed(over, 99_000)).toBe(10);
    const waiting = { snap: snapshot({ status: 'waiting' }), at: 5000 };
    expect(secondsUsed(waiting, 99_000)).toBe(0);
  });

  it('starts the clock with a UTC timestamp', () => {
    const live = begin(snapshot({ status: 'waiting' }), Date.UTC(2026, 11, 17, 15, 4, 5));
    expect(live.snap.status).toBe('playing');
    expect(live.snap.started_at).toBe('2026-12-17T15:04:05.000Z');
    expect(live.at).toBe(Date.UTC(2026, 11, 17, 15, 4, 5));
  });

  it('rounds to a hundredth and keeps a finished time at 0.1s or more', () => {
    expect(round2(1.005)).toBe(1);
    expect(round2(1.234)).toBe(1.23);
    expect(round2(1.235)).toBe(1.24);
    expect(wireSeconds(snapshot({ seconds: 0.004 }))).toBe(0);
    expect(wireSeconds(snapshot({ seconds: 31.456 }))).toBe(31.46);
    expect(wireSeconds(snapshot({ status: 'solved', seconds: 0.004 }))).toBe(0.1);
    expect(wireSeconds(snapshot({ status: 'unsolved', seconds: 120 }))).toBe(120);
  });
});
