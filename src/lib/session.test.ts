import { describe, expect, it } from 'vitest';
import chess from '@/games/chess/game';
import { CHESS_SAMPLES, localChessGame } from '@/games/chess/judge';
import hanoi from '@/games/hanoi/game';
import { localHanoiGame } from '@/games/hanoi/puzzles';
import { shortestPath } from '@/games/hanoi/rules';
import math from '@/games/math/game';
import { localMathGame } from '@/games/math/puzzles';
import { answerOf } from '@/games/math/rules';
import type { MathPuzzle, MathState } from '@/games/math/types';
import { FakeTime, flush } from '@/testing/fakeTime';
import { secondsUsed } from './anchored';
import type { TimerHandle, Timers } from './clock';
import { ContractError, type Referee, type Sequenced } from './contract';
import { connectSession } from './createSession';
import { seededRng } from './random';
import { LocalReferee, withLatency } from './referee';
import type { SessionState } from './session';

/**
 * These tests run real games against the referee with a clock the test controls.
 * Most of them also run with a slow connection, because that is where the screen and the referee can disagree.
 */

const LATENCIES = [0, 300];

function mathSetup(latencyMs: number) {
  const time = new FakeTime();
  const local = new LocalReferee(localMathGame(seededRng(21)), time);
  const session = connectSession(math, withLatency(local, latencyMs, time), {
    clock: time,
    timers: time,
  });
  session.attach();
  return { time, local, session };
}

function hanoiSetup(latencyMs: number) {
  const time = new FakeTime();
  const local = new LocalReferee(localHanoiGame(seededRng(21)), time);
  const session = connectSession(hanoi, withLatency(local, latencyMs, time), {
    clock: time,
    timers: time,
  });
  session.attach();
  return { time, local, session };
}

function chessSetup(latencyMs: number, sampleId = 'chess-6KkcU') {
  const time = new FakeTime();
  const record = CHESS_SAMPLES.find((sample) => sample._id === sampleId);
  if (record === undefined) {
    throw new Error(`No sample ${sampleId}`);
  }
  const local = new LocalReferee(localChessGame(seededRng(1), [record]), time);
  const session = connectSession(chess, withLatency(local, latencyMs, time), {
    clock: time,
    timers: time,
  });
  session.attach();
  return { time, local, session, record };
}

function playing<P, S>(state: SessionState<P, S>) {
  if (state.puzzle === null || state.live === null) {
    throw new Error(`Expected a running game, but the phase is ${state.phase}`);
  }
  return { puzzle: state.puzzle, live: state.live };
}

function mathAnswer(puzzle: MathPuzzle, question: number) {
  const asked = puzzle.questions[question];
  if (asked === undefined) {
    throw new Error(`No question ${question}`);
  }
  return { type: 'answer' as const, question, value: answerOf(asked) };
}

