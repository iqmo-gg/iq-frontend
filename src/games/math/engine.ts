import type { MathAction, MathPuzzle, MathResult, MathState, Snapshot } from '@/lib/contract';
import { type Anchored, round2, secondsSince, wireSeconds } from '@/lib/anchored';
import { answerOf } from './rules';

/**
 * The math rules as pure functions.
 * The browser runs them to react at once, and the stand-in backend in `src/local` runs them to keep score.
 * The real backend has to follow the same rules.
 */

export interface MathRules {
  /** Time allowed per question. */
  questionSeconds: number;
  /** How late an answer or skip may arrive and still count, to allow for a slow connection. */
  graceSeconds: number;
}

/** An answer that arrives up to this late still counts, as the full question time. */
export const LATE_ANSWER_GRACE_SECONDS = 1;

export function mathRulesFor(info: { question_seconds: number }): MathRules {
  return { questionSeconds: info.question_seconds, graceSeconds: LATE_ANSWER_GRACE_SECONDS };
}

export function initialMath(): Snapshot<MathState> {
  return {
    status: 'waiting',
    started_at: null,
    seconds: 0,
    penalty_seconds: 0,
    state: { question: 0, question_elapsed: 0, results: [] },
  };
}

/** Seconds spent on the open question so far. */
export function questionElapsed(live: Anchored<MathState>, now: number): number {
  if (live.snap.status !== 'playing') {
    return live.snap.state.question_elapsed;
  }
  return live.snap.state.question_elapsed + secondsSince(live, now);
}

/** The moment the open question runs out, or null when no question is open. */
export function mathDeadline(rules: MathRules, live: Anchored<MathState>): number | null {
  if (live.snap.status !== 'playing') {
    return null;
  }
  return live.at + (rules.questionSeconds - live.snap.state.question_elapsed) * 1000;
}

/**
 * Closes every question whose time has run out.
 * A question that runs out costs its full time, and the next one starts at that moment.
 * Returns the same object when nothing changed.
 */
export function settleMath(
  puzzle: MathPuzzle,
  rules: MathRules,
  live: Anchored<MathState>,
  now: number,
): Anchored<MathState> {
  let current = live;
  let elapsed = questionElapsed(current, now);
  while (current.snap.status === 'playing' && elapsed >= rules.questionSeconds) {
    elapsed -= rules.questionSeconds;
    const result: MathResult = { seconds: rules.questionSeconds, outcome: 'timed_out' };
    current = closeQuestion(puzzle, current, result, now, elapsed);
  }
  return current;
}

export function applyMath(
  puzzle: MathPuzzle,
  rules: MathRules,
  live: Anchored<MathState>,
  action: MathAction,
  now: number,
): { live: Anchored<MathState>; accepted: boolean } {
  if (live.snap.status !== 'playing') {
    return { live, accepted: false };
  }
  const { question } = live.snap.state;
  const elapsed = questionElapsed(live, now);
  const onTime = elapsed <= rules.questionSeconds + rules.graceSeconds;

  if (action.question === question && onTime) {
    if (action.type === 'skip') {
      const result: MathResult = { seconds: rules.questionSeconds, outcome: 'skipped' };
      return { live: closeQuestion(puzzle, live, result, now, 0), accepted: true };
    }
    const asked = puzzle.questions[question];
    if (asked !== undefined && action.value === answerOf(asked)) {
      const seconds = round2(Math.min(elapsed, rules.questionSeconds));
      const result: MathResult = { seconds, outcome: 'answered' };
      return { live: closeQuestion(puzzle, live, result, now, 0), accepted: true };
    }
  }

  // Either the action is wrong, or time moved on while it was on its way.
  const settled = settleMath(puzzle, rules, live, now);
  const reopened = settled !== live && settled.snap.status === 'playing';
  if (reopened && action.question === settled.snap.state.question) {
    // Earlier questions ran out, and the action is for the one that is open now.
    return applyMath(puzzle, rules, settled, action, now);
  }
  return { live: settled, accepted: false };
}

/** Rounds a snapshot the way it is stored and sent. */
export function wireMath(snap: Snapshot<MathState>): Snapshot<MathState> {
  return {
    ...snap,
    seconds: wireSeconds(snap),
    state: { ...snap.state, question_elapsed: round2(snap.state.question_elapsed) },
  };
}

function closeQuestion(
  puzzle: MathPuzzle,
  live: Anchored<MathState>,
  result: MathResult,
  now: number,
  nextElapsed: number,
): Anchored<MathState> {
  const results = [...live.snap.state.results, result];
  const finished = results.length >= puzzle.questions.length;
  let total = 0;
  for (const closed of results) {
    total += closed.seconds;
  }
  total = round2(total);
  return {
    at: now,
    snap: {
      ...live.snap,
      // The game's time is the sum of its question times, so the game as a whole is never unsolved.
      status: finished ? 'solved' : 'playing',
      seconds: finished ? total : total + nextElapsed,
      state: {
        question: results.length,
        question_elapsed: finished ? 0 : nextElapsed,
        results,
      },
    },
  };
}
