import { describe, expect, it } from 'vitest';
import {
  isPromotion,
  movesBetween,
  movesFrom,
  parseUci,
  positionAfter,
  PROMOTION_NAMES,
  PROMOTION_PIECES,
  sideToMove,
  toUci,
} from './position';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// A made-up position with a white pawn on h7, one step from promoting.
const PROMOTE = '8/3R3P/5pk1/6p1/6P1/5K2/8/8 w - - 0 1';

describe('uci moves', () => {
  it('reads a plain move and a promotion', () => {
    expect(parseUci('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(parseUci('a2a1n')).toEqual({ from: 'a2', to: 'a1', promotion: 'n' });
  });

  it('refuses anything that is not a move', () => {
    for (const bad of ['', 'e2', 'e2e9', 'i2e4', 'e2e4k', 'E2E4', 'e2e4q ', 'Nf3']) {
      expect(() => parseUci(bad)).toThrow();
    }
  });

  it('writes moves the way it reads them', () => {
    expect(toUci('e2', 'e4')).toBe('e2e4');
    expect(toUci('e7', 'e8', 'q')).toBe('e7e8q');
    expect(parseUci(toUci('h7', 'h8', 'r'))).toEqual({ from: 'h7', to: 'h8', promotion: 'r' });
  });

  it('names the four promotion pieces, queen first', () => {
    expect(PROMOTION_PIECES).toEqual(['q', 'r', 'b', 'n']);
    expect(PROMOTION_PIECES.map((piece) => PROMOTION_NAMES[piece])).toEqual([
      'Queen',
      'Rook',
      'Bishop',
      'Knight',
    ]);
  });
});

describe('positions', () => {
  it('plays moves on top of a starting position', () => {
    const chess = positionAfter(START, ['e2e4', 'e7e5', 'g1f3']);
    expect(chess.fen()).toBe('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2');
    expect(sideToMove(chess)).toBe('black');
    expect(sideToMove(positionAfter(START, []))).toBe('white');
  });

  it('plays castling and promotions', () => {
    const castled = positionAfter(START, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1']);
    expect(castled.get('g1')).toEqual({ type: 'k', color: 'w' });
    expect(castled.get('f1')).toEqual({ type: 'r', color: 'w' });
    const promoted = positionAfter(PROMOTE, ['h7h8n']);
    expect(promoted.get('h8')).toEqual({ type: 'n', color: 'w' });
  });

  it('throws on an illegal move, so a bad reply cannot corrupt the board quietly', () => {
    expect(() => positionAfter(START, ['e2e5'])).toThrow();
    expect(() => positionAfter(START, ['e7e5'])).toThrow();
    expect(() => positionAfter(PROMOTE, ['h7h8'])).toThrow();
  });

  it('lists where a piece can go', () => {
    const chess = positionAfter(START, []);
    expect(
      movesFrom(chess, 'e2')
        .map((move) => move.to)
        .sort(),
    ).toEqual(['e3', 'e4']);
    expect(
      movesFrom(chess, 'g1')
        .map((move) => move.to)
        .sort(),
    ).toEqual(['f3', 'h3']);
    // A blocked piece, an empty square and the other side's piece have no moves.
    expect(movesFrom(chess, 'a1')).toEqual([]);
    expect(movesFrom(chess, 'e4')).toEqual([]);
    expect(movesFrom(chess, 'e7')).toEqual([]);
  });

  it('finds the moves between two squares and spots a promotion', () => {
    const chess = positionAfter(START, []);
    const push = movesBetween(chess, 'e2', 'e4');
    expect(push).toHaveLength(1);
    expect(isPromotion(push)).toBe(false);
    expect(movesBetween(chess, 'e2', 'e5')).toEqual([]);

    const promoting = movesBetween(positionAfter(PROMOTE, []), 'h7', 'h8');
    expect(promoting.map((move) => move.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);
    expect(isPromotion(promoting)).toBe(true);
    expect(promoting.map((move) => move.lan).sort()).toEqual(['h7h8b', 'h7h8n', 'h7h8q', 'h7h8r']);
  });
});
