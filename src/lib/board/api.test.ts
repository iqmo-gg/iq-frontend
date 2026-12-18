import { describe, expect, it } from 'vitest';
import { readBoard } from './api';

/** The example board from the step 3 plan. */
const example = {
  day: '2026-12-17',
  games: ['math', 'chess', 'hanoi'],
  players: 24,
  rows: [
    {
      rank: 1,
      nickname: 'Mia',
      tag: '0412',
      iq: 131,
      scores: [128, 140, 125],
      seconds: 62.11,
      you: false,
    },
  ],
  you: {
    rank: 7,
    listed: true,
    nickname: 'Oleg',
    tag: '7781',
    iq: 112,
    scores: [119, 98, 120],
    seconds: 94.0,
  },
};

describe('readBoard', () => {
  it('accepts a board', () => {
    expect(readBoard(example)).toEqual(example);
    expect(readBoard({ ...example, you: null })?.you).toBeNull();
  });

  it('refuses anything of the wrong shape', () => {
    expect(readBoard(null)).toBeNull();
    expect(readBoard('board')).toBeNull();
    expect(readBoard({ ...example, players: '24' })).toBeNull();
    expect(readBoard({ ...example, rows: 'none' })).toBeNull();
    expect(readBoard({ ...example, rows: [{ ...example.rows[0], rank: 'first' }] })).toBeNull();
    expect(readBoard({ ...example, you: { ...example.you, listed: 'yes' } })).toBeNull();
    expect(readBoard({ ...example, day: undefined })).toBeNull();
  });
});
