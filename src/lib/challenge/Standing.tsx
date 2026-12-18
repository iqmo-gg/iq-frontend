'use client';

import { type FormEvent, useId, useState } from 'react';
import type { Board } from '../board/api';
import { formatCount, ordinal } from '../format';
import styles from './challenge.module.css';

export type SaveOutcome = 'saved' | 'invalid' | 'failed';

interface StandingProps {
  board: Board | null;
  /** The nickname this browser last saved, to start the form with. */
  remembered: string | null;
  onSave(nickname: string): Promise<SaveOutcome>;
}

/** Where the player stands on today's board, and the nickname that puts them on it. */
export function Standing({ board, remembered, onSave }: StandingProps) {
  const [editing, setEditing] = useState(false);
  const you = board?.you ?? null;
  if (board === null || you === null) {
    return null;
  }

  if (!you.listed) {
    return (
      <section className={styles.standing} aria-label="Leaderboard">
        <p data-testid="standing-rank">
          You would be {ordinal(you.rank)} of {formatCount(board.players + 1)}.
        </p>
        <NicknameForm initial={remembered ?? ''} button="Join the leaderboard" onSave={onSave} />
      </section>
    );
  }

  const beaten = board.players - you.rank;
  return (
    <section className={styles.standing} aria-label="Leaderboard">
      <p className={styles.rank} data-testid="standing-rank">
        {ordinal(you.rank)} of {formatCount(board.players)} on today&apos;s leaderboard
      </p>
      {beaten > 0 && (
        <p data-testid="standing-mogged">
          You mogged {formatCount(beaten)} {beaten === 1 ? 'player' : 'players'}.
        </p>
      )}
      {editing ? (
        <NicknameForm
          initial={you.nickname ?? ''}
          button="Save nickname"
          onSave={async (nickname) => {
            const outcome = await onSave(nickname);
            if (outcome === 'saved') {
              setEditing(false);
            }
            return outcome;
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <p className={styles.name}>
          <span data-testid="standing-name">
            Playing as {you.nickname} #{you.tag}
          </span>
          <button type="button" className={styles.asLink} onClick={() => setEditing(true)}>
            Change nickname
          </button>
        </p>
      )}
    </section>
  );
}

const ERRORS: Record<Exclude<SaveOutcome, 'saved'>, string> = {
  invalid: 'Use 1 to 20 characters.',
  failed: 'Could not save the nickname. Try again.',
};

interface NicknameFormProps {
  initial: string;
  button: string;
  onSave(nickname: string): Promise<SaveOutcome>;
  onCancel?(): void;
}

function NicknameForm({ initial, button, onSave, onCancel }: NicknameFormProps) {
  const inputId = useId();
  const [text, setText] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const outcome = await onSave(text);
    setBusy(false);
    if (outcome !== 'saved') {
      setError(ERRORS[outcome]);
    }
  };

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <label htmlFor={inputId}>Nickname</label>
      <div className={styles.formRow}>
        <input
          id={inputId}
          className={styles.input}
          value={text}
          maxLength={20}
          autoComplete="nickname"
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="primary" disabled={busy || text.trim() === ''}>
          {button}
        </button>
        {onCancel !== undefined && (
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {error !== null && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
