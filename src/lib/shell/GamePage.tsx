import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './shell.module.css';

/** The page around every game: its name, the way back, and whatever belongs below. */
export function GamePage({ name, children }: { name: string; children: ReactNode }) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>{name}</h1>
        <Link href="/">All games</Link>
      </header>
      {children}
    </main>
  );
}
