import { describe, expect, it } from 'vitest';
import { seededRng } from '@/lib/random';
import { generateMathPuzzle } from './puzzles';
import { answerOf } from './rules';
import type { MathPuzzle } from './types';

describe('math puzzles', () => {
  const puzzles: MathPuzzle[] = [];
  for (let seed = 0; seed < 300; seed++) {
    puzzles.push(generateMathPuzzle(seededRng(seed)));
  }

  it('always has 3 additions, 3 subtractions, 2 multiplications and 2 divisions', () => {
    for (const puzzle of puzzles) {
      const counts = { '+': 0, '-': 0, '*': 0, '/': 0 };
      for (const question of puzzle.questions) {
        counts[question.op] += 1;
      }
      expect(counts).toEqual({ '+': 3, '-': 3, '*': 2, '/': 2 });
    }
  });

  it('only asks for positive whole numbers', () => {
    for (const puzzle of puzzles) {
      for (const question of puzzle.questions) {
        const answer = answerOf(question);
        expect(Number.isInteger(answer)).toBe(true);
        expect(answer).toBeGreaterThan(0);
      }
    }
  });

  it('keeps every number in its range', () => {
    for (const puzzle of puzzles) {
      for (const { a, op, b } of puzzle.questions) {
        if (op === '+') {
          expect(Math.min(a, b)).toBeGreaterThanOrEqual(2);
          expect(Math.max(a, b)).toBeLessThanOrEqual(100);
        } else if (op === '-') {
          // An addition in reverse: the number taken away and the answer are both 2 to 100.
          expect(b).toBeGreaterThanOrEqual(2);
          expect(b).toBeLessThanOrEqual(100);
          expect(a - b).toBeGreaterThanOrEqual(2);
          expect(a - b).toBeLessThanOrEqual(100);
        } else if (op === '*') {
          expect(Math.min(a, b)).toBeGreaterThanOrEqual(2);
          expect(Math.min(a, b)).toBeLessThanOrEqual(12);
          expect(Math.max(a, b)).toBeLessThanOrEqual(100);
        } else {
          // A multiplication in reverse: divide by 2 to 12 and get 2 to 100.
          expect(b).toBeGreaterThanOrEqual(2);
          expect(b).toBeLessThanOrEqual(12);
          expect(a / b).toBeGreaterThanOrEqual(2);
          expect(a / b).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it('never repeats a question and does not group the kinds together', () => {
    let grouped = 0;
    for (const puzzle of puzzles) {
      const keys = puzzle.questions.map((q) => `${q.a}${q.op}${q.b}`);
      expect(new Set(keys).size).toBe(10);
      if (puzzle.questions.map((q) => q.op).join('') === '+++---**//') {
        grouped += 1;
      }
    }
    expect(grouped).toBeLessThan(3);
  });

  it('gives the same puzzle for the same seed', () => {
    expect(generateMathPuzzle(seededRng(42))).toEqual(generateMathPuzzle(seededRng(42)));
    expect(generateMathPuzzle(seededRng(42))).not.toEqual(generateMathPuzzle(seededRng(43)));
  });
});
