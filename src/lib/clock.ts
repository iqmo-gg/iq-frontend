/** Time is injected everywhere it matters, so tests can control it. */
export interface Clock {
  /** Milliseconds since the Unix epoch. */
  now(): number;
}

export type TimerHandle = unknown;

export interface Timers {
  set(callback: () => void, delayMs: number): TimerHandle;
  clear(handle: TimerHandle): void;
}

/**
 * Built on the page's monotonic clock, not `Date.now()`.
 * Changing the computer's time mid-game therefore does not change a measured time.
 */
export const systemClock: Clock = {
  now: () => performance.timeOrigin + performance.now(),
};

export const systemTimers: Timers = {
  set: (callback, delayMs) => setTimeout(callback, delayMs),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};
