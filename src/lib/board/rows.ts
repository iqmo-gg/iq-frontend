import type { Board, BoardRow } from './api';

/**
 * The rows to show from a board, and the player's own row when it is not among them.
 * The full leaderboard and the compact one both use it.
 */
export function miniRows(
  board: Board,
  limit = 10,
): { rows: BoardRow[]; ownBelow: BoardRow | null } {
  const rows = board.rows.slice(0, limit);
  const { you } = board;
  if (you === null || !you.listed || rows.some((row) => row.you)) {
    return { rows, ownBelow: null };
  }
  return { rows, ownBelow: { ...you, nickname: you.nickname ?? '', you: true } };
}
