import Link from 'next/link';
import { GAMES } from '@/games';
import { formatLimit } from '@/lib/format';
import styles from './page.module.css';

export default function Home() {
  return (
    <main className={styles.page}>
      <h1>IQ mo.gg</h1>
      <p className={styles.lead}>
        Three quick games against the clock. Your score is your time, and mistakes add seconds.
      </p>
      <ul className={styles.games}>
        {GAMES.map(({ info }) => (
          <li
            key={info.id}
            className={styles.game}
            data-testid={`game-card-${info.id}`}
            data-status={info.status}
          >
            <h2>{info.name}</h2>
            <p>{info.rule}</p>
            <p className={styles.muted}>Time limit {formatLimit(info.limit_seconds)}.</p>
            {info.status === 'live' ? (
              // Loads the whole game page ahead, so it opens at once.
              <Link href={`/games/${info.id}`} prefetch={true}>
                Play {info.name}
              </Link>
            ) : (
              <p className={styles.closed}>Under maintenance</p>
            )}
          </li>
        ))}
      </ul>
      <p className={styles.muted}>
        This is a practice build with sample puzzles. Nothing is saved or ranked yet.{' '}
        <Link href="/status">Status</Link>
      </p>
    </main>
  );
}
