import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatResult, formatTypical } from '../format';
import type { AnyGame } from '../game';
import type { GameStats } from './api';
import styles from './challenge.module.css';
import { formatDay } from './day';
import { COMPARING, NO_COMPARISON } from './GameSummary';
import { quoteFor } from './quotes';
import { type ChallengeRecord, totalSeconds } from './record';
import { ScoreCurve } from './ScoreCurve';

interface DayResultProps {
  lineup: readonly AnyGame[];
  record: ChallengeRecord;
  statsOf(gameId: string): GameStats | null;
  comparing: boolean;
  /** Chooses the quote within its set, from 0 up to 1. */
  quotePick: number;
  /** Where the player stands on today's board. */
  standing: ReactNode;
  /** The compact leaderboard, shown on the right. */
  board: ReactNode;
}

/** The end of the day's challenge: every game's summary in one table, and the relative IQ. */
export function DayResult({
  lineup,
  record,
  statsOf,
  comparing,
  quotePick,
  standing,
  board,
}: DayResultProps) {
  const scores: number[] = [];
  for (const { info } of lineup) {
    const score = statsOf(info.id)?.yours?.score;
    if (score !== undefined) {
      scores.push(score);
    }
  }
  const complete = scores.length === lineup.length;
  const iq = complete ? relativeIq(scores) : null;
  const quote = iq === null ? null : quoteFor(iq, quotePick);
  const ids = lineup.map(({ info }) => info.id);

  return (
    <div className={styles.doneGrid}>
      <section className={styles.done} aria-label="Result" data-testid="challenge-done">
        <p className={styles.day}>{formatDay(record.day)}</p>
        {iq !== null ? (
          <div className={styles.headline}>
            <p className={styles.iq} data-testid="challenge-iq">
              Relative IQ {iq}
            </p>
            <ScoreCurve score={iq} width={320} height={96} labelled testId="curve-iq" />
            {quote !== null && (
              <p className={styles.quote} data-testid="challenge-quote">
                {quote}
              </p>
            )}
          </div>
        ) : (
          <p className={styles.muted} role="status">
            {comparing ? COMPARING : NO_COMPARISON}
          </p>
        )}
        {standing}
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Game</th>
              <th scope="col">Result</th>
              <th scope="col">Time</th>
              <th scope="col">Score</th>
              <th scope="col">Typical time</th>
            </tr>
          </thead>
          <tbody>
            {lineup.map(({ info, screen }) => {
              const result = record.results.find(({ game }) => game === info.id);
              const stats = statsOf(info.id);
              return (
                <tr key={info.id} data-testid={`summary-${info.id}`}>
                  <th scope="row">{info.name}</th>
                  <td>{result?.solved ? screen.solvedLabel : 'Not solved'}</td>
                  <td>{result === undefined ? '-' : formatResult(result.seconds)}</td>
                  <td data-testid={`summary-score-${info.id}`}>{stats?.yours?.score ?? '-'}</td>
                  <td data-testid={`summary-typical-${info.id}`}>
                    {stats === null ? '-' : formatTypical(stats.typical_seconds)}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={2}>
                Total
              </th>
              <td data-testid="challenge-total">{formatResult(totalSeconds(ids, record))}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
        <p>Come back tomorrow for new puzzles.</p>
        <p className={styles.links}>
          <Link href="/games">Play single games</Link> · <Link href="/">Home</Link>
        </p>
      </section>
      <aside className={styles.side}>{board}</aside>
    </div>
  );
}

/** The average of the game scores, as a whole number. */
function relativeIq(scores: readonly number[]): number {
  let total = 0;
  for (const score of scores) {
    total += score;
  }
  return Math.round(total / scores.length);
}
