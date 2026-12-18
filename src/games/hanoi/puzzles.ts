import { secondsUsed } from '@/lib/anchored';
import { type Rng, pick } from '@/lib/random';
import type { LocalGame } from '@/lib/referee';
import { settleTimed } from '@/lib/timed';
import { applyHanoi, HANOI_RULES, initialHanoi, wireHanoi } from './engine';
import { allPositions, distancesFrom } from './rules';
import type { HanoiAction, HanoiPuzzle, HanoiState } from './types';

export const HANOI_DISKS = 4;
export const HANOI_MIN_MOVES = 8;
export const HANOI_MAX_MOVES = 12;

let pool: HanoiPuzzle[] | null = null;

/**
 * Every start and target that needs 8 to 12 moves.
 * There are 2,478 of them, which is 413 puzzles times the 6 ways to relabel the pegs.
 */
export function hanoiPool(): readonly HanoiPuzzle[] {
  if (pool !== null) {
    return pool;
  }
  const puzzles: HanoiPuzzle[] = [];
  const positions = allPositions(HANOI_DISKS);
  for (const start of positions) {
    const distances = distancesFrom(start);
    for (const target of positions) {
      const moves = distances.get(target.join(''));
      if (moves !== undefined && moves >= HANOI_MIN_MOVES && moves <= HANOI_MAX_MOVES) {
        puzzles.push({ game: 'hanoi', start, target, minimum_moves: moves });
      }
    }
  }
  pool = puzzles;
  return puzzles;
}

export function generateHanoiPuzzle(rng: Rng): HanoiPuzzle {
  const chosen = pick(rng, hanoiPool());
  return { ...chosen, start: [...chosen.start], target: [...chosen.target] };
}

export function localHanoiGame(rng: Rng): LocalGame<HanoiPuzzle, HanoiState, HanoiAction> {
  const puzzle = generateHanoiPuzzle(rng);
  const rules = HANOI_RULES;
  return {
    puzzle,
    estimate: { seconds: 4.5 * puzzle.minimum_moves, spread: 0.5 },
    initial: initialHanoi(puzzle),
    settle: (live, now) => settleTimed(rules.limitSeconds, live, now),
    apply: (live, action, now) => applyHanoi(puzzle, rules, live, action, now),
    view: (live, now) => wireHanoi({ ...live.snap, seconds: secondsUsed(live, now) }),
  };
}
