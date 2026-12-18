import type { Metadata } from 'next';
import Link from 'next/link';
import { GAMES } from '@/games';
import { formatLimit } from '@/lib/format';
import styles from '../page.module.css';

export const metadata: Metadata = { title: 'Games' };

export default function GamesPage() {
  return (
    <main className={styles.page}>
      <h1>Single games</h1>
      <p className={styles.lead}>Practice with random puzzles. Nothing here is saved or ranked.</p>
      <ul className={styles.games}>
        {GAMES.map(({ info }) => (
          <li
            key={info.id}
            className={styles.card}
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
      <p>
        <Link href="/">Home</Link>
      </p>
    </main>
  );
}
