import { describe, expect, it } from 'vitest';
import type { Board, BoardRow, BoardYou } from './api';
import { miniRows } from './rows';

function row(rank: number, you = false): BoardRow {
  return { rank, nickname: `P${rank}`, tag: '0001', iq: 100, scores: [], seconds: 60, you };
}

/** A board with these ranks listed, the rows marked as the player's own when `youRank` matches. */
function board(count: number, you: BoardYou | null, youRank?: number): Board {
  const rows = Array.from({ length: count }, (_, index) => row(index + 1, index + 1 === youRank));
  return { day: '2026-12-17', games: ['math'], players: count, rows, you };
}

function player(rank: number, listed: boolean): BoardYou {
  return { rank, listed, nickname: 'Me', tag: '0002', iq: 102, scores: [], seconds: 70 };
}

describe('miniRows', () => {
  it('gives the first 10 of 12 rows', () => {
    const { rows, ownBelow } = miniRows(board(12, null));
    expect(rows.map(({ rank }) => rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ownBelow).toBeNull();
  });

  it('adds a listed player ranked 12th below the rows', () => {
    const { rows, ownBelow } = miniRows(board(12, player(12, true), 12));
    expect(rows).toHaveLength(10);
    expect(ownBelow).toMatchObject({ rank: 12, nickname: 'Me', you: true });
  });

  it('does not add a player ranked 3rd, who is among the rows', () => {
    const { rows, ownBelow } = miniRows(board(12, player(3, true), 3));
    expect(rows.filter(({ you }) => you).map(({ rank }) => rank)).toEqual([3]);
    expect(ownBelow).toBeNull();
  });

  it('never adds a player who is not listed', () => {
    expect(miniRows(board(12, player(13, false))).ownBelow).toBeNull();
    expect(miniRows(board(0, player(1, false))).ownBelow).toBeNull();
  });
});
