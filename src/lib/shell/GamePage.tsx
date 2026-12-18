import Link from 'next/link';
import type { ReactNode } from 'react';
import styles from './shell.module.css';

interface GamePageProps {
  name: ReactNode;
  /** Where the link in the header goes, and what it says. */
  backHref?: '/' | '/games';
  backLabel?: string;
  children: ReactNode;
}

/** The page around every game: its name, the way back, and whatever belongs below. */
export function GamePage({
  name,
  backHref = '/games',
  backLabel = 'All games',
  children,
}: GamePageProps) {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1>{name}</h1>
        <Link href={backHref}>{backLabel}</Link>
      </header>
      {children}
    </main>
  );
}
