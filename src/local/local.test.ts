import { describe, expect, it } from 'vitest';
import { type Anchored, begin } from '@/lib/anchored';
import {
  type ChessAction,
  type ChessState,
  ContractError,
  type HanoiPuzzle,
  type MathPuzzle,
} from '@/lib/contract';
import { seededRng } from '@/lib/random';
import { minimumMoves, shortestPath } from '@/games/hanoi/rules';
import { answerOf } from '@/games/math/rules';
import { FakeTime } from '@/testing/fakeTime';
import {
  applyChess,
  CHESS_SAMPLES,
  type ChessRecord,
  type ChessRules,
  initialChess,
  localChessGame,
} from './chess';
import { generateHanoiPuzzle, hanoiPool, localHanoiGame } from './hanoi';
import { readLocalOptions } from './index';
import { generateMathPuzzle, localMathGame } from './math';
import { LocalReferee, withLatency } from './referee';

function sample(id: string): ChessRecord {
  const found = CHESS_SAMPLES.find((record) => record._id === id);
  if (found === undefined) {
    throw new Error(`No sample ${id}`);
  }
  return found;
}

describe('math puzzles', () => {
  const puzzles: MathPuzzle[] = [];
  for (let seed = 0; seed < 300; seed++) {
    puzzles.push(generateMathPuzzle(seededRng(seed)));
  }

  it('always has 3 additions, 3 subtractions, 2 multiplications and 2 divisions', () => {
    for (const puzzle of puzzles) {
      const counts = { '+': 0, '-': 0, '*': 0, '/': 0 };
      for (const question of puzzle.questions) {
        counts[question.op] += 1;
      }
      expect(counts).toEqual({ '+': 3, '-': 3, '*': 2, '/': 2 });
    }
  });

  it('only asks for positive whole numbers', () => {
    for (const puzzle of puzzles) {
      for (const question of puzzle.questions) {
        const answer = answerOf(question);
        expect(Number.isInteger(answer)).toBe(true);
        expect(answer).toBeGreaterThan(0);
      }
    }
  });

  it('keeps every number in its range', () => {
    for (const puzzle of puzzles) {
      for (const { a, op, b } of puzzle.questions) {
        if (op === '+') {
          expect(Math.min(a, b)).toBeGreaterThanOrEqual(2);
          expect(Math.max(a, b)).toBeLessThanOrEqual(100);
        } else if (op === '-') {
          // An addition in reverse: the number taken away and the answer are both 2 to 100.
          expect(b).toBeGreaterThanOrEqual(2);
          expect(b).toBeLessThanOrEqual(100);
          expect(a - b).toBeGreaterThanOrEqual(2);
          expect(a - b).toBeLessThanOrEqual(100);
        } else if (op === '*') {
          expect(Math.min(a, b)).toBeGreaterThanOrEqual(2);
          expect(Math.min(a, b)).toBeLessThanOrEqual(12);
          expect(Math.max(a, b)).toBeLessThanOrEqual(100);
        } else {
          // A multiplication in reverse: divide by 2 to 12 and get 2 to 100.
          expect(b).toBeGreaterThanOrEqual(2);
          expect(b).toBeLessThanOrEqual(12);
          expect(a / b).toBeGreaterThanOrEqual(2);
          expect(a / b).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it('never repeats a question and does not group the kinds together', () => {
    let grouped = 0;
    for (const puzzle of puzzles) {
      const keys = puzzle.questions.map((q) => `${q.a}${q.op}${q.b}`);
      expect(new Set(keys).size).toBe(10);
      if (puzzle.questions.map((q) => q.op).join('') === '+++---**//') {
        grouped += 1;
      }
    }
    expect(grouped).toBeLessThan(3);
  });

  it('gives the same puzzle for the same seed', () => {
    expect(generateMathPuzzle(seededRng(42))).toEqual(generateMathPuzzle(seededRng(42)));
    expect(generateMathPuzzle(seededRng(42))).not.toEqual(generateMathPuzzle(seededRng(43)));
  });
});

describe('hanoi puzzles', () => {
  it('has exactly the 413 puzzles the spec counts, in all 6 peg arrangements', () => {
    const pool = hanoiPool();
    expect(pool).toHaveLength(2478);

    const relabellings = [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ];
    const classes = new Set<string>();
    for (const puzzle of pool) {
      const versions: string[] = [];
      for (const pegs of relabellings) {
        const start = puzzle.start.map((peg) => pegs[peg]).join('');
        const target = puzzle.target.map((peg) => pegs[peg]).join('');
        versions.push(`${start}>${target}`);
      }
      classes.add(versions.sort()[0] as string);
    }
    expect(classes.size).toBe(413);
  });

  it('only holds 4-disk puzzles that need 8 to 12 moves, with the right minimum', () => {
    for (const puzzle of hanoiPool()) {
      expect(puzzle.start).toHaveLength(4);
      expect(puzzle.target).toHaveLength(4);
      expect(puzzle.minimum_moves).toBeGreaterThanOrEqual(8);
      expect(puzzle.minimum_moves).toBeLessThanOrEqual(12);
    }
    for (let seed = 0; seed < 200; seed++) {
      const puzzle: HanoiPuzzle = generateHanoiPuzzle(seededRng(seed));
      expect(minimumMoves(puzzle.start, puzzle.target)).toBe(puzzle.minimum_moves);
    }
  });

  it('gives the same puzzle for the same seed, as a fresh copy', () => {
    const first = generateHanoiPuzzle(seededRng(7));
    const second = generateHanoiPuzzle(seededRng(7));
    expect(first).toEqual(second);
    expect(first.start).not.toBe(second.start);
  });
});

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

describe('local referee', () => {
  it('hides the puzzle until start, then starts the clock', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localMathGame(seededRng(1)), time);
    const before = await referee.sync();
    expect(before.status).toBe('waiting');
    expect(before.started_at).toBeNull();

    const reply = await referee.start();
    expect(reply.status).toBe('playing');
    expect(reply.started_at).toBe('2026-12-17T15:00:00.000Z');
    expect(reply.seconds).toBe(0);
    expect(reply.puzzle.questions).toHaveLength(10);
  });

  it('does not restart the clock when started twice', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localHanoiGame(seededRng(1)), time);
    const first = await referee.start();
    time.jump(12.5);
    const second = await referee.start();
    expect(second.started_at).toBe(first.started_at);
    expect(second.seconds).toBe(12.5);
    expect(second.puzzle).toEqual(first.puzzle);
  });

  it('refuses actions before the game has started', async () => {
    const referee = new LocalReferee(localHanoiGame(seededRng(1)), new FakeTime());
    await expect(referee.act({ seq: 1, type: 'skip' })).rejects.toMatchObject({
      status: 409,
      code: 'game_not_started',
    });
  });

  it('counts an action once when it is sent twice', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localChessGame(seededRng(3), [sample('chess-6KkcU')]), time);
    await referee.start();
    time.jump(4);
    const first = await referee.act({ seq: 1, type: 'move', move: 'a2a3' });
    time.jump(4);
    const again = await referee.act({ seq: 1, type: 'move', move: 'a2a3' });
    expect(first.penalty_seconds).toBe(10);
    expect(again).toEqual(first);
    const now = await referee.sync();
    expect(now.penalty_seconds).toBe(10);
    expect(now.state.wrong_moves).toBe(1);
  });

  it('refuses actions that arrive out of order', async () => {
    const referee = new LocalReferee(localChessGame(seededRng(3)), new FakeTime());
    await referee.start();
    await expect(referee.act({ seq: 2, type: 'skip' })).rejects.toBeInstanceOf(ContractError);
    await expect(referee.act({ seq: 2, type: 'skip' })).rejects.toMatchObject({ status: 400 });
  });

  it('closes a game whose time ran out when someone asks', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localChessGame(seededRng(3)), time);
    await referee.start();
    time.jump(119.99);
    expect((await referee.sync()).status).toBe('playing');
    time.jump(0.01);
    const closed = await referee.sync();
    expect(closed.status).toBe('unsolved');
    expect(closed.seconds).toBe(120);
  });

  it('reports times to a hundredth of a second', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localMathGame(seededRng(5)), time);
    const { puzzle } = await referee.start();
    time.jump(3.14159);
    const first = puzzle.questions[0];
    if (first === undefined) {
      throw new Error('The puzzle has no questions');
    }
    const reply = await referee.act({
      seq: 1,
      type: 'answer',
      question: 0,
      value: answerOf(first),
    });
    expect(reply.accepted).toBe(true);
    expect(reply.seconds).toBe(3.14);
    expect(reply.state.results).toEqual([{ seconds: 3.14, outcome: 'answered' }]);
    time.jump(1.23456);
    const later = await referee.sync();
    expect(later.seconds).toBe(4.37);
    expect(later.state.question_elapsed).toBe(1.23);
  });

  it('plays a whole Hanoi game through to a solved result', async () => {
    const time = new FakeTime();
    const referee = new LocalReferee(localHanoiGame(seededRng(11)), time);
    const { puzzle } = await referee.start();
    let seq = 0;
    let last = await referee.sync();
    for (const step of shortestPath(puzzle.start, puzzle.target)) {
      time.jump(1.5);
      seq += 1;
      last = await referee.act({ seq, type: 'move', from: step.from, to: step.to });
    }
    expect(last.status).toBe('solved');
    expect(last.penalty_seconds).toBe(0);
    expect(last.seconds).toBe(puzzle.minimum_moves * 1.5);
    expect(last.state.disks).toEqual(puzzle.target);
  });

  it('passes on a 400 for an illegal Hanoi move without losing its place', async () => {
    const referee = new LocalReferee(localHanoiGame(seededRng(11)), new FakeTime());
    await referee.start();
    await expect(referee.act({ seq: 1, type: 'move', from: 0, to: 0 })).rejects.toMatchObject({
      status: 400,
      code: 'illegal_move',
    });
    // The refused action was not counted, so the next one still uses the same number.
    const reply = await referee.act({ seq: 1, type: 'skip' });
    expect(reply.status).toBe('unsolved');
  });
});

