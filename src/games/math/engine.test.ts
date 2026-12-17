import { describe, expect, it } from 'vitest';
import { type Anchored, begin } from '@/lib/anchored';
import type { MathAction, MathPuzzle, MathState } from '@/lib/contract';
import {
  applyMath,
  initialMath,
  mathDeadline,
  type MathRules,
  questionElapsed,
  settleMath,
  wireMath,
} from './engine';
import { answerOf, formatQuestion, speakQuestion } from './rules';

const RULES: MathRules = { questionSeconds: 15, graceSeconds: 1 };
const T0 = 1_000_000;

/** Ten questions whose answers are 11, 12, ... 20. */
const PUZZLE: MathPuzzle = {
  game: 'math',
  questions: Array.from({ length: 10 }, (_, i) => ({ a: 10, op: '+' as const, b: i + 1 })),
};

const at = (seconds: number) => T0 + seconds * 1000;
const started = (): Anchored<MathState> => begin(initialMath(), T0);
const answer = (question: number): MathAction => ({
  type: 'answer',
  question,
  value: 11 + question,
});

function play(live: Anchored<MathState>, action: MathAction, seconds: number) {
  return applyMath(PUZZLE, RULES, live, action, at(seconds));
}

describe('math rules', () => {
  it('works out the answer for every kind of question', () => {
    expect(answerOf({ a: 47, op: '+', b: 38 })).toBe(85);
    expect(answerOf({ a: 85, op: '-', b: 47 })).toBe(38);
    expect(answerOf({ a: 9, op: '*', b: 47 })).toBe(423);
    expect(answerOf({ a: 216, op: '/', b: 4 })).toBe(54);
  });

  it('shows real maths signs, not keyboard ones', () => {
    expect(formatQuestion({ a: 85, op: '-', b: 47 })).toBe('85 − 47');
    expect(formatQuestion({ a: 9, op: '*', b: 47 })).toBe('9 × 47');
    expect(formatQuestion({ a: 216, op: '/', b: 4 })).toBe('216 ÷ 4');
    expect(speakQuestion({ a: 216, op: '/', b: 4 })).toBe('216 divided by 4');
  });
});

