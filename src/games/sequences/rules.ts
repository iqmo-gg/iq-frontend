import { type Anchored, secondsUsed, wireSeconds } from '@/lib/anchored';
import type { LocalGame } from '@/lib/game';
import { type Rng, pick, randomInt, shuffled } from '@/lib/random';
import { settleTimed } from '@/lib/timed';
import type {
  Sequence,
  SequenceResult,
  SequencesAction,
  SequencesPuzzle,
  SequencesState,
} from './types';

export const LIMIT_SECONDS = 120;
export const SKIP_SECONDS = 15;
const MAX_TERM = 999;

/** Evaluate every matching pattern independently, including any constant positive gap growth. */
export function possibleAnswers([a, b, c, d]: Sequence): ReadonlySet<number> {
  const firstGap = b - a;
  const secondGap = c - b;
  const thirdGap = d - c;
  const growth = secondGap - firstGap;
  const answers = new Set<number>();

  if (firstGap === secondGap && secondGap === thirdGap) {
    answers.add(d + thirdGap);
  }
  if (a * c === b * b && b * d === c * c) {
    answers.add((d * b) / a);
  }
  if (growth > 0 && thirdGap - secondGap === growth) {
    answers.add(d + thirdGap + growth);
  }
  if (firstGap === thirdGap && firstGap !== secondGap) {
    answers.add(d + secondGap);
  }
  if (a + b === c && b + c === d) {
    answers.add(c + d);
  }
  return answers;
}

function isTerm(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_TERM;
}

function uniqueAnswer(sequence: Sequence): number | undefined {
  const answers = possibleAnswers(sequence);
  const [answer] = answers;
  return answers.size === 1 && isTerm(answer) ? answer : undefined;
}

/** Pick from a bounded set of generated candidates, so generation always terminates. */
function chooseSequence(
  rng: Rng,
  min: number,
  max: number,
  generate: (parameter: number) => Sequence,
): Sequence {
  const eligible: Sequence[] = [];
  for (let parameter = min; parameter <= max; parameter++) {
    const sequence = generate(parameter);
    if (sequence.every(isTerm) && uniqueAnswer(sequence) !== undefined) {
      eligible.push(sequence);
    }
  }
  return pick(rng, eligible);
}

export function makePuzzle(rng: Rng): SequencesPuzzle {
  const step = randomInt(rng, 2, 24);
  const addition = chooseSequence(rng, 2, 70, (start) => [
    start,
    start + step,
    start + 2 * step,
    start + 3 * step,
  ]);

  const factor = randomInt(rng, 2, 4);
  const multiplication = chooseSequence(rng, 2, 24, (start) => [
    start,
    start * factor,
    start * factor ** 2,
    start * factor ** 3,
  ]);

  const gap = randomInt(rng, 1, 18);
  const growing = chooseSequence(rng, 1, 60, (start) => [
    start,
    start + gap,
    start + 2 * gap + 1,
    start + 3 * gap + 3,
  ]);

  const up = randomInt(rng, 3, 23);
  const down = randomInt(rng, 2, 12);
  const alternating = chooseSequence(rng, 20, 75, (start) => [
    start,
    start + up,
    start + up - down,
    start + 2 * up - down,
  ]);

  const first = randomInt(rng, 3, 45);
  const previousTwo = chooseSequence(rng, first + 1, first + 24, (second) => [
    first,
    second,
    first + second,
    first + 2 * second,
  ]);

  return {
    sequences: shuffled(rng, [addition, multiplication, growing, alternating, previousTwo]),
  };
}

/** The generator and the referee use the same check to find the unique answer. */
export function answerOf(sequence: Sequence): number {
  const answer = uniqueAnswer(sequence);
  if (answer === undefined) {
    throw new Error('Expected a sequence with one valid next term.');
  }
  return answer;
}

export function settleSequences(
  live: Anchored<SequencesState>,
  now: number,
): Anchored<SequencesState> {
  return settleTimed(LIMIT_SECONDS, live, now);
}

export function applySequences(
  puzzle: SequencesPuzzle,
  before: Anchored<SequencesState>,
  action: SequencesAction,
  now: number,
): { live: Anchored<SequencesState>; accepted: boolean } {
  const live = settleSequences(before, now);
  const { snap } = live;
  const index = snap.state.results.length;
  const current = puzzle.sequences[index];
  if (snap.status !== 'playing' || action.index !== index || current === undefined) {
    return { live, accepted: false };
  }
  // Like Math, correcting a mistyped answer only costs the time spent typing.
  if (action.type === 'answer' && action.value !== answerOf(current)) {
    return { live, accepted: false };
  }

  const results: SequenceResult[] = [
    ...snap.state.results,
    action.type === 'skip' ? 'skipped' : 'answered',
  ];
  const finished = results.length === puzzle.sequences.length;
  const penalty = action.type === 'skip' ? SKIP_SECONDS : 0;
  const seconds = secondsUsed(live, now) + penalty;
  const next: Anchored<SequencesState> = {
    at: now,
    snap: {
      ...snap,
      status: finished && seconds < LIMIT_SECONDS ? 'solved' : 'playing',
      seconds,
      penalty_seconds: snap.penalty_seconds + penalty,
      state: { results },
    },
  };
  return { live: settleSequences(next, now), accepted: true };
}

export function createSequencesGame(
  rng: Rng,
): LocalGame<SequencesPuzzle, SequencesState, SequencesAction> {
  const puzzle = makePuzzle(rng);

  return {
    puzzle,
    // Around 9s per pattern gives the same 45s baseline as Math. Spotting a rule
    // should vary more than arithmetic (0.35), but less than Chess (0.90).
    estimate: { seconds: 45, spread: 0.65 },
    initial: {
      status: 'waiting',
      started_at: null,
      seconds: 0,
      penalty_seconds: 0,
      state: { results: [] },
    },
    settle: settleSequences,
    apply: (live, action, now) => applySequences(puzzle, live, action, now),
    view: (live, now) => {
      const snap = { ...live.snap, seconds: secondsUsed(live, now) };
      return { ...snap, seconds: wireSeconds(snap) };
    },
  };
}
