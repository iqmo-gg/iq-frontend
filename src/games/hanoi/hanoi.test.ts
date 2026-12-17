import { describe, expect, it } from 'vitest';
import { type Anchored, begin } from '@/lib/anchored';
import { ContractError } from '@/lib/contract';
import { timedDeadline } from '@/lib/timed';
import { applyHanoi, type HanoiRules, initialHanoi, wireHanoi } from './engine';
import {
  allPositions,
  canMove,
  distancesFrom,
  legalMoves,
  minimumMoves,
  moveDisk,
  samePosition,
  shortestPath,
  stackOn,
  topDisk,
} from './rules';
import type { HanoiAction, HanoiPuzzle, HanoiState } from './types';

describe('hanoi positions', () => {
  // Disk 0 (smallest) and disk 3 are on peg 0, disk 2 on peg 1, disk 1 on peg 2.
  const position = [0, 2, 1, 0];

  it('finds the top disk of each peg', () => {
    expect(topDisk(position, 0)).toBe(0);
    expect(topDisk(position, 1)).toBe(2);
    expect(topDisk(position, 2)).toBe(1);
    expect(topDisk([1, 1, 1, 1], 0)).toBeNull();
  });

  it('lists a peg from the bottom up', () => {
    expect(stackOn(position, 0)).toEqual([3, 0]);
    expect(stackOn([0, 0, 0, 0], 0)).toEqual([3, 2, 1, 0]);
    expect(stackOn(position, 1)).toEqual([2]);
  });

  it('allows a disk onto an empty peg or a larger disk, and nothing else', () => {
    expect(canMove(position, 0, 1)).toBe(true);
    expect(canMove(position, 0, 2)).toBe(true);
    expect(canMove(position, 2, 1)).toBe(true);
    expect(canMove(position, 1, 2)).toBe(false);
    expect(canMove(position, 2, 0)).toBe(false);
    expect(canMove(position, 0, 0)).toBe(false);
    expect(canMove([1, 1, 1, 1], 0, 2)).toBe(false);
    expect(canMove([1, 1, 1, 1], 1, 0)).toBe(true);
  });

  it('refuses pegs that do not exist', () => {
    expect(canMove(position, -1, 0)).toBe(false);
    expect(canMove(position, 0, 3)).toBe(false);
    expect(canMove(position, 0.5, 1)).toBe(false);
  });

  it('moves the top disk without changing the position it was given', () => {
    expect(moveDisk(position, 0, 1)).toEqual([1, 2, 1, 0]);
    expect(position).toEqual([0, 2, 1, 0]);
    expect(() => moveDisk(position, 1, 2)).toThrow();
  });

  it('compares positions', () => {
    expect(samePosition([0, 1, 2, 0], [0, 1, 2, 0])).toBe(true);
    expect(samePosition([0, 1, 2, 0], [0, 1, 2, 1])).toBe(false);
    expect(samePosition([0, 1], [0, 1, 2])).toBe(false);
  });

  it('offers two or three moves in every position', () => {
    for (const each of allPositions(4)) {
      const count = legalMoves(each).length;
      expect(count === 2 || count === 3).toBe(true);
    }
  });

  it('knows there are 81 positions of 4 disks, all reachable', () => {
    expect(allPositions(4)).toHaveLength(81);
    expect(distancesFrom([0, 0, 0, 0]).size).toBe(81);
  });

  it('needs 15 moves for the classic full tower', () => {
    expect(minimumMoves([0, 0, 0, 0], [2, 2, 2, 2])).toBe(15);
    expect(minimumMoves([0, 0, 0], [1, 1, 1])).toBe(7);
    expect(minimumMoves([0, 1, 2, 0], [0, 1, 2, 0])).toBe(0);
  });

  it('agrees with the example in the spec', () => {
    expect(minimumMoves([0, 2, 1, 0], [0, 1, 0, 2])).toBe(9);
  });

  it('finds a shortest path that really reaches the target', () => {
    const start = [0, 2, 1, 0];
    const target = [0, 1, 0, 2];
    const path = shortestPath(start, target);
    expect(path).toHaveLength(9);
    let current = start;
    for (const move of path) {
      current = moveDisk(current, move.from, move.to);
    }
    expect(current).toEqual(target);
    expect(shortestPath(start, start)).toEqual([]);
  });
});

