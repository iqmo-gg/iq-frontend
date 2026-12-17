import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './status.module.css';
import StatusPanel from './StatusPanel';

export const metadata: Metadata = { title: 'Status' };

export default function StatusPage() {
  return (
    <main className={styles.page}>
      <h1>Status</h1>
      <p className={styles.lead}>Checks that the site, the backend and the database are talking.</p>
      <StatusPanel />
      <p>
        <Link href="/">All games</Link>
      </p>
    </main>
  );
}
