'use client';

import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';
import type { GameView, SkipOffer } from '@/lib/game';
import { answerOf, SKIP_SECONDS } from './rules';
import styles from './sequences.module.css';
import type { SequencesAction, SequencesPuzzle, SequencesState } from './types';

type SequencesView = GameView<SequencesPuzzle, SequencesState, SequencesAction>;

export function Board({ view }: { view: SequencesView }) {
  if (view.finished) {
    return <Results view={view} />;
  }
  if (!view.playable) {
    return <p className={styles.progress}>Finishing...</p>;
  }
  return <Question view={view} />;
}

function Question({ view }: { view: SequencesView }) {
  const { session, puzzle, live } = view;
  const index = live.snap.state.results.length;
  const sequence = puzzle.sequences[index];
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [entry, setEntry] = useState({ index, text: '' });

  useEffect(() => {
    input.current?.focus();
  }, [index]);

  const type = (event: ChangeEvent<HTMLInputElement>) => {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 3);
    if (Number(digits) === answerOf(sequence)) {
      void session.send({ type: 'answer', index, value: Number(digits) });
      return;
    }
    setEntry({ index, text: digits });
  };

  return (
    <div className={styles.question}>
      <p className={styles.progress} aria-live="polite" data-testid="progress">
        Sequence {index + 1} of {puzzle.sequences.length}
      </p>
      <div className={styles.sequence}>
        <label htmlFor={inputId} aria-label={`Next number after ${sequence.join(', ')}`}>
          <span data-testid="sequence">{sequence.join(', ')}</span>,
        </label>
        <input
          id={inputId}
          ref={input}
          className={styles.answer}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={entry.index === index ? entry.text : ''}
          onChange={type}
        />
      </div>
      <Marks view={view} />
    </div>
  );
}

const MARKS = {
  answered: { sign: '✓', label: 'answered' },
  skipped: { sign: '–', label: 'skipped' },
  current: { sign: '', label: 'open now' },
  waiting: { sign: '', label: 'not reached yet' },
};

function Marks({ view }: { view: SequencesView }) {
  const { results } = view.live.snap.state;
  return (
    <ol className={styles.marks} aria-label="Sequence progress" data-testid="marks">
      {view.puzzle.sequences.map((_, index) => {
        const status = results.at(index) ?? (index === results.length ? 'current' : 'waiting');
        const mark = MARKS[status];
        return (
          <li
            key={index}
            className={styles.mark}
            data-outcome={status}
            aria-current={status === 'current' ? 'step' : undefined}
            aria-label={`Sequence ${index + 1}: ${mark.label}`}
          >
            {mark.sign}
          </li>
        );
      })}
    </ol>
  );
}

function Results({ view }: { view: SequencesView }) {
  const { puzzle, live } = view;
  const { results } = live.snap.state;
  return (
    <table className={styles.results}>
      <caption>Your sequences</caption>
      <thead>
        <tr>
          <th scope="col">Sequence</th>
          <th scope="col">Your answer</th>
        </tr>
      </thead>
      <tbody>
        {puzzle.sequences.map((sequence, index) => {
          const result = results[index];
          return (
            <tr key={index}>
              <td>{sequence.join(', ')}</td>
              <td>
                {result === 'answered'
                  ? answerOf(sequence)
                  : result === 'skipped'
                    ? 'Skipped'
                    : '—'}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Facts() {
  return null;
}

export function Outcome({ view }: { view: SequencesView }) {
  const answered = view.live.snap.state.results.filter((result) => result === 'answered').length;
  return (
    <p>
      {answered} of {view.puzzle.sequences.length} answered.
    </p>
  );
}

export function offerSkip(view: SequencesView): SkipOffer<SequencesAction> {
  return {
    label: `Skip sequence (+${SKIP_SECONDS}s)`,
    warning: null,
    action: { type: 'skip', index: view.live.snap.state.results.length },
  };
}
