import type { Clock, TimerHandle, Timers } from '@/lib/clock';

/** Lets every pending promise callback run. */
export function flush(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/**
 * A clock and timers that only move when a test says so.
 * Used by the unit tests in place of the real ones.
 */
export class FakeTime implements Clock, Timers {
  private nowMs = Date.UTC(2026, 11, 17, 15, 0, 0);
  private nextId = 1;
  private readonly waiting = new Map<number, { at: number; callback: () => void }>();

  now(): number {
    return this.nowMs;
  }

  set(callback: () => void, delayMs: number): TimerHandle {
    const id = this.nextId;
    this.nextId += 1;
    this.waiting.set(id, { at: this.nowMs + Math.max(0, delayMs), callback });
    return id;
  }

  clear(handle: TimerHandle): void {
    this.waiting.delete(handle as number);
  }

  /** How many timers are waiting to fire. */
  get timerCount(): number {
    return this.waiting.size;
  }

  /** Moves the clock without running timers or promises, like code that blocks. */
  jump(seconds: number): void {
    this.nowMs += seconds * 1000;
  }

  /**
   * Moves time forward by `seconds`.
   * Timers fire in order at their own moment, and promises settle in between, as they would for real.
   */
  async advance(seconds: number): Promise<void> {
    const end = this.nowMs + seconds * 1000;
    for (;;) {
      await flush();
      let dueId: number | null = null;
      let dueAt = Infinity;
      for (const [id, timer] of this.waiting) {
        if (timer.at <= end && timer.at < dueAt) {
          dueId = id;
          dueAt = timer.at;
        }
      }
      if (dueId === null) {
        break;
      }
      const timer = this.waiting.get(dueId);
      this.waiting.delete(dueId);
      this.nowMs = Math.max(this.nowMs, dueAt);
      timer?.callback();
    }
    this.nowMs = end;
    await flush();
  }
}
