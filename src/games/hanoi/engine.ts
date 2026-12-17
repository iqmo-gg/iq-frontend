import { type Anchored, secondsUsed, wireSeconds } from '@/lib/anchored';
import { ContractError, type Snapshot } from '@/lib/contract';
import { settleTimed, unsolved } from '@/lib/timed';
import { canMove, moveDisk, samePosition } from './rules';
import type { HanoiAction, HanoiPuzzle, HanoiState } from './types';

/**
 * The Hanoi rules as pure functions.
 * The screen runs them to react at once, and the referee runs them to keep score.
 */

export interface HanoiRules {
  limitSeconds: number;
  /** Added for every move after the minimum. */
  extraMovePenaltySeconds: number;
}

export const HANOI_RULES: HanoiRules = { limitSeconds: 120, extraMovePenaltySeconds: 2 };

export function initialHanoi(puzzle: HanoiPuzzle): Snapshot<HanoiState> {
  return {
    status: 'waiting',
    started_at: null,
    seconds: 0,
    penalty_seconds: 0,
    state: { disks: [...puzzle.start], moves: 0 },
  };
}

/** Throws a 400 for a move the rules do not allow. The browser never offers one. */
export function applyHanoi(
  puzzle: HanoiPuzzle,
  rules: HanoiRules,
  live: Anchored<HanoiState>,
  action: HanoiAction,
  now: number,
): { live: Anchored<HanoiState>; accepted: boolean } {
  const current = settleTimed(rules.limitSeconds, live, now);
  if (current.snap.status !== 'playing') {
    return { live: current, accepted: false };
  }
  if (action.type === 'skip') {
    // Skipping counts as running out of time.
    return { live: unsolved(rules.limitSeconds, current, now), accepted: true };
  }
  const { disks, moves } = current.snap.state;
  if (!canMove(disks, action.from, action.to)) {
    throw new ContractError(400, 'illegal_move', 'That disk cannot move there.');
  }

  const movedDisks = moveDisk(disks, action.from, action.to);
  const moveCount = moves + 1;
  // Moves up to the minimum are free.
  const penalty = moveCount > puzzle.minimum_moves ? rules.extraMovePenaltySeconds : 0;
  const seconds = secondsUsed(current, now) + penalty;
  const moved: Anchored<HanoiState> = {
    at: now,
    snap: {
      ...current.snap,
      seconds,
      penalty_seconds: current.snap.penalty_seconds + penalty,
      state: { disks: movedDisks, moves: moveCount },
    },
  };

  if (seconds >= rules.limitSeconds) {
    // A penalty can use up the last of the time, even on the move that reaches the target.
    return { live: unsolved(rules.limitSeconds, moved, now), accepted: true };
  }
  if (samePosition(movedDisks, puzzle.target)) {
    return { live: { at: now, snap: { ...moved.snap, status: 'solved' } }, accepted: true };
  }
  return { live: moved, accepted: true };
}

/** Rounds a snapshot the way it is stored and sent. */
export function wireHanoi(snap: Snapshot<HanoiState>): Snapshot<HanoiState> {
  return { ...snap, seconds: wireSeconds(snap) };
}
