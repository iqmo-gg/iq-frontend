import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { CHESS_SAMPLES, type ChessRecord } from './chess';

/**
 * These tests check the sample puzzles against the rules of chess, with no trust in where they came from.
 * A bad puzzle would punish a player for a correct move, so every sample has to pass.
 */

function play(chess: Chess, uci: string) {
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
}

/** Every move that gives checkmate right now. */
function matingMoves(chess: Chess): string[] {
  const mates: string[] = [];
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move);
    if (chess.isCheckmate()) {
      mates.push(move.lan);
    }
    chess.undo();
  }
  return mates.sort();
}

/** Every first move that forces checkmate within `turns` of the mover's own moves. */
function winningMoves(chess: Chess, turns: number): string[] {
  const winners: string[] = [];
  for (const move of chess.moves({ verbose: true })) {
    chess.move(move);
    let wins = chess.isCheckmate();
    if (!wins && turns > 1 && !chess.isGameOver()) {
      wins = true;
      for (const reply of chess.moves({ verbose: true })) {
        chess.move(reply);
        const stillWins = winningMoves(chess, turns - 1).length > 0;
        chess.undo();
        if (!stillWins) {
          wins = false;
          break;
        }
      }
    }
    chess.undo();
    if (wins) {
      winners.push(move.lan);
    }
  }
  return winners;
}

describe('chess samples', () => {
  it('has a spread of mates in 1 and mates in 2', () => {
    expect(CHESS_SAMPLES.length).toBeGreaterThanOrEqual(12);
    expect(CHESS_SAMPLES.filter((sample) => sample.mate_in === 1).length).toBeGreaterThanOrEqual(6);
    expect(CHESS_SAMPLES.filter((sample) => sample.mate_in === 2).length).toBeGreaterThanOrEqual(6);
    expect(new Set(CHESS_SAMPLES.map((sample) => sample._id)).size).toBe(CHESS_SAMPLES.length);
  });

  it('covers the awkward cases the screen has to handle', () => {
    const promotes = (sample: ChessRecord) => sample.solution.some((move) => move.length === 5);
    expect(CHESS_SAMPLES.some(promotes)).toBe(true);
    expect(
      CHESS_SAMPLES.some((sample) => sample.solution[0]?.length === 5 && sample.mate_in === 2),
    ).toBe(true);
    expect(CHESS_SAMPLES.some((sample) => sample.accepted_final_moves.length > 1)).toBe(true);
    expect(CHESS_SAMPLES.some((sample) => sample.player === 'white')).toBe(true);
    expect(CHESS_SAMPLES.some((sample) => sample.player === 'black')).toBe(true);
  });

  describe.each(CHESS_SAMPLES)('$_id', (sample) => {
    it('is an easy mate in 1 or 2 with the fields the backend will store', () => {
      expect(sample.game).toBe('chess');
      expect(sample._id).toMatch(/^chess-\w+$/);
      expect([1, 2]).toContain(sample.mate_in);
      expect(sample.rating).toBeGreaterThanOrEqual(600);
      expect(sample.rating).toBeLessThanOrEqual(1200);
      expect(sample.solution).toHaveLength(sample.mate_in * 2 - 1);
      expect(sample.source).toMatch(/^https:\/\/lichess\.org\/training\/\w+$/);
      for (const move of [...sample.solution, ...sample.accepted_final_moves]) {
        expect(move).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
      }
    });

    it('starts with the player to move', () => {
      const chess = new Chess(sample.fen);
      expect(chess.turn()).toBe(sample.player === 'white' ? 'w' : 'b');
      expect(chess.isGameOver()).toBe(false);
    });

    it('has a legal solution that ends in checkmate', () => {
      const chess = new Chess(sample.fen);
      for (const move of sample.solution) {
        expect(() => play(chess, move)).not.toThrow();
      }
      expect(chess.isCheckmate()).toBe(true);
    });

    it('accepts every checkmate on the last move, and nothing else', () => {
      const chess = new Chess(sample.fen);
      for (const move of sample.solution.slice(0, -1)) {
        play(chess, move);
      }
      expect([...sample.accepted_final_moves].sort()).toEqual(matingMoves(chess));
      expect(sample.accepted_final_moves).toContain(sample.solution[sample.solution.length - 1]);
    });

    it('cannot be solved faster or by a different first move', () => {
      if (sample.mate_in === 1) {
        return;
      }
      // A quicker mate would be judged as a wrong move, so there must not be one.
      expect(matingMoves(new Chess(sample.fen))).toEqual([]);
      // Only the listed first move forces mate, so no correct idea gets a penalty.
      expect(winningMoves(new Chess(sample.fen), 2)).toEqual([sample.solution[0]]);
    });
  });
});
