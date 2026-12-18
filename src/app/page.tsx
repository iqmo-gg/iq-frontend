import Link from 'next/link';
import { MenuDay } from './MenuDay';
import { NewPlayerButton } from './NewPlayerButton';
import styles from './page.module.css';

export default function Home() {
  return (
    <main className={styles.page}>
      <h1>IQ mo.gg</h1>
      <p className={styles.lead}>
        Three quick games against the clock. Your score is your time, and mistakes add seconds.
      </p>
      <ul className={styles.menu}>
        <li className={styles.card} data-testid="menu-challenge">
          <h2>Challenge</h2>
          <MenuDay />
          <p>Today&apos;s games, one attempt.</p>
          <Link href="/challenge" prefetch={true}>
            Play today&apos;s challenge
          </Link>
        </li>
        <li className={styles.card} data-testid="menu-head-to-head" data-status="soon">
          <h2>Head-to-head</h2>
          <p>Race a friend on the same puzzles.</p>
          <p className={styles.closed}>Coming later</p>
        </li>
      </ul>
      <p className={styles.muted}>
        <Link href="/games">Play single games</Link> · <Link href="/leaderboard">Leaderboard</Link>{' '}
        · <Link href="/status">Status</Link> · <NewPlayerButton />
      </p>
    </main>
  );
}
