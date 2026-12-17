import { Chess, type Move, type Square } from 'chess.js';

/**
 * Helpers around chess.js for the puzzle board.
 * Moves travel in UCI notation: source square, target square and an optional promotion piece, such as `e7e8q`.
 */

export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export const PROMOTION_PIECES: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

export const PROMOTION_NAMES: Record<PromotionPiece, string> = {
  q: 'Queen',
  r: 'Rook',
  b: 'Bishop',
  n: 'Knight',
};

export interface UciMove {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
}

const UCI_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function parseUci(uci: string): UciMove {
  const match = UCI_PATTERN.exec(uci);
  if (match === null) {
    throw new Error(`Not a UCI move: ${uci}`);
  }
  const move: UciMove = { from: match[1] as Square, to: match[2] as Square };
  if (match[3] !== undefined) {
    move.promotion = match[3] as PromotionPiece;
  }
  return move;
}

export function toUci(from: string, to: string, promotion?: PromotionPiece): string {
  return `${from}${to}${promotion ?? ''}`;
}

/** The position after playing `moves` from `fen`. Throws when a move is illegal. */
export function positionAfter(fen: string, moves: readonly string[]): Chess {
  const chess = new Chess(fen);
  for (const uci of moves) {
    chess.move(parseUci(uci));
  }
  return chess;
}

/** The legal moves of the piece on `square`. Empty when the square is empty or it is not that side's turn. */
export function movesFrom(chess: Chess, square: string): Move[] {
  return chess.moves({ square: square as Square, verbose: true });
}

/** The legal moves from one square to another. More than one means the pawn has to choose a promotion. */
export function movesBetween(chess: Chess, from: string, to: string): Move[] {
  return movesFrom(chess, from).filter((move) => move.to === to);
}

export function isPromotion(moves: readonly Move[]): boolean {
  return moves.some((move) => move.promotion !== undefined);
}

/** `white` or `black`, whichever is to move. */
export function sideToMove(chess: Chess): 'white' | 'black' {
  return chess.turn() === 'w' ? 'white' : 'black';
}
