import type { PlayStatus, Snapshot } from './contract';

/**
 * A snapshot plus the moment it was true, in clock milliseconds.
 * Everything time-dependent is worked out from this pair, so a paused timer or a hidden tab can never lose time.
 */
export interface Anchored<S> {
  snap: Snapshot<S>;
  at: number;
}

export function isOver(status: PlayStatus): boolean {
  return status === 'solved' || status === 'unsolved';
}

export function secondsSince(live: Anchored<unknown>, now: number): number {
  return Math.max(0, now - live.at) / 1000;
}

/** Time used so far, penalties included. It stops growing once the game is no longer being played. */
export function secondsUsed(live: Anchored<unknown>, now: number): number {
  if (live.snap.status !== 'playing') {
    return live.snap.seconds;
  }
  return live.snap.seconds + secondsSince(live, now);
}

/** Starts the clock on a waiting game. */
export function begin<S>(initial: Snapshot<S>, now: number): Anchored<S> {
  return {
    at: now,
    snap: { ...initial, status: 'playing', started_at: new Date(now).toISOString() },
  };
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Seconds as they are stored and sent: to a hundredth.
 * A finished time is never below 0.1s, because scoring takes its logarithm.
 */
export function wireSeconds(snap: Snapshot<unknown>): number {
  const rounded = round2(snap.seconds);
  return isOver(snap.status) ? Math.max(0.1, rounded) : rounded;
}
