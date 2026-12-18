'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Anchored, secondsUsed } from '../anchored';
import { formatClock, formatLimit, formatResult } from '../format';
import type { GameDefinition, GameView, SkipOffer } from '../game';
import type { GameSession } from '../session';
import styles from './shell.module.css';
import { useFrame } from './useFrame';
import { useSession } from './useSession';

interface GamePlayProps<P, S, A> {
  game: GameDefinition<P, S, A>;
  session: GameSession<P, S, A>;
  /** What to do next, shown once the game is over. */
  finishedActions: ReactNode;
  /** Starts over after something went wrong. */
  onRetry(): void;
}

/** One play on screen: the board, and beside it the clock, the facts, skipping and the result. */
export function GamePlay<P, S, A>({
  game,
  session,
  finishedActions,
  onRetry,
}: GamePlayProps<P, S, A>) {
  const { info, screen } = game;
  const { Board, Facts, Outcome } = screen;
  const state = useSession(session);

  if (state.phase === 'failed') {
    return (
      <section className={styles.intro} role="alert">
        <p className={styles.rule}>Something went wrong, so this game could not continue.</p>
        <p className={styles.muted}>{state.error}</p>
        <button type="button" className="primary" onClick={onRetry}>
          Try again
        </button>
      </section>
    );
  }
  if (state.puzzle === null || state.live === null) {
    return <p className={styles.muted}>Getting your puzzle...</p>;
  }

  const view: GameView<P, S, A> = {
    session,
    puzzle: state.puzzle,
    live: state.live,
    playable: state.phase === 'playing' && state.live.snap.status === 'playing',
    finished: state.phase === 'finished',
  };
  const offer = view.playable ? screen.skip(view) : null;

  return (
    <div className={styles.play}>
      <section className={styles.board} aria-label={`${info.name} puzzle`}>
        <Board view={view} />
      </section>
      <aside className={styles.side} aria-label="Time and progress">
        {view.finished ? (
          <Result
            live={view.live}
            limitSeconds={info.limit_seconds}
            solvedLabel={screen.solvedLabel}
            details={<Outcome view={view} />}
          />
        ) : (
          <Clock live={view.live} limitSeconds={info.limit_seconds} />
        )}
        <Facts view={view} />
        {offer !== null && (
          <SkipButton offer={offer} onSkip={() => void session.send(offer.action)} />
        )}
        {view.finished && finishedActions}
      </aside>
    </div>
  );
}

function Clock({ live, limitSeconds }: { live: Anchored<unknown>; limitSeconds: number }) {
  const time = useRef<HTMLSpanElement>(null);
  const running = live.snap.status === 'playing';
  useFrame((now) => {
    if (time.current !== null) {
      time.current.textContent = formatClock(Math.min(limitSeconds, secondsUsed(live, now)));
    }
  }, running);
  const penalty = live.snap.penalty_seconds;

  return (
    <div className={styles.clock}>
      <p className={styles.label}>Time</p>
      <p className={styles.time}>
        <span ref={time} role="timer" aria-label="Time used" data-testid="clock" />
        <span className={styles.of}> of {formatLimit(limitSeconds)}</span>
      </p>
      <p className={styles.penalty} data-testid="penalty">
        {penalty > 0 ? `Includes +${penalty}s in penalties` : ' '}
      </p>
    </div>
  );
}

interface ResultProps {
  live: Anchored<unknown>;
  limitSeconds: number;
  solvedLabel: string;
  details: ReactNode;
}

function Result({ live, limitSeconds, solvedLabel, details }: ResultProps) {
  const { status, seconds, penalty_seconds: penalty } = live.snap;
  const solved = status === 'solved';
  return (
    <div className={styles.result} role="status" data-testid="result" data-status={status}>
      <p className={solved ? styles.good : styles.bad}>{solved ? solvedLabel : 'Not solved'}</p>
      <p className={styles.time} data-testid="final-time">
        {formatResult(seconds)}
      </p>
      {!solved && (
        <p className={styles.muted}>
          An unsolved game counts as the full {formatLimit(limitSeconds)}.
        </p>
      )}
      {solved && penalty > 0 && <p className={styles.muted}>Includes +{penalty}s in penalties.</p>}
      {details}
    </div>
  );
}

/** How long the second step of a skip stays armed. */
const SKIP_CONFIRM_MS = 4000;

function SkipButton<A>({ offer, onSkip }: { offer: SkipOffer<A>; onSkip(): void }) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) {
      return;
    }
    const timer = setTimeout(() => setArmed(false), SKIP_CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [armed]);

  const click = () => {
    if (offer.warning === null || armed) {
      setArmed(false);
      onSkip();
    } else {
      setArmed(true);
    }
  };

  return (
    <button
      type="button"
      className={armed ? styles.skipArmed : styles.skip}
      onClick={click}
      onBlur={() => setArmed(false)}
    >
      {armed && offer.warning !== null ? offer.warning : offer.label}
    </button>
  );
}
