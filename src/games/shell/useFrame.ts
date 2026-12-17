'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import { systemClock } from '@/lib/clock';

/**
 * Calls `paint` with the current time after every render, and on every animation frame while `running`.
 * Clocks write straight to the page this way, without re-rendering React sixty times a second.
 */
export function useFrame(paint: (now: number) => void, running: boolean): void {
  const latest = useRef(paint);

  useLayoutEffect(() => {
    latest.current = paint;
    paint(systemClock.now());
  });

  useEffect(() => {
    if (!running) {
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      latest.current(systemClock.now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running]);
}
