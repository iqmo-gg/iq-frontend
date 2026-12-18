import { formatLimit } from '../format';
import type { GameInfo } from '../game';
import styles from './shell.module.css';

interface RuleCardProps {
  info: GameInfo;
  /** Shown above the rule, where the page itself does not name the game. */
  heading?: string;
  onStart(): void;
}

/** What a game asks for, and the button that shows the puzzle and starts the clock. */
export function RuleCard({ info, heading, onStart }: RuleCardProps) {
  return (
    <section className={styles.intro} aria-label="How to play">
      {heading !== undefined && <h2>{heading}</h2>}
      <p className={styles.rule}>{info.rule}</p>
      <p className={styles.muted}>Time limit {formatLimit(info.limit_seconds)}.</p>
      <button type="button" className="primary" onClick={onStart}>
        Start
      </button>
    </section>
  );
}
