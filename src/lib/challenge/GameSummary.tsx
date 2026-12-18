import { formatResult, formatTypical } from '../format';
import type { AnyGame } from '../game';
import type { GameStats } from './api';
import styles from './challenge.module.css';
import type { GameResult } from './record';
import { ScoreCurve } from './ScoreCurve';

export const COMPARING = 'Comparing...';
export const NO_COMPARISON = 'The comparison is not available right now.';

interface GameSummaryProps {
  game: AnyGame;
  result: GameResult;
  /** Null until the backend has compared this result. */
  stats: GameStats | null;
  /** True while an answer may still come. */
  comparing: boolean;
}

/** How one finished game compares with everyone else's. */
export function GameSummary({ game, result, stats, comparing }: GameSummaryProps) {
  const { id, name } = game.info;
  return (
    <section
      className={styles.summary}
      aria-label={`${name} summary`}
      aria-live="polite"
      data-testid={`summary-${id}`}
    >
      <h2>{name}</h2>
      <p className={styles.muted}>
        {result.solved ? game.screen.solvedLabel : 'Not solved'}, {formatResult(result.seconds)}
      </p>
      {stats === null || stats.yours === null ? (
        <p className={styles.muted}>{comparing ? COMPARING : NO_COMPARISON}</p>
      ) : (
        <>
          <div className={styles.scoreRow}>
            <div>
              <p className={styles.score} data-testid={`summary-score-${id}`}>
                Score {stats.yours.score}
              </p>
              <p className={styles.caption}>100 is average</p>
            </div>
            <ScoreCurve score={stats.yours.score} width={120} height={48} testId={`curve-${id}`} />
          </div>
          <p data-testid={`summary-typical-${id}`}>
            Typical time {formatTypical(stats.typical_seconds)}
          </p>
          <p data-testid={`summary-players-${id}`}>
            {stats.players === 1 ? 'You are the first today' : `Played by ${stats.players}`}
          </p>
        </>
      )}
    </section>
  );
}