describe('math engine', () => {
  it('does nothing before the game starts', () => {
    const waiting: Anchored<MathState> = { snap: initialMath(), at: T0 };
    const result = play(waiting, answer(0), 3);
    expect(result.accepted).toBe(false);
    expect(result.live).toBe(waiting);
    expect(mathDeadline(RULES, waiting)).toBeNull();
  });

  it('moves on when the right answer arrives and records how long it took', () => {
    const result = play(started(), answer(0), 3.2);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.state).toEqual({
      question: 1,
      question_elapsed: 0,
      results: [{ seconds: 3.2, outcome: 'answered' }],
    });
    expect(result.live.snap.status).toBe('playing');
    expect(result.live.snap.seconds).toBeCloseTo(3.2);
    expect(result.live.at).toBe(at(3.2));
  });

  it('starts the next question the moment the previous one was answered', () => {
    const first = play(started(), answer(0), 3.2).live;
    expect(questionElapsed(first, at(5.2))).toBeCloseTo(2);
    expect(mathDeadline(RULES, first)).toBe(at(18.2));
    const second = play(first, answer(1), 7.7).live;
    expect(second.snap.state.results[1]).toEqual({ seconds: 4.5, outcome: 'answered' });
  });

  it('ignores a wrong answer, which costs nothing but time', () => {
    const live = started();
    const result = play(live, { type: 'answer', question: 0, value: 99 }, 4);
    expect(result.accepted).toBe(false);
    expect(result.live).toBe(live);
  });

  it('ignores an answer to a question that is already closed', () => {
    const first = play(started(), answer(0), 2).live;
    const result = play(first, answer(0), 3);
    expect(result.accepted).toBe(false);
    expect(result.live).toBe(first);
  });

  it('closes a question that runs out at its full 15 seconds', () => {
    const live = started();
    expect(settleMath(PUZZLE, RULES, live, at(14.99))).toBe(live);
    const settled = settleMath(PUZZLE, RULES, live, at(15));
    expect(settled.snap.state.results).toEqual([{ seconds: 15, outcome: 'timed_out' }]);
    expect(settled.snap.state.question).toBe(1);
    expect(settled.snap.state.question_elapsed).toBe(0);
  });

  it('starts the next question at the moment the time ran out, not when someone looked', () => {
    const settled = settleMath(PUZZLE, RULES, started(), at(21));
    expect(settled.snap.state.question).toBe(1);
    expect(settled.snap.state.question_elapsed).toBeCloseTo(6);
    expect(settled.snap.seconds).toBeCloseTo(21);
    expect(mathDeadline(RULES, settled)).toBe(at(30));
  });

  it('closes several questions in one go after a long absence', () => {
    const settled = settleMath(PUZZLE, RULES, started(), at(47));
    expect(settled.snap.state.question).toBe(3);
    expect(settled.snap.state.question_elapsed).toBeCloseTo(2);
    expect(settled.snap.state.results.map((r) => r.outcome)).toEqual([
      'timed_out',
      'timed_out',
      'timed_out',
    ]);
  });

  it('finishes at 150 seconds when nobody answers, and still counts as done', () => {
    const settled = settleMath(PUZZLE, RULES, started(), at(1000));
    expect(settled.snap.status).toBe('solved');
    expect(settled.snap.seconds).toBe(150);
    expect(settled.snap.state.question).toBe(10);
    expect(settled.snap.state.results).toHaveLength(10);
    expect(mathDeadline(RULES, settled)).toBeNull();
  });

  it('accepts an answer for the open question after earlier ones ran out', () => {
    // Questions 0 and 1 ran out at 15s and 30s, so question 2 has been open for 1.5s.
    const result = play(started(), answer(2), 31.5);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.state.results).toEqual([
      { seconds: 15, outcome: 'timed_out' },
      { seconds: 15, outcome: 'timed_out' },
      { seconds: 1.5, outcome: 'answered' },
    ]);
  });

  it('counts an answer up to 1 second late, as the full 15 seconds', () => {
    const result = play(started(), answer(0), 15.8);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.state.results).toEqual([{ seconds: 15, outcome: 'answered' }]);
    // The next question starts when the late answer arrived.
    expect(result.live.snap.state.question_elapsed).toBe(0);
    expect(result.live.at).toBe(at(15.8));
  });

  it('refuses an answer that is more than 1 second late', () => {
    const result = play(started(), answer(0), 16.2);
    expect(result.accepted).toBe(false);
    expect(result.live.snap.state.results).toEqual([{ seconds: 15, outcome: 'timed_out' }]);
    expect(result.live.snap.state.question_elapsed).toBeCloseTo(1.2);
  });

  it('charges a skipped question its full 15 seconds and moves on at once', () => {
    const result = play(started(), { type: 'skip', question: 0 }, 2);
    expect(result.accepted).toBe(true);
    expect(result.live.snap.state.results).toEqual([{ seconds: 15, outcome: 'skipped' }]);
    expect(result.live.snap.state.question).toBe(1);
    expect(result.live.snap.seconds).toBe(15);
    expect(mathDeadline(RULES, result.live)).toBe(at(17));
  });

  it('never lets a late skip hit the next question', () => {
    // The skip was meant for question 0, which ran out before it arrived.
    const result = play(started(), { type: 'skip', question: 0 }, 17);
    expect(result.accepted).toBe(false);
    expect(result.live.snap.state.results).toEqual([{ seconds: 15, outcome: 'timed_out' }]);
    expect(result.live.snap.state.question).toBe(1);
  });

  it('adds the ten question times up into the game time', () => {
    let live = started();
    let clock = 0;
    for (let question = 0; question < 10; question++) {
      clock += 2.5;
      live = play(live, answer(question), clock).live;
    }
    expect(live.snap.status).toBe('solved');
    expect(live.snap.seconds).toBe(25);
    expect(live.snap.penalty_seconds).toBe(0);
    expect(live.snap.state.question).toBe(10);
    // Nothing more can happen.
    expect(play(live, answer(9), 40).accepted).toBe(false);
    expect(settleMath(PUZZLE, RULES, live, at(999))).toBe(live);
  });

  it('keeps question times to a hundredth so they add up exactly', () => {
    let live = started();
    live = play(live, answer(0), 1.234).live;
    live = play(live, answer(1), 2.468).live;
    expect(live.snap.state.results.map((r) => r.seconds)).toEqual([1.23, 1.23]);
    const sent = wireMath({ ...live.snap, seconds: 2.4600001 });
    expect(sent.seconds).toBe(2.46);
  });

  it('rounds the open question when a snapshot is sent', () => {
    const live = play(started(), answer(0), 3).live;
    const sent = wireMath({
      ...live.snap,
      seconds: 4.23456,
      state: { ...live.snap.state, question_elapsed: 1.23456 },
    });
    expect(sent.seconds).toBe(4.23);
    expect(sent.state.question_elapsed).toBe(1.23);
  });
});
