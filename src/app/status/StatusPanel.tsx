'use client';

import { useCallback, useEffect, useState } from 'react';
import styles from './status.module.css';

type State = 'ok' | 'down' | 'checking';
type Row = { state: State; label: string };
type Report = { backend: Row; database: Row };

const CHECKING: Report = {
  backend: { state: 'checking', label: 'Checking...' },
  database: { state: 'checking', label: 'Checking...' },
};

const BACKEND_DOWN: Report = {
  backend: { state: 'down', label: 'Not reachable' },
  database: { state: 'down', label: 'Not reachable' },
};

/** Turns the reply of /api/health into the two rows. A 503 with a JSON body means the backend works. */
async function readHealth(): Promise<Report> {
  try {
    const response = await fetch('/api/health', { cache: 'no-store' });
    if (response.status !== 200 && response.status !== 503) {
      return BACKEND_DOWN;
    }
    const body: unknown = await response.json();
    const database =
      typeof body === 'object' && body !== null && 'database' in body ? body.database : undefined;
    if (database !== 'ok' && database !== 'unreachable' && database !== 'not_configured') {
      return BACKEND_DOWN;
    }
    const working: Row = { state: 'ok', label: 'Working' };
    if (database === 'ok') {
      return { backend: working, database: working };
    }
    const label = database === 'not_configured' ? 'Not set up' : 'Not reachable';
    return { backend: working, database: { state: 'down', label } };
  } catch {
    return BACKEND_DOWN;
  }
}

export default function StatusPanel() {
  const [report, setReport] = useState<Report>(CHECKING);

  const check = useCallback(() => {
    void readHealth().then(setReport);
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const again = () => {
    setReport(CHECKING);
    check();
  };

  return (
    <section aria-label="Status of the parts" className={styles.panel}>
      <dl className={styles.list}>
        <dt>This site</dt>
        <dd data-testid="status-site" data-state="ok">
          Working
        </dd>
        <dt>Backend</dt>
        <dd data-testid="status-backend" data-state={report.backend.state}>
          {report.backend.label}
        </dd>
        <dt>Database</dt>
        <dd data-testid="status-database" data-state={report.database.state}>
          {report.database.label}
        </dd>
      </dl>
      <button type="button" onClick={again}>
        Check again
      </button>
    </section>
  );
}
