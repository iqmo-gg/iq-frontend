import { isDay } from './challenge/day';

/** Settings for one play of a game. */
export interface LocalOptions {
  /** The same seed always gives the same puzzle. */
  seed: number;
  /** Pretend network delay for a request and its reply together. 0 means none. */
  latencyMs: number;
}

/**
 * Reads the testing switches from the page address.
 * `?seed=7` fixes the puzzles, and each "Play again" moves on to the next seed.
 * `?latency=200` delays every reply, to see how the screens cope with a slow connection.
 */
export function readLocalOptions(search: string, run: number): LocalOptions {
  const params = new URLSearchParams(search);
  const seed = wholeNumber(params.get('seed'));
  return {
    seed: seed === null ? Math.floor(Math.random() * 0x100000000) : seed + run,
    latencyMs: readLatency(params),
  };
}

/** Settings for a visit to the challenge. */
export interface ChallengeOptions {
  /** The day to play instead of today. */
  day: string | null;
  /** Forget this day's attempt in the browser first. */
  reset: boolean;
  /** The first game's seed, and each later game adds one. Null uses the day's own puzzles. */
  seed: number | null;
  latencyMs: number;
}

/**
 * Reads the challenge's testing switches from the page address.
 * `?day=2026-12-01` plays that day, and `?reset=1` forgets its attempt.
 * `?seed=7` and `?latency=200` work as they do for a single game.
 */
export function readChallengeOptions(search: string): ChallengeOptions {
  const params = new URLSearchParams(search);
  const day = params.get('day');
  return {
    day: day !== null && isDay(day) ? day : null,
    reset: params.get('reset') === '1',
    seed: wholeNumber(params.get('seed')),
    latencyMs: readLatency(params),
  };
}

function readLatency(params: URLSearchParams): number {
  return Math.min(wholeNumber(params.get('latency')) ?? 0, 5000);
}

function wholeNumber(text: string | null): number | null {
  if (text === null || !/^\d{1,9}$/.test(text)) {
    return null;
  }
  return Number(text);
}
