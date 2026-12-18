import { secondsUsed, wireSeconds } from '@/lib/anchored';
import type { LocalGame } from '@/lib/game';
import { type Rng, randomInt } from '@/lib/random';
import { settleTimed, unsolved } from '@/lib/timed';
import type { TemplateAction, TemplatePuzzle, TemplateState } from './types';

export const LIMIT_SECONDS = 30;
export const WRONG_ANSWER_SECONDS = 5;

/** Makes one puzzle. Use only `rng` for chance, so the same seed gives the same puzzle. */
export function makePuzzle(rng: Rng): TemplatePuzzle {
  return { number: randomInt(rng, 11, 99) };
}

/** One play of the game: its puzzle, and how every action is judged. */
export function createTemplateGame(
  rng: Rng,
): LocalGame<TemplatePuzzle, TemplateState, TemplateAction> {
  const puzzle = makePuzzle(rng);
  return {
    puzzle,
    // A guess at an average player's time, and how far apart times are (0.35 close, 0.9 far).
    estimate: { seconds: 8, spread: 0.5 },
    initial: {
      status: 'waiting',
      started_at: null,
      seconds: 0,
      penalty_seconds: 0,
      state: { wrong_answers: 0 },
    },
    // Ends the game when its time is used up.
    settle: (live, now) => settleTimed(LIMIT_SECONDS, live, now),
    apply: (before, action, now) => {
      const live = settleTimed(LIMIT_SECONDS, before, now);
      if (live.snap.status !== 'playing') {
        return { live, accepted: false };
      }
      if (action.type === 'skip') {
        return { live: unsolved(LIMIT_SECONDS, live, now), accepted: true };
      }

      const { snap } = live;
      const seconds = secondsUsed(live, now);
      if (action.value === puzzle.number * 2) {
        return { live: { at: now, snap: { ...snap, status: 'solved', seconds } }, accepted: true };
      }

      // A mistake adds seconds, and those count towards the limit.
      const penalised = {
        at: now,
        snap: {
          ...snap,
          seconds: seconds + WRONG_ANSWER_SECONDS,
          penalty_seconds: snap.penalty_seconds + WRONG_ANSWER_SECONDS,
          state: { wrong_answers: snap.state.wrong_answers + 1 },
        },
      };
      return { live: settleTimed(LIMIT_SECONDS, penalised, now), accepted: false };
    },
    // The time as it is shown and stored, to a hundredth of a second.
    view: (live, now) => {
      const snap = { ...live.snap, seconds: secondsUsed(live, now) };
      return { ...snap, seconds: wireSeconds(snap) };
    },
  };
}
