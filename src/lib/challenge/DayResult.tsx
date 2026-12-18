import Link from 'next/link';
import { formatResult, formatTypical } from '../format';
import type { AnyGame } from '../game';
import type { GameStats } from './api';
import styles from './challenge.module.css';
import { formatDay } from './day';
import { COMPARING, NO_COMPARISON } from './GameSummary';
import { type ChallengeRecord, totalSeconds } from './record';

interface DayResultProps {
  lineup: readonly AnyGame[];
  record: ChallengeRecord;
  statsOf(gameId: string): GameStats | null;
  comparing: boolean;
}

/** The end of the day's challenge: every game's summary in one table, and the relative IQ. */
export function DayResult({ lineup, record, statsOf, comparing }: DayResultProps) {
  const scores: number[] = [];
  for (const { info } of lineup) {
    const score = statsOf(info.id)?.yours?.score;
    if (score !== undefined) {
      scores.push(score);
    }
  }
  const complete = scores.length === lineup.length;
  const ids = lineup.map(({ info }) => info.id);

  return (
    <section className={styles.done} aria-label="Result" data-testid="challenge-done">
      <p className={styles.day}>{formatDay(record.day)}</p>
      {complete ? (
        <div>
          <p className={styles.iq} data-testid="challenge-iq">
            Relative IQ {relativeIq(scores)}
          </p>
          <p className={styles.muted}>
            For fun, not a real IQ test. Scores move as more people play.
          </p>
        </div>
      ) : (
        <p className={styles.muted} role="status">
          {comparing ? COMPARING : NO_COMPARISON}
        </p>
      )}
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
