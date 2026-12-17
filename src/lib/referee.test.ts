import { describe, expect, it } from 'vitest';
import { CHESS_SAMPLES, type ChessRecord, localChessGame } from '@/games/chess/judge';
import { localHanoiGame } from '@/games/hanoi/puzzles';
import { shortestPath } from '@/games/hanoi/rules';
import { localMathGame } from '@/games/math/puzzles';
import { answerOf } from '@/games/math/rules';
import { FakeTime } from '@/testing/fakeTime';
import { ContractError } from './contract';
import { readLocalOptions } from './options';
import { seededRng } from './random';
import { LocalReferee, withLatency } from './referee';

function sample(id: string): ChessRecord {
  const found = CHESS_SAMPLES.find((record) => record._id === id);
  if (found === undefined) {
    throw new Error(`No sample ${id}`);
  }
  return found;
}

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
