import type { GameDefinition } from '@/lib/game';
import { timedDeadline } from '@/lib/timed';
import { CHESS_RULES, localChessGame } from './judge';
import { Board, Facts, offerSkip, Outcome } from './Screen';
import type { ChessAction, ChessPuzzle, ChessState } from './types';

const chess: GameDefinition<ChessPuzzle, ChessState, ChessAction> = {
  info: {
    id: 'chess',
    name: 'Chess',
    rule: 'Find the checkmate in 1 or 2 moves. A wrong move adds 10 seconds.',
    limit_seconds: CHESS_RULES.limitSeconds,
    status: 'maintenance',
  },
  create: (rng) => localChessGame(rng),
  deadline: (_puzzle, live) => timedDeadline(CHESS_RULES.limitSeconds, live),
  // No optimism: only the referee knows the solution, so the board waits for its verdict.
  screen: { Board, Facts, Outcome, skip: offerSkip, solvedLabel: 'Solved' },
};

export default chess;
