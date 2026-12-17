import Link from 'next/link';
import { ALL_GAMES } from '@/games/info';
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
        {ALL_GAMES.map((game) => (
          <li key={game.game} className={styles.game}>
            <h2>{game.name}</h2>
            <p>{game.rule}</p>
            <p className={styles.muted}>Time limit {formatLimit(game.limit_seconds)}.</p>
            <Link href={`/games/${game.game}`}>Play {game.name}</Link>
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
