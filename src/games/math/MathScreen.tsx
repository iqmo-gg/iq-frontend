'use client';

import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import type { Anchored } from '@/lib/anchored';
import type { MathAction, MathPuzzle, MathResult, MathState } from '@/lib/contract';
import { formatCountdown, formatResult } from '@/lib/format';
import { localMathReferee } from '@/local';
import { MATH_INFO } from '../info';
import { createMathSession } from '../sessions';
import { GameShell, type GameView, type SkipOffer } from '../shell/GameShell';
import { useFrame } from '../shell/useFrame';
import { questionElapsed } from './engine';
import styles from './math.module.css';
import { answerOf, formatQuestion, speakQuestion } from './rules';

type MathView = GameView<MathPuzzle, MathState, MathAction>;

/** The longest answer is four digits, so anything beyond six is a slip of the hand. */
const MAX_DIGITS = 6;

export function MathScreen() {
  return (
    <GameShell
      info={MATH_INFO}
      createSession={(options) => createMathSession(localMathReferee(options))}
      solvedLabel="Finished"
      board={(view) => <Board view={view} />}
      facts={() => null}
      skip={offerSkip}
      outcome={(view) => <Tally results={view.live.snap.state.results} />}
    />
  );
}

/** Skipping costs the open question its full time, so one click is enough. */
function offerSkip(view: MathView): SkipOffer<MathAction> {
  return {
    label: `Skip question (counts as ${MATH_INFO.question_seconds}s)`,
    warning: null,
    action: { type: 'skip', question: view.live.snap.state.question },
  };
}

function Board({ view }: { view: MathView }) {
  if (view.finished) {
    return <Results view={view} />;
  }
  if (view.live.snap.status !== 'playing') {
    // Every question is closed, and the referee's reply with the final time is on its way.
    return <p className={styles.progress}>Adding up your time...</p>;
  }
  return <Question view={view} />;
}

function Question({ view }: { view: MathView }) {
  const { session, puzzle, live, playable } = view;
  const total = puzzle.questions.length;
  const index = Math.min(live.snap.state.question, total - 1);
  const question = puzzle.questions[index];
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  // What is typed belongs to one question, so it empties by itself when the question changes.
  const [entry, setEntry] = useState({ question: 0, text: '' });
  const text = entry.question === index ? entry.text : '';

  useEffect(() => {
    if (playable) {
      input.current?.focus();
    }
  }, [index, playable]);

  if (question === undefined) {
    return null;
  }

  const type = (event: ChangeEvent<HTMLInputElement>) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, MAX_DIGITS);
    if (playable && digits !== '' && Number(digits) === answerOf(question)) {
      // The right answer moves on at once. There is no submit button.
      setEntry({ question: index + 1, text: '' });
      void session.send({ type: 'answer', question: index, value: Number(digits) });
      return;
    }
    setEntry({ question: index, text: digits });
  };

  return (
    <div className={styles.question}>
      <p className={styles.progress} data-testid="progress">
        Question {index + 1} of {total}
      </p>
      <p className={styles.sum}>
        <label htmlFor={inputId} aria-label={`${speakQuestion(question)} equals`}>
          <span data-testid="question">{formatQuestion(question)}</span> =
        </label>
        <input
          id={inputId}
          ref={input}
          className={styles.answer}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="next"
          value={text}
          onChange={type}
          disabled={!playable}
        />
      </p>
      <Countdown live={live} />
      <Marks results={live.snap.state.results} total={total} current={playable ? index : -1} />
    </div>
  );
}

function Countdown({ live }: { live: Anchored<MathState> }) {
  const allowed = MATH_INFO.question_seconds;
  const bar = useRef<HTMLSpanElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  useFrame((now) => {
    const left = Math.max(0, allowed - questionElapsed(live, now));
    if (bar.current !== null) {
      bar.current.style.transform = `scaleX(${left / allowed})`;
      bar.current.dataset.low = left <= 5 ? 'true' : 'false';
    }
    if (number.current !== null) {
      number.current.textContent = formatCountdown(left);
    }
  }, live.snap.status === 'playing');

  return (
    <div className={styles.countdown}>
      <span className={styles.track}>
        <span ref={bar} className={styles.bar} />
      </span>
      <span className={styles.left}>
        <span ref={number} role="timer" aria-label="Seconds left" data-testid="question-left" />s
        left
      </span>
    </div>
  );
}

const MARKS: Record<MathResult['outcome'], { sign: string; label: string }> = {
  answered: { sign: '✓', label: 'answered' },
  timed_out: { sign: '×', label: 'ran out of time' },
  skipped: { sign: '–', label: 'skipped' },
};

/** One box per question, so a question that ran out does not slip by unnoticed. */
function Marks({
  results,
  total,
  current,
}: {
  results: MathResult[];
  total: number;
  current: number;
}) {
  const boxes = [];
  for (let i = 0; i < total; i++) {
    const result = results[i];
    if (result !== undefined) {
      const mark = MARKS[result.outcome];
      boxes.push(
        <li
          key={i}
          className={styles.mark}
          data-outcome={result.outcome}
          aria-label={`Question ${i + 1}: ${mark.label}`}
        >
          {mark.sign}
        </li>,
      );
    } else {
      boxes.push(
        <li
          key={i}
          className={styles.mark}
          data-outcome={i === current ? 'current' : 'waiting'}
          aria-label={`Question ${i + 1}: ${i === current ? 'open now' : 'not reached yet'}`}
        />,
      );
    }
  }
  return (
    <ol className={styles.marks} data-testid="marks">
      {boxes}
    </ol>
  );
}

/** The whole game, question by question. Answers show only where the player gave them. */
function Results({ view }: { view: MathView }) {
  const { puzzle, live } = view;
  return (
    <table className={styles.results}>
      <caption>Your ten questions</caption>
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Question</th>
          <th scope="col">Result</th>
          <th scope="col" className={styles.number}>
            Time
          </th>
        </tr>
      </thead>
      <tbody>
        {puzzle.questions.map((question, i) => {
          const result = live.snap.state.results[i];
          const answered = result?.outcome === 'answered';
          return (
            <tr key={i} data-outcome={result?.outcome}>
              <td>{i + 1}</td>
              <td>
                {formatQuestion(question)}
                {answered ? ` = ${answerOf(question)}` : ''}
              </td>
              <td>{result === undefined ? '' : MARKS[result.outcome].label}</td>
              <td className={styles.number}>
                {result === undefined ? '' : formatResult(result.seconds)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Tally({ results }: { results: MathResult[] }) {
  let answered = 0;
  for (const result of results) {
    if (result.outcome === 'answered') {
      answered += 1;
    }
  }
  const missed = results.length - answered;
  return (
    <p data-testid="tally">
      {answered} answered
      {missed > 0 ? `, ${missed} missed at ${MATH_INFO.question_seconds}s each` : ''}.
    </p>
  );
}
