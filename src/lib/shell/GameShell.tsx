'use client';

import Link from 'next/link';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Anchored, secondsUsed } from '../anchored';
import { createSession } from '../createSession';
import { formatClock, formatLimit, formatResult } from '../format';
import type { GameDefinition, GameView, SkipOffer } from '../game';
import { readLocalOptions } from '../options';
import type { GameSession } from '../session';
import { GamePage } from './GamePage';
import styles from './shell.module.css';
import { useFrame } from './useFrame';
import { useSession } from './useSession';

interface Run<P, S, A> {
  number: number;
  session: GameSession<P, S, A>;
}

/**
 * The frame every game shares: the rule card with its Start button, the clock, skipping and the result.
 * The puzzle stays hidden until Start, and that click is what starts the clock.
 */
export function GameShell<P, S, A>({ game }: { game: GameDefinition<P, S, A> }) {
  const { info } = game;
  const [run, setRun] = useState<Run<P, S, A> | null>(null);

  const startRun = () => {
    const number = run === null ? 0 : run.number + 1;
    const session = createSession(game, readLocalOptions(window.location.search, number));
    setRun({ number, session });
    void session.start();
  };

  return (
    <GamePage name={info.name}>
      {run === null ? (
        <section className={styles.intro} aria-label="How to play">
          <p className={styles.rule}>{info.rule}</p>
          <p className={styles.muted}>Time limit {formatLimit(info.limit_seconds)}.</p>
          <button type="button" className="primary" onClick={startRun}>
            Start
          </button>
        </section>
      ) : (
        <Play key={run.number} game={game} session={run.session} onAgain={startRun} />
      )}
    </GamePage>
  );
}

interface PlayProps<P, S, A> {
  game: GameDefinition<P, S, A>;
  session: GameSession<P, S, A>;
  onAgain(): void;
}

function Play<P, S, A>({ game, session, onAgain }: PlayProps<P, S, A>) {
  const { info, screen } = game;
  const { Board, Facts, Outcome } = screen;
  const state = useSession(session);

  if (state.phase === 'failed') {
    return (
      <section className={styles.intro} role="alert">
        <p className={styles.rule}>Something went wrong, so this game could not continue.</p>
        <p className={styles.muted}>{state.error}</p>
        <button type="button" className="primary" onClick={onAgain}>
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
        {view.finished && <Again onAgain={onAgain} />}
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

function Again({ onAgain }: { onAgain(): void }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Keyboard players land on the next thing to do.
    button.current?.focus();
  }, []);
  return (
    <div className={styles.actions}>
      <button ref={button} type="button" className="primary" onClick={onAgain}>
        Play again
      </button>
      <Link href="/">All games</Link>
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