describe.each(LATENCIES)('a math session with %ims of network delay', (latencyMs) => {
  const delay = latencyMs / 1000;

  it('shows nothing until the referee has started the clock', async () => {
    const { time, session } = mathSetup(latencyMs);
    expect(session.getState()).toMatchObject({ phase: 'idle', puzzle: null, live: null });
    void session.start();
    if (latencyMs > 0) {
      expect(session.getState().phase).toBe('starting');
      await time.advance(delay / 2);
      expect(session.getState().puzzle).toBeNull();
    }
    await time.advance(delay);
    const state = session.getState();
    expect(state.phase).toBe('playing');
    expect(state.puzzle?.questions).toHaveLength(10);
    expect(state.live?.snap.state.question).toBe(0);
    expect(state.pending).toBe(0);
  });

  it('moves to the next question at once, before the referee replies', async () => {
    const { time, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay + 2);
    const { puzzle } = playing(session.getState());

    void session.send(mathAnswer(puzzle, 0));
    expect(playing(session.getState()).live.snap.state.question).toBe(1);
    if (latencyMs > 0) {
      expect(session.getState().pending).toBe(1);
    }

    await time.advance(delay + 0.01);
    const { live } = playing(session.getState());
    expect(session.getState().pending).toBe(0);
    expect(live.snap.state.question).toBe(1);
    expect(live.snap.state.results).toHaveLength(1);
    expect(live.snap.state.results[0]?.outcome).toBe('answered');
  });

  it('does not send a wrong answer', async () => {
    const { time, local, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay + 1);
    const before = session.getState();
    const reply = await session.send({ type: 'answer', question: 0, value: -1 });
    expect(reply).toBeNull();
    expect(session.getState()).toBe(before);
    await time.advance(delay + 0.01);
    expect((await local.sync()).state.results).toEqual([]);
  });

  it('moves on by itself when a question runs out, and the referee agrees', async () => {
    const { time, local, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    await time.advance(14.9);
    expect(playing(session.getState()).live.snap.state.question).toBe(0);

    await time.advance(0.2 + delay);
    const { live } = playing(session.getState());
    expect(live.snap.state.question).toBe(1);
    expect(live.snap.state.results).toEqual([{ seconds: 15, outcome: 'timed_out' }]);
    expect(session.getState().pending).toBe(0);
    expect((await local.sync()).state.results).toEqual([{ seconds: 15, outcome: 'timed_out' }]);
  });

  it('skips the open question for its full 15 seconds', async () => {
    const { time, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay + 3);
    void session.send({ type: 'skip', question: 0 });
    expect(playing(session.getState()).live.snap.state.question).toBe(1);
    await time.advance(delay + 0.01);
    const { live } = playing(session.getState());
    expect(live.snap.state.results).toEqual([{ seconds: 15, outcome: 'skipped' }]);
  });

  it('plays a whole game and only calls it finished once the referee confirms', async () => {
    const { time, local, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    const { puzzle } = playing(session.getState());

    for (let question = 0; question < 10; question++) {
      await time.advance(2);
      void session.send(mathAnswer(puzzle, question));
    }
    // The screen already knows every question is answered.
    expect(playing(session.getState()).live.snap.status).toBe('solved');
    if (latencyMs > 0) {
      expect(session.getState().phase).toBe('playing');
    }

    await time.advance(delay + 0.01);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(state.pending).toBe(0);
    const truth = await local.sync();
    expect(playing(state).live.snap).toEqual(truth);
    expect(truth.status).toBe('solved');
    expect(truth.state.results).toHaveLength(10);
    // Ten answers two seconds apart, measured by the referee when each one arrived.
    // The referee's clock starts before the puzzle reaches the screen, so one network delay is included.
    expect(truth.seconds).toBeCloseTo(20 + delay, 1);
    expect(time.timerCount).toBe(0);
  });

  it('keeps the screen ahead while several replies are on their way, then matches the referee', async () => {
    const { time, local, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay + 1);
    const { puzzle } = playing(session.getState());

    void session.send(mathAnswer(puzzle, 0));
    await time.advance(0.05);
    void session.send(mathAnswer(puzzle, 1));
    await time.advance(0.05);
    void session.send(mathAnswer(puzzle, 2));
    // Never steps back to an earlier question while replies trickle in.
    for (let step = 0; step < 40; step++) {
      await time.advance(0.05);
      expect(playing(session.getState()).live.snap.state.question).toBe(3);
    }
    expect(session.getState().pending).toBe(0);
    const truth = await local.sync();
    expect(truth.state.question).toBe(3);
    expect(playing(session.getState()).live.snap.state.results).toEqual(truth.state.results);
  });

  it('catches up after the page was hidden for a long time', async () => {
    const { time, local, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay + 1);

    session.detach();
    expect(time.timerCount).toBe(0);
    await time.advance(50);
    // Nothing happened on screen while it was hidden.
    expect(playing(session.getState()).live.snap.state.question).toBe(0);

    session.attach();
    await time.advance(delay + 0.01);
    const { live } = playing(session.getState());
    // 51 seconds after the start: three questions ran out and the fourth is open.
    expect(live.snap.state.question).toBe(3);
    expect(live.snap.state.results.map((result) => result.outcome)).toEqual([
      'timed_out',
      'timed_out',
      'timed_out',
    ]);
    expect((await local.sync()).state.question).toBe(3);
  });

  it('finishes by itself at 150 seconds when the player walks away', async () => {
    const { time, session } = mathSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    await time.advance(150 + delay + 1);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(playing(state).live.snap.seconds).toBe(150);
    expect(playing(state).live.snap.status).toBe('solved');
    expect(time.timerCount).toBe(0);
  });
});

describe.each(LATENCIES)('a hanoi session with %ims of network delay', (latencyMs) => {
  const delay = latencyMs / 1000;

  it('moves the disk at once and ends up agreeing with the referee', async () => {
    const { time, local, session } = hanoiSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    const { puzzle } = playing(session.getState());
    const path = shortestPath(puzzle.start, puzzle.target);

    for (const [index, step] of path.entries()) {
      await time.advance(1);
      void session.send({ type: 'move', from: step.from, to: step.to });
      expect(playing(session.getState()).live.snap.state.moves).toBe(index + 1);
    }
    expect(playing(session.getState()).live.snap.status).toBe('solved');
    expect(playing(session.getState()).live.snap.state.disks).toEqual(puzzle.target);

    await time.advance(delay + 0.01);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    const truth = await local.sync();
    expect(playing(state).live.snap).toEqual(truth);
    expect(truth.penalty_seconds).toBe(0);
    expect(truth.seconds).toBeCloseTo(puzzle.minimum_moves + delay, 1);
  });

  it('shows the penalty for an extra move straight away', async () => {
    const { time, session } = hanoiSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    const { puzzle } = playing(session.getState());
    const first = shortestPath(puzzle.start, puzzle.target)[0];
    if (first === undefined) {
      throw new Error('The puzzle needs no moves');
    }
    // Move the same disk back and forth until the free moves are used up.
    for (let made = 0; made < puzzle.minimum_moves + 1; made++) {
      const forward = made % 2 === 0;
      void session.send({
        type: 'move',
        from: forward ? first.from : first.to,
        to: forward ? first.to : first.from,
      });
    }
    expect(playing(session.getState()).live.snap.penalty_seconds).toBe(2);
    // Actions go out one at a time, so each one needs its own round trip.
    await time.advance((puzzle.minimum_moves + 1) * delay + 0.01);
    expect(playing(session.getState()).live.snap.penalty_seconds).toBe(2);
    expect(session.getState().pending).toBe(0);
  });

  it('ends unsolved at 120 seconds without any click', async () => {
    const { time, local, session } = hanoiSetup(latencyMs);
    void session.start();
    await time.advance(delay);
    await time.advance(119.5);
    expect(session.getState().phase).toBe('playing');
    await time.advance(0.6 + delay * 2);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(playing(state).live.snap.status).toBe('unsolved');
    expect(playing(state).live.snap.seconds).toBe(120);
    expect((await local.sync()).status).toBe('unsolved');
    expect(time.timerCount).toBe(0);
  });

  it('gives up on a skip and counts the full 120 seconds', async () => {
    const { time, session } = hanoiSetup(latencyMs);
    void session.start();
    await time.advance(delay + 5);
    const reply = session.send({ type: 'skip' });
    await time.advance(delay + 0.01);
    expect((await reply)?.status).toBe('unsolved');
    expect(session.getState().phase).toBe('finished');
    expect(playing(session.getState()).live.snap.seconds).toBe(120);
  });
});

describe.each(LATENCIES)('a chess session with %ims of network delay', (latencyMs) => {
  const delay = latencyMs / 1000;

  it('waits for the referee before showing anything new', async () => {
    const { time, session } = chessSetup(latencyMs);
    void session.start();
    await time.advance(delay + 4);
    const before = playing(session.getState()).live;

    const pending = session.send({ type: 'move', move: 'e3h6' });
    expect(playing(session.getState()).live).toBe(before);
    await time.advance(delay + 0.01);
    const reply = await pending;
    expect(reply).toMatchObject({ accepted: true, reply: 'h8g8', status: 'playing' });
    expect(playing(session.getState()).live.snap.state.moves).toEqual(['e3h6', 'h8g8']);
  });

  it('adds the penalty when the referee says the move was wrong', async () => {
    const { time, session } = chessSetup(latencyMs);
    void session.start();
    await time.advance(delay + 4);
    const pending = session.send({ type: 'move', move: 'a2a3' });
    await time.advance(delay + 0.01);
    const reply = await pending;
    expect(reply).toMatchObject({ accepted: false, penalty_seconds: 10 });
    const { live } = playing(session.getState());
    expect(live.snap.state).toEqual({ moves: [], wrong_moves: 1 });
    // About 4 seconds of play plus the 10 second penalty.
    expect(secondsUsed(live, time.now())).toBeGreaterThanOrEqual(14);
    expect(secondsUsed(live, time.now())).toBeLessThan(14.5 + delay);
  });

  it('finishes on the mating move', async () => {
    const { time, session, record } = chessSetup(latencyMs);
    void session.start();
    await time.advance(delay + 2);
    void session.send({ type: 'move', move: record.solution[0] as string });
    await time.advance(delay + 1);
    void session.send({ type: 'move', move: record.solution[2] as string });
    await time.advance(delay + 0.01);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(playing(state).live.snap.status).toBe('solved');
    expect(playing(state).live.snap.state.moves).toEqual(record.solution);
    expect(time.timerCount).toBe(0);
  });

  it('ends unsolved when the time runs out, with a wrong move bringing the end closer', async () => {
    const { time, session } = chessSetup(latencyMs);
    void session.start();
    await time.advance(delay + 5);
    void session.send({ type: 'move', move: 'a2a3' });
    await time.advance(delay + 0.01);
    // 10 seconds of penalty: the game now ends 110 seconds after the start.
    await time.advance(104);
    expect(session.getState().phase).toBe('playing');
    await time.advance(1.5 + delay * 2);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(playing(state).live.snap).toMatchObject({ status: 'unsolved', seconds: 120 });
  });

  it('does not send anything once the game is over', async () => {
    const { time, session } = chessSetup(latencyMs);
    void session.start();
    await time.advance(delay + 1);
    void session.send({ type: 'skip' });
    await time.advance(delay + 0.01);
    expect(session.getState().phase).toBe('finished');
    expect(await session.send({ type: 'move', move: 'e3h6' })).toBeNull();
    await session.sync();
    expect(session.getState().pending).toBe(0);
  });
});

describe('a session in general', () => {
  it('ignores actions before the game has started', async () => {
    const { session } = mathSetup(0);
    expect(await session.send({ type: 'skip', question: 0 })).toBeNull();
    expect(session.getState().phase).toBe('idle');
  });

  it('starts only once', async () => {
    const { time, local, session } = mathSetup(0);
    await session.start();
    const first = playing(session.getState()).live.snap.started_at;
    time.jump(5);
    await session.start();
    expect(playing(session.getState()).live.snap.started_at).toBe(first);
    expect((await local.sync()).started_at).toBe(first);
  });

  it('tells its listeners about every change and keeps the state object stable in between', async () => {
    const { time, session } = mathSetup(0);
    let calls = 0;
    const unsubscribe = session.subscribe(() => {
      calls += 1;
    });
    await session.start();
    expect(calls).toBeGreaterThan(0);
    const seen = session.getState();
    expect(session.getState()).toBe(seen);
    unsubscribe();
    const before = calls;
    await time.advance(16);
    expect(calls).toBe(before);
    expect(session.getState()).not.toBe(seen);
  });

  it('does not watch the clock until it is attached', async () => {
    const time = new FakeTime();
    const local = new LocalReferee(localMathGame(seededRng(21)), time);
    const session = connectSession(math, local, { clock: time, timers: time });
    await session.start();
    expect(time.timerCount).toBe(0);
    session.attach();
    expect(time.timerCount).toBe(1);
    session.attach();
    expect(time.timerCount).toBe(1);
    session.detach();
    expect(time.timerCount).toBe(0);
  });

  it('stops and reports the problem when the referee fails', async () => {
    const time = new FakeTime();
    const local = new LocalReferee(localMathGame(seededRng(21)), time);
    let broken = false;
    const flaky: Referee<MathPuzzle, MathState, { type: string }> = {
      start: () => local.start(),
      sync: () => local.sync(),
      act: (action) => {
        if (broken) {
          return Promise.reject(
            new ContractError(404, 'no_such_run', 'This run no longer exists.'),
          );
        }
        return local.act(action as Sequenced<never>);
      },
    };
    const session = connectSession(math, flaky as never, { clock: time, timers: time });
    session.attach();
    await session.start();
    const { puzzle } = playing(session.getState());

    broken = true;
    const reply = await session.send(mathAnswer(puzzle, 0));
    expect(reply).toBeNull();
    const state = session.getState();
    expect(state.phase).toBe('failed');
    expect(state.error).toBe('This run no longer exists.');
    expect(state.pending).toBe(0);
    expect(time.timerCount).toBe(0);
    // A failed session stays failed.
    expect(await session.send(mathAnswer(puzzle, 1))).toBeNull();
    await time.advance(30);
    expect(session.getState().phase).toBe('failed');
  });

  it('reports a failed start', async () => {
    const time = new FakeTime();
    const dead: Referee<MathPuzzle, MathState, never> = {
      start: () => Promise.reject(new Error('The backend is not answering.')),
      act: () => Promise.reject(new Error('unused')),
      sync: () => Promise.reject(new Error('unused')),
    };
    const session = connectSession(math, dead as never, { clock: time, timers: time });
    await session.start();
    expect(session.getState()).toMatchObject({
      phase: 'failed',
      error: 'The backend is not answering.',
      puzzle: null,
    });
  });

  it('waits out the rest when a timer fires too early', async () => {
    const time = new FakeTime();
    // These timers fire 1% before they are due. Real ones occasionally do it by a hair.
    const early: Timers = {
      set: (callback, delayMs): TimerHandle => time.set(callback, delayMs * 0.99),
      clear: (handle) => time.clear(handle),
    };
    const local = new LocalReferee(localChessGame(seededRng(1)), time);
    let syncs = 0;
    const counting = {
      start: () => local.start(),
      act: local.act.bind(local),
      sync: () => {
        syncs += 1;
        return local.sync();
      },
    };
    const session = connectSession(chess, counting, { clock: time, timers: early });
    session.attach();
    await session.start();
    await time.advance(119.99);
    expect(syncs).toBe(0);
    expect(session.getState().phase).toBe('playing');
    await time.advance(0.02);
    expect(syncs).toBe(1);
    expect(session.getState().phase).toBe('finished');
  });

  it('handles a deadline that passed while a move was still on its way', async () => {
    const { time, session } = chessSetup(400);
    void session.start();
    await time.advance(0.4);
    // The referee started its clock 0.2s into the test, so its limit falls at 120.2s.
    // The screen learnt of the start 0.2s later and thinks there is time until 120.4s.
    // A move made at 120.1s looks in time on screen but reaches the referee at 120.3s.
    await time.advance(119.7);
    const pending = session.send({ type: 'move', move: 'e3h6' });
    await time.advance(2);
    await flush();
    expect((await pending)?.accepted).toBe(false);
    const state = session.getState();
    expect(state.phase).toBe('finished');
    expect(state.pending).toBe(0);
    expect(playing(state).live.snap).toMatchObject({ status: 'unsolved', seconds: 120 });
  });
});
