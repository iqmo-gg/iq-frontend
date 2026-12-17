import type { Clock, Timers } from '@/lib/clock';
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
import { GameSession } from '@/lib/session';
import { applyHanoi, hanoiRulesFor } from './hanoi/engine';
import { CHESS_INFO, HANOI_INFO, MATH_INFO } from './info';
import { applyMath, mathDeadline, mathRulesFor, settleMath } from './math/engine';
import { settleTimed, timedDeadline } from './timed';

/** Lets tests swap in a clock they control. */
export interface SessionEnvironment {
  clock?: Clock;
  timers?: Timers;
}

export type MathSession = GameSession<MathPuzzle, MathState, MathAction>;
export type ChessSession = GameSession<ChessPuzzle, ChessState, ChessAction>;
export type HanoiSession = GameSession<HanoiPuzzle, HanoiState, HanoiAction>;

/** Math reacts at once: the browser knows the answers, so it moves on without waiting for the referee. */
export function createMathSession(
  referee: Referee<MathPuzzle, MathState, MathAction>,
  environment: SessionEnvironment = {},
): MathSession {
  const rules = mathRulesFor(MATH_INFO);
  return new GameSession({
    referee,
    deadline: (_puzzle, live) => mathDeadline(rules, live),
    optimism: {
      apply: (puzzle, live, action, now) => applyMath(puzzle, rules, live, action, now),
      settle: (puzzle, live, now) => settleMath(puzzle, rules, live, now),
    },
    ...environment,
  });
}

/** Chess waits for the referee on every move, because only the referee knows the solution. */
export function createChessSession(
  referee: Referee<ChessPuzzle, ChessState, ChessAction>,
  environment: SessionEnvironment = {},
): ChessSession {
  return new GameSession({
    referee,
    deadline: (_puzzle, live) => timedDeadline(CHESS_INFO.limit_seconds, live),
    ...environment,
  });
}

/** Hanoi reacts at once: the browser knows which moves are legal and what they cost. */
export function createHanoiSession(
  referee: Referee<HanoiPuzzle, HanoiState, HanoiAction>,
  environment: SessionEnvironment = {},
): HanoiSession {
  const rules = hanoiRulesFor(HANOI_INFO);
  return new GameSession({
    referee,
    deadline: (_puzzle, live) => timedDeadline(rules.limitSeconds, live),
    optimism: {
      apply: (puzzle, live, action, now) => applyHanoi(puzzle, rules, live, action, now),
      settle: (_puzzle, live, now) => settleTimed(rules.limitSeconds, live, now),
    },
    ...environment,
  });
}
