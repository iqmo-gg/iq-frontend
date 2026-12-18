import { describe, expect, it } from 'vitest';
import { begin, secondsUsed } from '@/lib/anchored';
import { seededRng } from '@/lib/random';
import { answerOf, createSequencesGame, makePuzzle, possibleAnswers } from './rules';
import type { Sequence } from './types';

function started() {
  const game = createSequencesGame(seededRng(1));
  return { game, live: begin(game.initial, 0), answers: game.puzzle.sequences.map(answerOf) };
}

describe('Sequences rules', () => {
  it('generates a repeatable puzzle with different puzzles on other seeds', () => {
    expect(makePuzzle(seededRng(1))).toEqual(makePuzzle(seededRng(1)));
    expect(makePuzzle(seededRng(2))).not.toEqual(makePuzzle(seededRng(1)));
  });

  it.each<{ sequence: Sequence; answers: number[] }>([
    { sequence: [2, 3, 5, 8], answers: [12, 13] },
    { sequence: [4, 6, 10, 16], answers: [24, 26] },
    { sequence: [6, 9, 15, 24], answers: [36, 39] },
  ])(
    'rejects $sequence when different patterns predict different answers',
    ({ sequence, answers }) => {
      expect(possibleAnswers(sequence)).toEqual(new Set(answers));
      expect(() => answerOf(sequence)).toThrow('Expected a sequence with one valid next term.');
    },
  );

  it('mixes all five patterns without ambiguity and keeps every term in range', () => {
    // Seed 1557 previously generated 4, 6, 10, 16.
    for (const seed of [1557, ...Array.from({ length: 250 }, (_, index) => index)]) {
      const kinds = makePuzzle(seededRng(seed)).sequences.map((sequence) => {
        const [a, b, c, d] = sequence;
        const answer = answerOf(sequence);
        for (const term of [...sequence, answer]) {
          expect(Number.isInteger(term) && term >= 1 && term <= 999).toBe(true);
        }

        const [first, second, third] = [b - a, c - b, d - c];
        const factor = b / a;
        const growth = second - first;
        const candidates = [
          first === second && second === third ? d + third : null,
          c / b === factor && d / c === factor ? d * factor : null,
          growth > 0 && third - second === growth ? d + third + growth : null,
          first === third && first !== second ? d + second : null,
          a + b === c && b + c === d ? c + d : null,
        ];
        expect(candidates.filter((value) => value !== null)).toEqual([answer]);
        const kind = candidates.indexOf(answer);
        if (kind === 2) {
          expect(growth).toBe(1);
        }
        return kind;
      });
      expect(kinds.sort()).toEqual([0, 1, 2, 3, 4]);
    }
  });

  it('advances on each answer and solves only after all five share the same clock', () => {
    const { game, answers, live } = started();
    let current = live;
    for (const [index, value] of answers.entries()) {
      const result = game.apply(current, { type: 'answer', index, value }, (index + 1) * 9000);
      expect(result.accepted).toBe(true);
      expect(result.live.snap).toMatchObject({
        state: { results: Array(index + 1).fill('answered') },
        status: index === 4 ? 'solved' : 'playing',
        seconds: (index + 1) * 9,
      });
      current = result.live;
    }
  });

  it('keeps a wrong answer on the same sequence with only elapsed time counting', () => {
    const { game, live, answers } = started();
    const attempt = game.apply(live, { type: 'answer', index: 0, value: answers[0] + 1 }, 4000);
    expect(attempt.accepted).toBe(false);
    expect(attempt.live).toBe(live);
    expect(secondsUsed(attempt.live, 4000)).toBe(4);
    expect(attempt.live.snap.penalty_seconds).toBe(0);
    const correction = game.apply(
      attempt.live,
      { type: 'answer', index: 0, value: answers[0] },
      5000,
    );
    expect(correction.live.snap).toMatchObject({ seconds: 5, state: { results: ['answered'] } });
  });

  it('rejects a repeated answer for an earlier sequence', () => {
    const { game, live, answers } = started();
    const first = game.apply(live, { type: 'answer', index: 0, value: answers[0] }, 4000);
    const repeat = game.apply(first.live, { type: 'answer', index: 0, value: answers[1] }, 5000);
    expect(repeat.accepted).toBe(false);
    expect(repeat.live).toBe(first.live);
  });

  it('times out at two minutes even after progress and rejects answers at the deadline', () => {
    const { game, live, answers } = started();
    const { live: next } = game.apply(
      live,
      { type: 'answer', index: 0, value: answers[0] },
      110_000,
    );
    expect(game.settle(next, 119_999)).toBe(next);
    expect(game.settle(next, 120_000).snap).toMatchObject({
      status: 'unsolved',
      seconds: 120,
      state: { results: ['answered'] },
    });

    const late = game.apply(next, { type: 'answer', index: 1, value: answers[1] }, 120_000);
    expect(late.accepted).toBe(false);
    expect(late.live).toEqual(game.settle(next, 120_000));
  });

  it('advances one sequence on a skip and adds 15 seconds to the final time', () => {
    const { game, live, answers } = started();
    const skip = { type: 'skip', index: 0 } as const;
    const first = game.apply(live, skip, 4000);
    expect(first.accepted).toBe(true);
    expect(first.live.snap).toMatchObject({
      status: 'playing',
      seconds: 19,
      penalty_seconds: 15,
      state: { results: ['skipped'] },
    });
    expect(game.apply(first.live, skip, 5000)).toEqual({ live: first.live, accepted: false });

    let current = first.live;
    for (const [index, value] of answers.entries()) {
      if (index > 0) {
        current = game.apply(current, { type: 'answer', index, value }, (index + 1) * 9000).live;
      }
    }
    expect(current.snap).toMatchObject({
      status: 'solved',
      seconds: 60,
      penalty_seconds: 15,
      state: { results: ['skipped', 'answered', 'answered', 'answered', 'answered'] },
    });
  });

  it('times out if a skip uses up the limit, even on the last sequence', () => {
    const { game, live, answers } = started();
    let current = live;
    for (const [index, value] of answers.slice(0, -1).entries()) {
      current = game.apply(current, { type: 'answer', index, value }, (index + 1) * 20_000).live;
    }

    const last = game.apply(current, { type: 'skip', index: 4 }, 105_000);
    expect(last.accepted).toBe(true);
    expect(last.live.snap).toMatchObject({
      status: 'unsolved',
      seconds: 120,
      penalty_seconds: 15,
      state: { results: ['answered', 'answered', 'answered', 'answered', 'skipped'] },
    });
  });
});
