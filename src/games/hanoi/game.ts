import type { GameDefinition } from '@/lib/game';
import { settleTimed, timedDeadline } from '@/lib/timed';
import { applyHanoi, HANOI_RULES } from './engine';
import { localHanoiGame } from './puzzles';
import { Board, Facts, offerSkip, Outcome } from './Screen';
import type { HanoiAction, HanoiPuzzle, HanoiState } from './types';

const hanoi: GameDefinition<HanoiPuzzle, HanoiState, HanoiAction> = {
  info: {
    id: 'hanoi',
    name: 'Hanoi',
    rule: "Move the disks to match the target. A disk can't go on a smaller one, and each move over the minimum adds 2 seconds.",
    limit_seconds: HANOI_RULES.limitSeconds,
    status: 'maintenance',
  },
  create: localHanoiGame,
  deadline: (_puzzle, live) => timedDeadline(HANOI_RULES.limitSeconds, live),
  // The screen knows which moves are legal and what they cost, so a disk lands at once.
  optimism: {
    apply: (puzzle, live, action, now) => applyHanoi(puzzle, HANOI_RULES, live, action, now),
    settle: (_puzzle, live, now) => settleTimed(HANOI_RULES.limitSeconds, live, now),
  },
  screen: { Board, Facts, Outcome, skip: offerSkip, solvedLabel: 'Solved' },
};

export default hanoi;
