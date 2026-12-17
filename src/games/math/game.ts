import type { GameDefinition } from '@/lib/game';
import { applyMath, MATH_RULES, mathDeadline, settleMath } from './engine';
import { localMathGame } from './puzzles';
import { Board, Facts, offerSkip, Outcome } from './Screen';
import type { MathAction, MathPuzzle, MathState } from './types';

const math: GameDefinition<MathPuzzle, MathState, MathAction> = {
  info: {
    id: 'math',
    name: 'Math',
    rule: 'Answer 10 arithmetic questions. Each one gives you 15 seconds, and the next appears the moment you type the right answer.',
    limit_seconds: 150,
    status: 'live',
  },
  create: localMathGame,
  deadline: (_puzzle, live) => mathDeadline(MATH_RULES, live),
  // The screen knows the answers, so it moves on without waiting for the referee.
  optimism: {
    apply: (puzzle, live, action, now) => applyMath(puzzle, MATH_RULES, live, action, now),
    settle: (puzzle, live, now) => settleMath(puzzle, MATH_RULES, live, now),
  },
  screen: { Board, Facts, Outcome, skip: offerSkip, solvedLabel: 'Finished' },
};

export default math;
