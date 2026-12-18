'use client';

import { forgetPlayer } from '@/lib/challenge/store';
import styles from './page.module.css';

/** Temporary, for testing: makes this browser a new player, who can play today's challenge again. */
export function NewPlayerButton() {
  const startOver = () => {
    forgetPlayer();
    // A challenge can still be open in a hidden page, and reloading drops it.
    window.location.reload();
  };
  return (
    <button type="button" className={styles.asLink} data-testid="new-player" onClick={startOver}>
      New player
    </button>
  );
}
