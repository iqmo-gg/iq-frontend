import { describe, expect, it } from 'vitest';
import { begin } from '@/lib/anchored';
import { seededRng } from '@/lib/random';
import { createTemplateGame } from './rules';

/** A started game. Times are in milliseconds, and the game starts at 0. */
function started() {
  const game = createTemplateGame(seededRng(1));
  return { game, live: begin(game.initial, 0), answer: game.puzzle.number * 2 };
}

describe('template rules', () => {
  it('is solved by the right answer', () => {
    const { game, live, answer } = started();
    const result = game.apply(live, { type: 'answer', value: answer }, 4000);
    expect(result.accepted).toBe(true);
    expect(result.live.snap).toMatchObject({ status: 'solved', seconds: 4 });
  });

  it('adds 5 seconds for a wrong answer and goes on', () => {
    const { game, live, answer } = started();
    const result = game.apply(live, { type: 'answer', value: answer + 1 }, 4000);
    expect(result.accepted).toBe(false);
    expect(result.live.snap).toMatchObject({ status: 'playing', seconds: 9, penalty_seconds: 5 });
  });

  it('ends unsolved when the time runs out', () => {
    const { game, live } = started();
    expect(game.settle(live, 30_000).snap).toMatchObject({ status: 'unsolved', seconds: 30 });
  });
});
