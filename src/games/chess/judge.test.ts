import { describe, expect, it } from 'vitest';
import { type Anchored, begin } from '@/lib/anchored';
import { seededRng } from '@/lib/random';
import {
  applyChess,
  CHESS_SAMPLES,
  type ChessRecord,
  type ChessRules,
  initialChess,
  localChessGame,
} from './judge';
import type { ChessAction, ChessState } from './types';

function sample(id: string): ChessRecord {
  const found = CHESS_SAMPLES.find((record) => record._id === id);
  if (found === undefined) {
    throw new Error(`No sample ${id}`);
  }
  return found;
}

describe('chess judging', () => {
  const RULES: ChessRules = { limitSeconds: 120, wrongMovePenaltySeconds: 10 };
  const T0 = 9_000_000;
  const at = (seconds: number) => T0 + seconds * 1000;
  const started = (): Anchored<ChessState> => begin(initialChess(), T0);
  const move = (uci: string): ChessAction => ({ type: 'move', move: uci });

  // Mate in 2: e3h6, then h8g8 in reply, then d3g3.
  const twoMover = sample('chess-6KkcU');
  // Mate in 2 where the last move has two different checkmates.
  const twoMates = sample('chess-X1l0v');
  // Mate in 1 listed as a rook promotion, where promoting to a queen also mates.
  const rookOrQueen = sample('chess-y3KEX');

  it('answers a right first move with the opponent reply', () => {
    const result = applyChess(twoMover, RULES, started(), move('e3h6'), at(6));
    expect(result.accepted).toBe(true);
    expect(result.reply).toBe('h8g8');
    expect(result.live.snap.status).toBe('playing');
    expect(result.live.snap.state).toEqual({ moves: ['e3h6', 'h8g8'], wrong_moves: 0 });
    expect(result.live.snap.seconds).toBeCloseTo(6);
  });

  it('solves the puzzle on the mating move', () => {
    const first = applyChess(twoMover, RULES, started(), move('e3h6'), at(6)).live;
    const result = applyChess(twoMover, RULES, first, move('d3g3'), at(9.5));
    expect(result.accepted).toBe(true);
    expect(result.reply).toBeUndefined();
    expect(result.live.snap.status).toBe('solved');
    expect(result.live.snap.seconds).toBeCloseTo(9.5);
    expect(result.live.snap.state.moves).toEqual(['e3h6', 'h8g8', 'd3g3']);
  });

  it('adds 10 seconds for a wrong move and leaves the position alone', () => {
    const result = applyChess(twoMover, RULES, started(), move('d3g3'), at(4));
    expect(result.accepted).toBe(false);
    expect(result.reply).toBeUndefined();
    expect(result.live.snap.status).toBe('playing');
    expect(result.live.snap.penalty_seconds).toBe(10);
    expect(result.live.snap.seconds).toBeCloseTo(14);
    expect(result.live.snap.state).toEqual({ moves: [], wrong_moves: 1 });
  });

  it('does not accept the final move before its turn', () => {
    // d3g3 mates on move two, but on move one it is just a wrong move.
    const result = applyChess(twoMover, RULES, started(), move('d3g3'), at(1));
    expect(result.accepted).toBe(false);
  });

  it('accepts any checkmate on the last move', () => {
    expect(twoMates.accepted_final_moves).toEqual(['d2e4', 'd2f3']);
    for (const mate of twoMates.accepted_final_moves) {
      const first = applyChess(twoMates, RULES, started(), move('h6h5'), at(3)).live;
      const result = applyChess(twoMates, RULES, first, move(mate), at(5));
      expect(result.accepted).toBe(true);
      expect(result.live.snap.status).toBe('solved');
    }
  });

  it('accepts a checkmate that differs from the listed solution', () => {
    expect(rookOrQueen.solution).toEqual(['h7h8r']);
    const result = applyChess(rookOrQueen, RULES, started(), move('h7h8q'), at(2));
    expect(result.accepted).toBe(true);
    expect(result.live.snap.status).toBe('solved');
    // Promoting to a bishop is legal but does not mate.
    expect(applyChess(rookOrQueen, RULES, started(), move('h7h8b'), at(2)).accepted).toBe(false);
  });

  it('runs out of time at the limit and counts as the full 120 seconds', () => {
    const result = applyChess(twoMover, RULES, started(), move('e3h6'), at(120));
    expect(result.accepted).toBe(false);
    expect(result.live.snap.status).toBe('unsolved');
    expect(result.live.snap.seconds).toBe(120);
    expect(result.live.snap.state.moves).toEqual([]);
  });

  it('ends the game when penalties use up the time', () => {
    let live = started();
    for (let i = 1; i <= 11; i++) {
      const result = applyChess(twoMover, RULES, live, move('a2a3'), at(i));
      expect(result.accepted).toBe(false);
      live = result.live;
    }
    // 11 seconds of play and 11 penalties: 121 seconds.
    expect(live.snap.status).toBe('unsolved');
    expect(live.snap.seconds).toBe(120);
    expect(live.snap.state.wrong_moves).toBe(11);
    expect(live.snap.penalty_seconds).toBe(110);
  });

  it('treats a skip as running out of time', () => {
    const result = applyChess(twoMover, RULES, started(), { type: 'skip' }, at(7));
    expect(result.accepted).toBe(true);
    expect(result.live.snap.status).toBe('unsolved');
    expect(result.live.snap.seconds).toBe(120);
  });

  it('ignores everything once the game is over', () => {
    const over = applyChess(rookOrQueen, RULES, started(), move('h7h8q'), at(2)).live;
    const result = applyChess(rookOrQueen, RULES, over, move('h7h8q'), at(3));
    expect(result.accepted).toBe(false);
    expect(result.live).toBe(over);
  });

  it('never sends the solution to the screen', () => {
    for (let seed = 0; seed < 50; seed++) {
      const game = localChessGame(seededRng(seed));
      expect(Object.keys(game.puzzle).sort()).toEqual(['fen', 'game', 'mate_in', 'player']);
    }
  });
});
