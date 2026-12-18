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

  // With five numbers, no two kinds read the same sequence two ways (searched over wide ranges),
  // so there are no two-answer cases left to write. These are the sequences still refused.
  it.each<{ sequence: Sequence; why: string }>([
    { sequence: [50, 62, 50, 62, 50], why: 'it goes back and forth' },
    { sequence: [1, 2, 4, 8, 17], why: 'it follows no pattern' },
    { sequence: [300, 450, 600, 750, 900], why: 'its answer is above 999' },
    { sequence: [0, 5, 10, 15, 20], why: 'it has a number below 1' },
  ])('refuses $sequence because $why', ({ sequence }) => {
    expect(() => answerOf(sequence)).toThrow('Expected a sequence with one valid next term.');
  });

  it.each<{ kind: string; sequence: Sequence; answer: number }>([
    { kind: 'adding the same number', sequence: [5, 12, 19, 26, 33], answer: 40 },
    { kind: 'multiplying by the same number', sequence: [3, 9, 27, 81, 243], answer: 729 },
    { kind: 'growing steps', sequence: [2, 3, 5, 8, 12], answer: 17 },
    { kind: 'alternating steps', sequence: [10, 15, 12, 17, 14], answer: 19 },
    { kind: 'adding the previous two', sequence: [3, 5, 8, 13, 21], answer: 34 },
  ])('reads $kind: $sequence', ({ sequence, answer }) => {
    expect(possibleAnswers(sequence)).toEqual(new Set([answer]));
    expect(answerOf(sequence)).toBe(answer);
  });

  it('makes only five-number sequences with one answer, in range, that never go back and forth', () => {
    for (let seed = 0; seed < 2000; seed++) {
      const { sequences } = makePuzzle(seededRng(seed));
      expect(sequences).toHaveLength(5);
      for (const sequence of sequences) {
        expect(sequence).toHaveLength(5);
        const answers = [...possibleAnswers(sequence)];
        expect(answers).toHaveLength(1);
        for (const term of [...sequence, ...answers]) {
          expect(Number.isInteger(term) && term >= 1 && term <= 999).toBe(true);
        }
        // Going back and forth repeats a number, such as 50, 62, 50, 62.
        expect(new Set(sequence).size).toBe(5);
        expect(answerOf(sequence)).toBe(answers[0]);
      }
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

  it('advances one sequence on a skip and adds 24 seconds to the final time', () => {
    const { game, live, answers } = started();
    const skip = { type: 'skip', index: 0 } as const;
    const first = game.apply(live, skip, 4000);
    expect(first.accepted).toBe(true);
    expect(first.live.snap).toMatchObject({
      status: 'playing',
      seconds: 28,
      penalty_seconds: 24,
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
      seconds: 69,
      penalty_seconds: 24,
      state: { results: ['skipped', 'answered', 'answered', 'answered', 'answered'] },
    });
  });

  it('times out if a skip uses up the limit, even on the last sequence', () => {
    const { game, live, answers } = started();
    let current = live;
    for (const [index, value] of answers.slice(0, -1).entries()) {
      current = game.apply(current, { type: 'answer', index, value }, (index + 1) * 20_000).live;
    }

    const last = game.apply(current, { type: 'skip', index: 4 }, 96_000);
    expect(last.accepted).toBe(true);
    expect(last.live.snap).toMatchObject({
      status: 'unsolved',
      seconds: 120,
      penalty_seconds: 24,
      state: { results: ['answered', 'answered', 'answered', 'answered', 'skipped'] },
    });
  });

  it('ends unsolved at 120 seconds when all five sequences are skipped at once', () => {
    const { game, live } = started();
    let current = live;
    for (let index = 0; index < 5; index++) {
      const result = game.apply(current, { type: 'skip', index }, 0);
      expect(result.accepted).toBe(true);
      current = result.live;
    }
    expect(current.snap).toMatchObject({
      status: 'unsolved',
      seconds: 120,
      penalty_seconds: 120,
      state: { results: Array(5).fill('skipped') },
    });
  });
});
