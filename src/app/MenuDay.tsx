'use client';

import { useSyncExternalStore } from 'react';
import { challengeDay, formatDay } from '@/lib/challenge/day';
import styles from './page.module.css';

const never = () => () => {};

/** Today's challenge day, from the visitor's clock. The page is built ahead, so the browser fills it in. */
export function MenuDay() {
  const day = useSyncExternalStore(
    never,
    () => formatDay(challengeDay(new Date())),
    () => null,
  );
  return (
    <p className={styles.day} data-testid="menu-day">
      {day ?? ' '}
    </p>
  );
}
