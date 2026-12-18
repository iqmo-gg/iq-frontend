'use client';

import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { findGame } from '@/games';
import { type Board, loadBoard, saveNickname } from '../board/api';
import { MiniBoard } from '../board/MiniBoard';
import { createSession } from '../createSession';
import type { AnyGame } from '../game';
import { readChallengeOptions } from '../options';
import type { GameSession } from '../session';
import { GamePage } from '../shell/GamePage';
import { GamePlay } from '../shell/GamePlay';
import { RuleCard } from '../shell/RuleCard';
import { type DayView, type GameStats, syncDay } from './api';
import styles from './challenge.module.css';
import { challengeDay, daySeed } from './day';
import { DayResult } from './DayResult';
import { GameSummary } from './GameSummary';
import { LINEUP, LINEUP_IDS } from './lineup';
import { nextGame, resultFrom } from './record';
import { type SaveOutcome, Standing } from './Standing';
import {
  forgetDay,
  getRecord,
  playerId,
  rememberedNickname,
  rememberNickname,
  saveResult,
  subscribe,
} from './store';

/** What is settled when the page opens, and stays while it is open. */
interface Visit {
  day: string;
  /** The day given with the `?day=` switch, which the leaderboard link carries along. */
  chosenDay: string | null;
  seed: number | null;
  latencyMs: number;
  /** Chooses the quote on the day's result, so it stays put while the page is open. */
  quotePick: number;
}

function openVisit(): Visit {
  const { day: chosen, reset, seed, latencyMs } = readChallengeOptions(window.location.search);
  const day = chosen ?? challengeDay(new Date());
  if (reset) {
    forgetDay(day);
  }
  return { day, chosenDay: chosen, seed, latencyMs, quotePick: Math.random() };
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
  const [current, setCurrent] = useState<Current | null>(null);
  const [view, setView] = useState<DayView | null>(null);
  const [syncs, setSyncs] = useState(0);
  const [standing, setStanding] = useState<{ board: Board | null; remembered: string | null }>({
    board: null,
    remembered: null,
  });
  const opened = useRef<Visit | null>(null);

  const day = visit?.day ?? null;
  const record = useSyncExternalStore(
    subscribe,
    () => (day === null ? null : getRecord(day)),
    () => null,
  );

  /** Sends the remembered nickname again, which puts the player on a new day's board, then reads the board. */
  const loadStanding = useCallback(async (dayToLoad: string) => {
    const player = playerId();
    const remembered = rememberedNickname();
    if (remembered !== null) {
      await saveNickname(dayToLoad, player, remembered);
    }
    const board = await loadBoard(dayToLoad, LINEUP_IDS, player);
    setStanding({ board, remembered });
  }, []);

  const compare = useCallback(
    (dayToSync: string) => {
      setSyncs((count) => count + 1);
      void syncDay(dayToSync, setView)
        .then((allSent) => {
          if (allSent && nextGame(LINEUP_IDS, getRecord(dayToSync)) === null) {
            return loadStanding(dayToSync);
          }
        })
        .finally(() => setSyncs((count) => count - 1));
    },
    [loadStanding],
  );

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
    const saveName = async (nickname: string): Promise<SaveOutcome> => {
      const saved = await saveNickname(visit.day, playerId(), nickname);
      if (saved === null || saved === 'invalid') {
        return saved === null ? 'failed' : 'invalid';
      }
      rememberNickname(saved.nickname);
      const board = await loadBoard(visit.day, LINEUP_IDS, playerId());
      setStanding({ board, remembered: saved.nickname });
      return 'saved';
    };
    return (
      <Frame day={visit.day} title="Today's result">
        <DayResult
          lineup={LINEUP}
          record={record}
          statsOf={statsOf}
          comparing={syncs > 0}
          quotePick={visit.quotePick}
          board={
            <MiniBoard
              board={standing.board}
              loading={syncs > 0}
              href={
                visit.chosenDay === null ? '/leaderboard' : `/leaderboard?day=${visit.chosenDay}`
              }
            />
          }
          standing={
            <Standing board={standing.board} remembered={standing.remembered} onSave={saveName} />
          }
        />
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