describe('hanoi engine', () => {
  const RULES: HanoiRules = { limitSeconds: 120, extraMovePenaltySeconds: 2 };
  const T0 = 5_000_000;
  const at = (seconds: number) => T0 + seconds * 1000;

  // Three disks, classic tower from peg 0 to peg 2. The shortest solution has 7 moves.
  const PUZZLE: HanoiPuzzle = {
    game: 'hanoi',
    start: [0, 0, 0],
    target: [2, 2, 2],
    minimum_moves: 7,
  };
  const SOLUTION = shortestPath(PUZZLE.start, PUZZLE.target);

  const started = (): Anchored<HanoiState> => begin(initialHanoi(PUZZLE), T0);
  const move = (from: number, to: number): HanoiAction => ({ type: 'move', from, to });

  function play(live: Anchored<HanoiState>, action: HanoiAction, seconds: number) {
    return applyHanoi(PUZZLE, RULES, live, action, at(seconds));
  }

  it('starts from the puzzle without sharing its array', () => {
    const snap = initialHanoi(PUZZLE);
    expect(snap.state).toEqual({ disks: [0, 0, 0], moves: 0 });
    expect(snap.state.disks).not.toBe(PUZZLE.start);
    expect(snap.status).toBe('waiting');
  });

  it('solves in the minimum number of moves with no penalty', () => {
    let live = started();
    let clock = 0;
    for (const step of SOLUTION) {
      clock += 3;
      const result = play(live, move(step.from, step.to), clock);
      expect(result.accepted).toBe(true);
      live = result.live;
    }
    expect(live.snap.status).toBe('solved');
    expect(live.snap.seconds).toBeCloseTo(21);
    expect(live.snap.penalty_seconds).toBe(0);
    expect(live.snap.state).toEqual({ disks: [2, 2, 2], moves: 7 });
    expect(timedDeadline(RULES.limitSeconds, live)).toBeNull();
  });

  it('adds 2 seconds for every move over the minimum, and counts any route', () => {
    let live = started();
    // Two wasted moves: the smallest disk goes to peg 1 and straight back.
    live = play(live, move(0, 1), 1).live;
    live = play(live, move(1, 0), 2).live;
    expect(live.snap.penalty_seconds).toBe(0);
    let clock = 2;
    for (const step of SOLUTION) {
      clock += 1;
      live = play(live, move(step.from, step.to), clock).live;
    }
    expect(live.snap.status).toBe('solved');
    expect(live.snap.state.moves).toBe(9);
    expect(live.snap.penalty_seconds).toBe(4);
    expect(live.snap.seconds).toBeCloseTo(9 + 4);
  });

  it('charges the penalty as soon as the extra move is made', () => {
    let live = started();
    for (let i = 0; i < 4; i++) {
      live = play(live, move(0, 1), 1 + 2 * i).live;
      live = play(live, move(1, 0), 2 + 2 * i).live;
    }
    // Eight moves made, one more than the minimum of seven.
    expect(live.snap.state.moves).toBe(8);
    expect(live.snap.penalty_seconds).toBe(2);
    expect(live.snap.seconds).toBeCloseTo(10);
    expect(timedDeadline(RULES.limitSeconds, live)).toBe(at(118));
  });

  it('refuses an illegal move with a 400 and changes nothing', () => {
    const live = play(started(), move(0, 1), 1).live;
    let thrown: unknown;
    try {
      // The disk on peg 0 is larger than the one on peg 1.
      play(live, move(0, 1), 2);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ContractError);
    expect((thrown as ContractError).status).toBe(400);
    expect((thrown as ContractError).code).toBe('illegal_move');
    expect(() => play(live, move(2, 0), 2)).toThrow(ContractError);
    expect(() => play(live, move(0, 7), 2)).toThrow(ContractError);
  });

  it('runs out at the limit and counts as the full 120 seconds', () => {
    const live = play(started(), move(0, 1), 5).live;
    const result = play(live, move(0, 2), 120);
    expect(result.accepted).toBe(false);
    expect(result.live.snap.status).toBe('unsolved');
    expect(result.live.snap.seconds).toBe(120);
    // The late move was not made.
    expect(result.live.snap.state).toEqual({ disks: [1, 0, 0], moves: 1 });
  });

  it('treats a skip as running out of time', () => {
    const result = play(started(), { type: 'skip' }, 8);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.status).toBe('unsolved');
    expect(result.live.snap.seconds).toBe(120);
    expect(play(result.live, { type: 'skip' }, 9).accepted).toBe(false);
  });

  it('leaves the game unsolved when a penalty uses up the last of the time', () => {
    let live = started();
    live = play(live, move(0, 1), 1).live;
    live = play(live, move(1, 0), 2).live;
    for (const step of SOLUTION.slice(0, -1)) {
      live = play(live, move(step.from, step.to), 3).live;
    }
    // Eight moves so far, so one penalty. The last move is extra too: 116.5s of play plus two 2s penalties is over the limit.
    expect(live.snap.penalty_seconds).toBe(2);
    const last = SOLUTION[SOLUTION.length - 1];
    const result = play(live, move(last?.from ?? 0, last?.to ?? 0), 116.5);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.status).toBe('unsolved');
    expect(result.live.snap.seconds).toBe(120);
    expect(result.live.snap.state.disks).toEqual([2, 2, 2]);
  });

  it('ignores moves once the game is over', () => {
    const over = play(started(), { type: 'skip' }, 1).live;
    const result = play(over, move(0, 1), 2);
    expect(result.accepted).toBe(false);
    expect(result.live).toBe(over);
  });

  it('never reports a finished time below a tenth of a second', () => {
    const quick: HanoiPuzzle = { game: 'hanoi', start: [0], target: [1], minimum_moves: 1 };
    const result = applyHanoi(quick, RULES, begin(initialHanoi(quick), T0), move(0, 1), T0 + 20);
    expect(result.live.snap.status).toBe('solved');
    expect(wireHanoi(result.live.snap).seconds).toBe(0.1);
    expect(wireHanoi({ ...result.live.snap, seconds: 31.456 }).seconds).toBe(31.46);
  });
});
