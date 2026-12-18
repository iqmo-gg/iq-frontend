'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { findGame } from '@/games';
import { challengeDay, formatDay } from '../challenge/day';
import { LINEUP_IDS } from '../challenge/lineup';
import { knownPlayerId } from '../challenge/store';
import { formatCount, formatResult, ordinal } from '../format';
import { readChallengeOptions } from '../options';
import { GamePage } from '../shell/GamePage';
import { type Board, type BoardRow, type BoardYou, loadBoard } from './api';
import styles from './board.module.css';

/** What is settled when the page opens, and stays while it is open. */
interface Visit {
  day: string;
  /** The day given with the `?day=` switch, which the link to the challenge carries along. */
  chosenDay: string | null;
}

type Loaded = { state: 'loading' } | { state: 'down' } | { state: 'ready'; board: Board };

/** Today's leaderboard: the top 100, and the player's own row. */
export function Leaderboard() {
  const [visit, setVisit] = useState<Visit | null>(null);
  const [loaded, setLoaded] = useState<Loaded>({ state: 'loading' });
  const opened = useRef<Visit | null>(null);

  useEffect(() => {
    // This also runs when the player comes back to the page, which reads the board again.
    let current = true;
    queueMicrotask(() => {
      if (opened.current === null) {
        const { day } = readChallengeOptions(window.location.search);
        opened.current = { day: day ?? challengeDay(new Date()), chosenDay: day };
      }
      const { day } = opened.current;
      setVisit(opened.current);
      void loadBoard(day, LINEUP_IDS, knownPlayerId()).then((board) => {
        if (current) {
          setLoaded(board === null ? { state: 'down' } : { state: 'ready', board });
        }
      });
    });
    return () => {
      current = false;
    };
  }, []);

  return (
    <div data-day={visit?.day}>
      <GamePage name="Leaderboard" backHref="/" backLabel="Home">
        <div className={styles.board}>
          <p className={styles.muted} data-testid="board-count">
            {visit === null ? ' ' : formatDay(visit.day)}
            {loaded.state === 'ready' &&
              ` · ${formatCount(loaded.board.players)} ${loaded.board.players === 1 ? 'player' : 'players'}`}
          </p>
          {loaded.state === 'loading' && <p className={styles.muted}>Loading...</p>}
          {loaded.state === 'down' && (
            <p role="status">The leaderboard is not available right now.</p>
          )}
          {loaded.state === 'ready' && visit !== null && (
            <Table board={loaded.board} chosenDay={visit.chosenDay} />
          )}
        </div>
      </GamePage>
    </div>
  );
}

function Table({ board, chosenDay }: { board: Board; chosenDay: string | null }) {
  const { you } = board;
  const unlisted = you !== null && !you.listed;
  const ownBelow = you !== null && you.listed && !board.rows.some((row) => row.you);
  const names = board.games.map((id) => findGame(id)?.info.name ?? id);

  return (
    <>
      {unlisted && (
        <p className={styles.notice}>
          You would be {ordinal(you.rank)}.{' '}
          <Link href={chosenDay === null ? '/challenge' : `/challenge?day=${chosenDay}`}>
            Add a nickname on today&apos;s result
          </Link>{' '}
          to join.
        </p>
      )}
      {board.rows.length === 0 && !ownBelow ? (
        <p>Nobody is on this leaderboard yet.</p>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Player</th>
              <th scope="col">IQ</th>
              {names.map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
              <th scope="col">Time</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((row) => (
              <Row key={row.rank} row={row} />
            ))}
            {ownBelow && you !== null && (
              <Row
                row={{ ...you, nickname: you.nickname ?? '', you: true }}
                gap={board.rows.length > 0}
              />
            )}
          </tbody>
        </table>
      )}
    </>
  );
}

function Row({ row, gap = false }: { row: BoardRow | (BoardYou & BoardRow); gap?: boolean }) {
  return (
    <tr
      className={gap ? styles.gap : undefined}
      data-testid="board-row"
      data-rank={row.rank}
      data-you={row.you ? 'true' : undefined}
    >
      <td>{formatCount(row.rank)}</td>
      <th scope="row">
        {row.nickname} <span className={styles.tag}>#{row.tag}</span>
      </th>
      <td className={styles.iq}>{row.iq}</td>
      {row.scores.map((score, index) => (
        <td key={index}>{score}</td>
      ))}
      <td>{formatResult(row.seconds)}</td>
    </tr>
  );
}
