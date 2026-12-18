import { type Anchored, secondsUsed, wireSeconds } from '@/lib/anchored';
import type { Snapshot } from '@/lib/contract';
import { type Rng, pick } from '@/lib/random';
import type { LocalGame } from '@/lib/referee';
import { settleTimed, unsolved } from '@/lib/timed';
import samples from './samples.json';
import type { ChessAction, ChessPuzzle, ChessState } from './types';

/**
 * A chess puzzle as the backend stores it, following the `puzzles` collection in docs/spec.md.
 * `solution` alternates the player's moves and the opponent's replies, in UCI notation.
 */
export interface ChessRecord {
  _id: string;
  game: 'chess';
  rating: number;
  /** The position the player sees. */
  fen: string;
  player: 'white' | 'black';
  mate_in: number;
  solution: string[];
  /** Every move that gives checkmate on the last turn. Any of them solves the puzzle. */
  accepted_final_moves: string[];
  source: string;
}

/**
 * 18 puzzles from the Lichess puzzle database (CC0), rated 721 to 1165.
 * `samples.test.ts` checks every one of them against the rules of chess.
 */
export const CHESS_SAMPLES = samples as ChessRecord[];

export interface ChessRules {
  limitSeconds: number;
  wrongMovePenaltySeconds: number;
}

export const CHESS_RULES: ChessRules = { limitSeconds: 120, wrongMovePenaltySeconds: 10 };

export function initialChess(): Snapshot<ChessState> {
  return {
    status: 'waiting',
    started_at: null,
    seconds: 0,
    penalty_seconds: 0,
    state: { moves: [], wrong_moves: 0 },
  };
}

/**
 * Judges one action.
 * The browser only offers legal moves, so any move that does not match the solution counts as wrong.
 */
export function applyChess(
  record: ChessRecord,
  rules: ChessRules,
  live: Anchored<ChessState>,
  action: ChessAction,
  now: number,
): { live: Anchored<ChessState>; accepted: boolean; reply?: string } {
  const current = settleTimed(rules.limitSeconds, live, now);
  if (current.snap.status !== 'playing') {
    return { live: current, accepted: false };
  }
  if (action.type === 'skip') {
    // Skipping counts as running out of time.
    return { live: unsolved(rules.limitSeconds, current, now), accepted: true };
  }

  const { moves, wrong_moves: wrongMoves } = current.snap.state;
  // `moves` holds the player's moves and the replies, so its length is the index of the next expected move.
  const index = moves.length;
  const isLastMove = index === record.solution.length - 1;
  const isRight = isLastMove
    ? record.accepted_final_moves.includes(action.move)
    : action.move === record.solution[index];

  if (!isRight) {
    const seconds = secondsUsed(current, now) + rules.wrongMovePenaltySeconds;
    const penalised: Anchored<ChessState> = {
      at: now,
      snap: {
        ...current.snap,
        seconds,
        penalty_seconds: current.snap.penalty_seconds + rules.wrongMovePenaltySeconds,
        state: { moves, wrong_moves: wrongMoves + 1 },
      },
    };
    if (seconds >= rules.limitSeconds) {
      return { live: unsolved(rules.limitSeconds, penalised, now), accepted: false };
    }
    return { live: penalised, accepted: false };
  }

  const seconds = secondsUsed(current, now);
  if (isLastMove) {
    return {
      live: {
        at: now,
        snap: {
          ...current.snap,
          status: 'solved',
          seconds,
          state: { moves: [...moves, action.move], wrong_moves: wrongMoves },
        },
      },
      accepted: true,
    };
  }
  const reply = record.solution[index + 1] as string;
  return {
    live: {
      at: now,
      snap: {
        ...current.snap,
        seconds,
        state: { moves: [...moves, action.move, reply], wrong_moves: wrongMoves },
      },
    },
    accepted: true,
    reply,
  };
}

export function localChessGame(
  rng: Rng,
  pool: readonly ChessRecord[] = CHESS_SAMPLES,
): LocalGame<ChessPuzzle, ChessState, ChessAction> {
  const record = pick(rng, pool);
  const rules = CHESS_RULES;
  return {
    // Only these four fields reach the screen. The solution stays here.
    puzzle: { game: 'chess', fen: record.fen, player: record.player, mate_in: record.mate_in },
    // 40 seconds at a rating of 1000, doubling every 400 points.
    estimate: { seconds: 40 * 2 ** ((record.rating - 1000) / 400), spread: 0.9 },
    initial: initialChess(),
    settle: (live, now) => settleTimed(rules.limitSeconds, live, now),
    apply: (live, action, now) => applyChess(record, rules, live, action, now),
    view: (live, now) => {
      const snap = { ...live.snap, seconds: secondsUsed(live, now) };
      return { ...snap, seconds: wireSeconds(snap) };
    },
  };
}
