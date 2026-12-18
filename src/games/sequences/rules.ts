import { type Anchored, secondsUsed, wireSeconds } from '@/lib/anchored';
import type { LocalGame } from '@/lib/game';
import { type Rng, pick, shuffled } from '@/lib/random';
import { settleTimed } from '@/lib/timed';
import type {
  Sequence,
  SequenceResult,
  SequencesAction,
  SequencesPuzzle,
  SequencesState,
} from './types';

export const LIMIT_SECONDS = 120;
export const SEQUENCE_COUNT = 5;
/** A skip costs its sequence's share of the limit, so skipping everything costs the whole limit. */
export const SKIP_SECONDS = LIMIT_SECONDS / SEQUENCE_COUNT;
const MAX_TERM = 999;

/** Evaluate every matching pattern independently, including any constant positive gap growth. */
export function possibleAnswers([a, b, c, d, e]: Sequence): ReadonlySet<number> {
  const gaps = [b - a, c - b, d - c, e - d] as const;
  const [first, second, third, fourth] = gaps;
  const growth = second - first;
  const answers = new Set<number>();

  if (first === second && second === third && third === fourth) {
    answers.add(e + fourth);
  }
  if (a * c === b * b && b * d === c * c && c * e === d * d) {
    answers.add((e * e) / d);
  }
  if (growth > 0 && third - second === growth && fourth - third === growth) {
    answers.add(e + fourth + growth);
  }
  if (first === third && second === fourth && first !== second) {
    answers.add(e + first);
  }
  if (a + b === c && b + c === d && c + d === e) {
    answers.add(d + e);
  }
  return answers;
}

function isTerm(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_TERM;
}

/**
 * The one answer of a sequence a player can fairly be asked about, or undefined.
 * Every number shown and the answer are whole numbers from 1 to 999, no number repeats,
 * and the kinds of sequence agree on exactly one answer.
 */
function uniqueAnswer(sequence: Sequence): number | undefined {
  if (!sequence.every(isTerm) || new Set(sequence).size !== sequence.length) {
    return undefined;
  }
  const answers = possibleAnswers(sequence);
  const [answer] = answers;
  return answers.size === 1 && answer !== undefined && isTerm(answer) ? answer : undefined;
}

/** Every whole number from `min` to `max`. */
function range(min: number, max: number): number[] {
  const values: number[] = [];
  for (let value = min; value <= max; value++) {
    values.push(value);
  }
  return values;
}

/** The kinds of sequence, each as every candidate it can make. */
const KINDS: (() => Sequence[])[] = [
  // Adding the same number.
  () =>
    range(2, 24).flatMap((step) =>
      range(2, 70).map((s): Sequence => [s, s + step, s + 2 * step, s + 3 * step, s + 4 * step]),
    ),
  // Multiplying by the same number. Few fit under the limit, so every start counts.
  () =>
    range(2, 4).flatMap((factor) =>
      range(1, MAX_TERM).map((s): Sequence => [
        s,
        s * factor,
        s * factor ** 2,
        s * factor ** 3,
        s * factor ** 4,
      ]),
    ),
  // Growing steps: each gap is one more than the last.
  () =>
    range(1, 18).flatMap((gap) =>
      range(1, 60).map((s): Sequence => [
        s,
        s + gap,
        s + 2 * gap + 1,
        s + 3 * gap + 3,
        s + 4 * gap + 6,
      ]),
    ),
  // Alternating steps: up, then down, in turn.
  () =>
    range(3, 23).flatMap((up) =>
      range(2, 12).flatMap((down) =>
        range(20, 75).map((s): Sequence => [
          s,
          s + up,
          s + up - down,
          s + 2 * up - down,
          s + 2 * up - 2 * down,
        ]),
      ),
    ),
  // Adding the previous two.
  () =>
    range(3, 45).flatMap((first) =>
      range(first + 1, first + 24).map((second): Sequence => [
        first,
        second,
        first + second,
        first + 2 * second,
        2 * first + 3 * second,
      ]),
    ),
];

let usableKinds: Sequence[][] | null = null;

/**
 * Every sequence of each kind that a player can fairly be asked about.
 * They do not depend on the seed, so they are worked out once.
 */
export function usableSequences(): readonly (readonly Sequence[])[] {
  if (usableKinds === null) {
    usableKinds = KINDS.map((kind) =>
      kind().filter((sequence) => uniqueAnswer(sequence) !== undefined),
    );
  }
  return usableKinds;
}

/** Five sequences, one of each kind, in a random order. */
export function makePuzzle(rng: Rng): SequencesPuzzle {
  const chosen = usableSequences().map((kind) => pick(rng, kind));
  return { sequences: shuffled(rng, chosen) };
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
