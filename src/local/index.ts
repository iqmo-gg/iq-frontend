import type {
  ChessAction,
  ChessPuzzle,
  ChessState,
  HanoiAction,
  HanoiPuzzle,
  HanoiState,
  MathAction,
  MathPuzzle,
  MathState,
  Referee,
} from '@/lib/contract';
import { seededRng } from '@/lib/random';
import { localChessGame } from './chess';
import { localHanoiGame } from './hanoi';
import { localMathGame } from './math';
import { LocalReferee, withLatency } from './referee';

/** Settings for a game played against the stand-in backend. */
export interface LocalOptions {
  /** The same seed always gives the same puzzle. */
  seed: number;
  /** Pretend network delay for a request and its reply together. 0 means none. */
  latencyMs: number;
}

/**
 * Reads the testing switches from the page address.
 * `?seed=7` fixes the puzzles, and each "Play again" moves on to the next seed.
 * `?latency=200` delays every reply, to see how the screens cope with a slow backend.
 */
export function readLocalOptions(search: string, run: number): LocalOptions {
  const params = new URLSearchParams(search);
  const seed = wholeNumber(params.get('seed'));
  const latency = wholeNumber(params.get('latency'));
  return {
    seed: seed === null ? Math.floor(Math.random() * 0x100000000) : seed + run,
    latencyMs: latency === null ? 0 : Math.min(latency, 5000),
  };
}

function wholeNumber(text: string | null): number | null {
  if (text === null || !/^\d{1,9}$/.test(text)) {
    return null;
  }
  return Number(text);
}

export function localMathReferee(
  options: LocalOptions,
): Referee<MathPuzzle, MathState, MathAction> {
  const referee = new LocalReferee(localMathGame(seededRng(options.seed)));
  return withLatency(referee, options.latencyMs);
}

export function localChessReferee(
  options: LocalOptions,
): Referee<ChessPuzzle, ChessState, ChessAction> {
  const referee = new LocalReferee(localChessGame(seededRng(options.seed)));
  return withLatency(referee, options.latencyMs);
}

export function localHanoiReferee(
  options: LocalOptions,
): Referee<HanoiPuzzle, HanoiState, HanoiAction> {
  const referee = new LocalReferee(localHanoiGame(seededRng(options.seed)));
  return withLatency(referee, options.latencyMs);
}
