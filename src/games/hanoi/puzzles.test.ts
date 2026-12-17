import { describe, expect, it } from 'vitest';
import { seededRng } from '@/lib/random';
import { generateHanoiPuzzle, hanoiPool } from './puzzles';
import { minimumMoves } from './rules';
import type { HanoiPuzzle } from './types';

describe('hanoi puzzles', () => {
  it('has exactly the 413 puzzles the spec counts, in all 6 peg arrangements', () => {
    const pool = hanoiPool();
    expect(pool).toHaveLength(2478);

    const relabellings = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const classes = new Set<string>();
    for (const puzzle of pool) {
      const versions: string[] = [];
      for (const pegs of relabellings) {
        const start = puzzle.start.map((peg) => pegs[peg]).join('');
        const target = puzzle.target.map((peg) => pegs[peg]).join('');
        versions.push(`${start}>${target}`);
      }
      classes.add(versions.sort()[0] as string);
    }
    expect(classes.size).toBe(413);
  });

  it('only holds 4-disk puzzles that need 8 to 12 moves, with the right minimum', () => {
    for (const puzzle of hanoiPool()) {
      expect(puzzle.start).toHaveLength(4);
      expect(puzzle.target).toHaveLength(4);
      expect(puzzle.minimum_moves).toBeGreaterThanOrEqual(8);
      expect(puzzle.minimum_moves).toBeLessThanOrEqual(12);
    }
    for (let seed = 0; seed < 200; seed++) {
      const puzzle: HanoiPuzzle = generateHanoiPuzzle(seededRng(seed));
      expect(minimumMoves(puzzle.start, puzzle.target)).toBe(puzzle.minimum_moves);
    }
  });

  it('gives the same puzzle for the same seed, as a fresh copy', () => {
    const first = generateHanoiPuzzle(seededRng(7));
    const second = generateHanoiPuzzle(seededRng(7));
    expect(first).toEqual(second);
    expect(first.start).not.toBe(second.start);
  });
});
