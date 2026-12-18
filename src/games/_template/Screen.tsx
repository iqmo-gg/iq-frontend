'use client';

import { type FormEvent, useState } from 'react';
import type { GameView, SkipOffer } from '@/lib/game';
import { LIMIT_SECONDS, WRONG_ANSWER_SECONDS } from './rules';
import type { TemplateAction, TemplatePuzzle, TemplateState } from './types';

type TemplateView = GameView<TemplatePuzzle, TemplateState, TemplateAction>;

/** The playing surface. Send what the player does with `view.session.send`. */
export function Board({ view }: { view: TemplateView }) {
  const { session, puzzle, playable } = view;
  const [text, setText] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!playable || !/^\d+$/.test(text)) {
      return;
    }
    setText('');
    void session.send({ type: 'answer', value: Number(text) });
  };

  return (
    <form onSubmit={submit}>
      <label>
        What is double {puzzle.number}?{' '}
        <input
          autoFocus
          inputMode="numeric"
          value={text}
          onChange={(event) => setText(event.target.value)}
          disabled={!playable}
        />
      </label>{' '}
      <button type="submit" disabled={!playable}>
        Answer
      </button>
    </form>
  );
}

/** Shown beside the board during and after the game. Return null if there is nothing to say. */
export function Facts({ view }: { view: TemplateView }) {
  return (
    <p>
      Wrong answers: {view.live.snap.state.wrong_answers} (+{WRONG_ANSWER_SECONDS}s each)
    </p>
  );
}

/** Extra lines under the final time. Return null if there is nothing to add. */
export function Outcome({ view }: { view: TemplateView }) {
  return view.live.snap.status === 'solved' ? <p>Well doubled.</p> : null;
}

/**
 * The skip button. A `warning` asks for a second click first.
 * A skip costs its part's share of the time limit: here the one puzzle, so the whole limit.
 */
export function offerSkip(): SkipOffer<TemplateAction> {
  return {
    label: 'Skip puzzle',
    warning: `Counts as ${LIMIT_SECONDS}s. Click again to skip.`,
    action: { type: 'skip' },
  };
}
