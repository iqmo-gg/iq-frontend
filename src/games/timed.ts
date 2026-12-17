import { type Anchored, secondsUsed } from '@/lib/anchored';

/**
 * Rules shared by the games with one clock and one limit (chess and Hanoi).
 * Penalties are part of `seconds`, so they count towards the limit.
 */

/** Closes the game as unsolved once its time is used up. An unsolved game counts as the full limit. */
export function settleTimed<S>(limitSeconds: number, live: Anchored<S>, now: number): Anchored<S> {
  if (live.snap.status !== 'playing' || secondsUsed(live, now) < limitSeconds) {
    return live;
  }
  return unsolved(limitSeconds, live, now);
}

export function unsolved<S>(limitSeconds: number, live: Anchored<S>, now: number): Anchored<S> {
  return { at: now, snap: { ...live.snap, status: 'unsolved', seconds: limitSeconds } };
}

/** The moment the time runs out if nothing else happens, or null when the clock is not running. */
export function timedDeadline(limitSeconds: number, live: Anchored<unknown>): number | null {
  if (live.snap.status !== 'playing') {
    return null;
  }
  return live.at + (limitSeconds - live.snap.seconds) * 1000;
}
