'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { findGame, GAMES } from '@/games';
import { createSession } from '../createSession';
import type { AnyGame } from '../game';
import { readChallengeOptions } from '../options';
import type { GameSession } from '../session';
import { GamePage } from '../shell/GamePage';
import { GamePlay } from '../shell/GamePlay';
import { RuleCard } from '../shell/RuleCard';
import { type DayView, type GameStats, syncDay } from './api';
import styles from './challenge.module.css';
import { challengeDay, daySeed, formatDay } from './day';
import { DayResult } from './DayResult';
import { GameSummary } from './GameSummary';
import { nextGame, resultFrom } from './record';
import { forgetDay, getRecord, saveResult, subscribe } from './store';

/** Today's games: every live one, in list order. */
const LINEUP = GAMES.filter(({ info }) => info.status === 'live');
const LINEUP_IDS = LINEUP.map(({ info }) => info.id);

/** What is settled when the page opens, and stays while it is open. */
interface Visit {
  day: string;
  seed: number | null;
  latencyMs: number;
}

function openVisit(): Visit {
  const { day: chosen, reset, seed, latencyMs } = readChallengeOptions(window.location.search);
  const day = chosen ?? challengeDay(new Date());
  if (reset) {
    forgetDay(day);
  }
  return { day, seed, latencyMs };
}

/** The game on screen, being played or just finished. */
interface Current {
  attempt: number;
  game: AnyGame;
  session: GameSession<unknown, unknown, unknown>;
}

/** The daily challenge: every live game in a row, one attempt each, compared with everyone else. */
export function Challenge() {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [begun, setBegun] = useState(false);
  const [current, setCurrent] = useState<Current | null>(null);
  const [view, setView] = useState<DayView | null>(null);
  const [syncs, setSyncs] = useState(0);
  const opened = useRef<Visit | null>(null);

  const day = visit?.day ?? null;
  const record = useSyncExternalStore(
    subscribe,
    () => (day === null ? null : getRecord(day)),
    () => null,
  );

  const compare = useCallback((dayToSync: string) => {
    setSyncs((count) => count + 1);
    void syncDay(dayToSync, setView).finally(() => setSyncs((count) => count - 1));
  }, []);

  useEffect(() => {
    // This also runs when the player comes back to the page, so the visit is only opened once.
    queueMicrotask(() => {
      opened.current ??= openVisit();
      setVisit(opened.current);
      if (getRecord(opened.current.day).results.length > 0) {
        compare(opened.current.day);
      }
    });
  }, [compare]);

  if (visit === null || record === null) {
    return <Frame day={null} title="Today's challenge" />;
  }

  const start = (game: AnyGame) => {
    const { id } = game.info;
    const seed = visit.seed === null ? daySeed(visit.day, id) : visit.seed + LINEUP_IDS.indexOf(id);
    const { session, estimate } = createSession(game, { seed, latencyMs: visit.latencyMs });
    const unsubscribe = session.subscribe(() => {
      const { phase, live } = session.getState();
      if (phase === 'finished' && live !== null) {
        unsubscribe();
        saveResult(visit.day, resultFrom(id, live.snap, estimate));
        compare(visit.day);
      }
    });
    setCurrent({ attempt: (current?.attempt ?? 0) + 1, game, session });
    void session.start();
  };

  const statsOf = (gameId: string): GameStats | null =>
    view?.games.find(({ game }) => game === gameId) ?? null;
  const summaryOf = (game: AnyGame): ReactNode => {
    const result = record.results.find((one) => one.game === game.info.id);
    return (
      result !== undefined && (
        <GameSummary
          key={game.info.id}
          game={game}
          result={result}
          stats={statsOf(game.info.id)}
          comparing={syncs > 0}
        />
      )
    );
  };

  const nextId = nextGame(LINEUP_IDS, record);
  const next = nextId === null ? undefined : findGame(nextId);

  if (current !== null) {
    const { game, session, attempt } = current;
    return (
      <Frame
        day={visit.day}
        title={
          <>
            <Progress gameId={game.info.id} />: {game.info.name}
          </>
        }
      >
        <GamePlay
          key={attempt}
          game={game}
          session={session}
          onRetry={() => start(game)}
          finishedActions={
            <AfterGame>
              {summaryOf(game)}
              {next === undefined ? (
                <button type="button" className="primary" onClick={() => setCurrent(null)}>
                  See today&apos;s result
                </button>
              ) : (
                <RuleCard
                  info={next.info}
                  heading={`Next: ${next.info.name}`}
                  onStart={() => start(next)}
                />
              )}
            </AfterGame>
          }
        />
      </Frame>
    );
  }

  if (LINEUP.length === 0) {
    return (
      <Frame day={visit.day} title="Today's challenge">
        <p>Every game is under maintenance. Check back soon.</p>
      </Frame>
    );
  }

  if (next === undefined) {
    return (
      <Frame day={visit.day} title="Today's result">
        <DayResult lineup={LINEUP} record={record} statsOf={statsOf} comparing={syncs > 0} />
      </Frame>
    );
  }

  if (!begun && record.results.length === 0) {
    return (
      <Frame day={visit.day} title="Today's challenge">
        <section className={styles.intro} aria-label="Introduction" data-testid="challenge-intro">
          <p className={styles.day}>{formatDay(visit.day)}</p>
          <p className={styles.lead}>
            {new Intl.ListFormat('en-US').format(LINEUP.map(({ info }) => info.name))}
          </p>
          <p className={styles.muted}>One attempt per game. Your score is your time.</p>
          <button type="button" className="primary" onClick={() => setBegun(true)}>
            Begin
          </button>
        </section>
      </Frame>
    );
  }

  return (
    <Frame day={visit.day} title={<Progress gameId={next.info.id} />}>
      <div className={styles.next} data-testid="challenge-next">
        {record.results.length > 0 && (
          <div className={styles.summaries}>{LINEUP.map(summaryOf)}</div>
        )}
        <RuleCard info={next.info} heading={next.info.name} onStart={() => start(next)} />
      </div>
    </Frame>
  );
}

interface FrameProps {
  day: string | null;
  title: ReactNode;
  children?: ReactNode;
}

function Frame({ day, title, children }: FrameProps) {
  return (
    <div data-day={day ?? undefined}>
      <GamePage name={title} backHref="/" backLabel="Home">
        {children}
      </GamePage>
    </div>
  );
}

function Progress({ gameId }: { gameId: string }) {
  return (
    <span data-testid="challenge-progress">
      Game {LINEUP_IDS.indexOf(gameId) + 1} of {LINEUP.length}
    </span>
  );
}

/** What follows a finished game. It takes the keyboard focus, so the next Tab lands on its button. */
function AfterGame({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not the Start button itself, because a stray key press would use up the one attempt.
    box.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={box} tabIndex={-1} className={styles.after}>
      {children}
    </div>
  );
}