describe('pretend network delay', () => {
  it('holds back each reply for the whole round trip', async () => {
    const time = new FakeTime();
    const referee = withLatency(new LocalReferee(localHanoiGame(seededRng(2)), time), 200, time);
    let reply: unknown = null;
    void referee.start().then((value) => {
      reply = value;
    });
    await time.advance(0.199);
    expect(reply).toBeNull();
    await time.advance(0.002);
    expect(reply).not.toBeNull();
  });

  it('starts the clock when the request arrives, not when it was sent', async () => {
    const time = new FakeTime();
    const referee = withLatency(new LocalReferee(localHanoiGame(seededRng(2)), time), 200, time);
    const pending = referee.start();
    await time.advance(0.2);
    const reply = await pending;
    expect(reply.started_at).toBe('2026-12-17T15:00:00.100Z');
  });

  it('adds nothing when the delay is zero', () => {
    const inner = new LocalReferee(localHanoiGame(seededRng(2)), new FakeTime());
    expect(withLatency(inner, 0)).toBe(inner);
  });
});

describe('testing switches in the address', () => {
  it('uses the seed from the address and moves on with each new game', () => {
    expect(readLocalOptions('?seed=7', 0)).toEqual({ seed: 7, latencyMs: 0 });
    expect(readLocalOptions('?seed=7', 2)).toEqual({ seed: 9, latencyMs: 0 });
    expect(readLocalOptions('?seed=7&latency=250', 0)).toEqual({ seed: 7, latencyMs: 250 });
  });

  it('picks a random puzzle when no seed is given', () => {
    const first = readLocalOptions('', 0);
    expect(Number.isInteger(first.seed)).toBe(true);
    expect(first.seed).toBeGreaterThanOrEqual(0);
    expect(first.latencyMs).toBe(0);
  });

  it('ignores values that are not whole numbers and caps the delay', () => {
    expect(readLocalOptions('?latency=abc', 0).latencyMs).toBe(0);
    expect(readLocalOptions('?latency=-5', 0).latencyMs).toBe(0);
    expect(readLocalOptions('?latency=999999', 0).latencyMs).toBe(5000);
    expect(readLocalOptions('?seed=1.5', 1).seed).not.toBe(2.5);
  });
});
