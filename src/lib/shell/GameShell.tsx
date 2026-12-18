'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createSession } from '../createSession';
import type { GameDefinition } from '../game';
import { readLocalOptions } from '../options';
import type { GameSession } from '../session';
import { GamePage } from './GamePage';
import { GamePlay } from './GamePlay';
import { RuleCard } from './RuleCard';
import styles from './shell.module.css';

interface Run<P, S, A> {
  number: number;
  session: GameSession<P, S, A>;
}

/**
 * One game as practice: its rule card, then one random puzzle after another.
 * The puzzle stays hidden until Start, and that click is what starts the clock.
 */
export function GameShell<P, S, A>({ game }: { game: GameDefinition<P, S, A> }) {
  const { info } = game;
  const [run, setRun] = useState<Run<P, S, A> | null>(null);

  const startRun = () => {
    const number = run === null ? 0 : run.number + 1;
    const { session } = createSession(game, readLocalOptions(window.location.search, number));
    setRun({ number, session });
    void session.start();
  };

  return (
    <GamePage name={info.name}>
      {run === null ? (
        <RuleCard info={info} onStart={startRun} />
      ) : (
        <GamePlay
          key={run.number}
          game={game}
          session={run.session}
          finishedActions={<Again onAgain={startRun} />}
          onRetry={startRun}
        />
      )}
    </GamePage>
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
      <Link href="/games">All games</Link>
    </div>
  );
}
