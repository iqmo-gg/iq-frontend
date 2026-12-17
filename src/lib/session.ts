import { type Anchored, isOver } from './anchored';
import { type Clock, type TimerHandle, type Timers, systemClock, systemTimers } from './clock';
import type { ActionReply, Referee, Snapshot } from './contract';

/**
 * One game on screen.
 * The session sends the player's actions to the referee one at a time and in order,
 * and keeps what is drawn in step with the referee's replies.
 * It has no React in it, so every timing rule here can be tested with a fake clock.
 */

/** `finished` means the referee has confirmed the end, so the numbers on screen are final. */
export type Phase = 'idle' | 'starting' | 'playing' | 'finished' | 'failed';

export interface SessionState<P, S> {
  phase: Phase;
  puzzle: P | null;
  /** What to draw. It can be ahead of the referee while replies are on their way. */
  live: Anchored<S> | null;
  /** Requests still waiting for a reply. */
  pending: number;
  error: string | null;
}

/**
 * Rules the browser can apply by itself, so the screen changes before the reply arrives.
 * A game leaves this out when only the referee can judge, for example because the answer is hidden.
 */
export interface Optimism<P, S, A> {
  apply(
    puzzle: P,
    live: Anchored<S>,
    action: A,
    now: number,
  ): { live: Anchored<S>; accepted: boolean };
  /** Closes whatever has run out of time. Returns the same object when nothing changed. */
  settle(puzzle: P, live: Anchored<S>, now: number): Anchored<S>;
}

export interface SessionOptions<P, S, A> {
  referee: Referee<P, S, A>;
  /** The next moment the game changes because of time alone, or null when no clock is running. */
  deadline(puzzle: P, live: Anchored<S>): number | null;
  optimism?: Optimism<P, S, A>;
  clock?: Clock;
  timers?: Timers;
}

/** The shortest wait before looking again when a deadline timer fires a hair too early. */
const RETRY_MS = 5;

export class GameSession<P, S, A> {
  private readonly referee: Referee<P, S, A>;
  private readonly deadline: (puzzle: P, live: Anchored<S>) => number | null;
  private readonly optimism: Optimism<P, S, A> | undefined;
  private readonly clock: Clock;
  private readonly timers: Timers;

  private state: SessionState<P, S> = {
    phase: 'idle',
    puzzle: null,
    live: null,
    pending: 0,
    error: null,
  };
  private readonly listeners = new Set<() => void>();
  /** Requests run strictly one after another. */
  private queue: Promise<unknown> = Promise.resolve();
  private seq = 0;
  private timer: TimerHandle | null = null;
  private attached = false;

  constructor(options: SessionOptions<P, S, A>) {
    this.referee = options.referee;
    this.deadline = options.deadline;
    this.optimism = options.optimism;
    this.clock = options.clock ?? systemClock;
    this.timers = options.timers ?? systemTimers;
  }

  readonly getState = (): SessionState<P, S> => this.state;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Starts the clock and fetches the puzzle. */
  async start(): Promise<void> {
    if (this.state.phase !== 'idle') {
      return;
    }
    this.update({ phase: 'starting' });
    try {
      const { puzzle, ...snapshot } = await this.referee.start();
      this.adopt(snapshot, puzzle);
    } catch (error) {
      this.fail(error);
    }
  }

  /**
   * Plays one action.
   * Resolves with the referee's reply, or with null when the action was not sent
   * because the game is not being played or the browser's own rules refused it.
   */
  send(action: A): Promise<ActionReply<S> | null> {
    const { phase, puzzle, live } = this.state;
    if (phase !== 'playing' || puzzle === null || live === null) {
      return Promise.resolve(null);
    }
    if (this.optimism !== undefined) {
      const guess = this.optimism.apply(puzzle, live, action, this.clock.now());
      this.show(guess.live);
      if (!guess.accepted) {
        return Promise.resolve(null);
      }
    }
    this.seq += 1;
    const sequenced = { ...action, seq: this.seq };
    return this.request(() => this.referee.act(sequenced));
  }

  /** Asks the referee for the current state. */
  sync(): Promise<void> {
    if (this.state.phase !== 'playing') {
      return Promise.resolve();
    }
    return this.request(() => this.referee.sync()).then(() => undefined);
  }

  /**
   * Starts watching the clock. Call it while the game is on screen, and `detach` when it is not.
   * Time keeps counting while detached, so a deadline that passed meanwhile is handled on the next attach.
   */
  attach(): void {
    this.attached = true;
    this.arm();
  }

  detach(): void {
    this.attached = false;
    this.disarm();
  }

  private request<R extends Snapshot<S>>(call: () => Promise<R>): Promise<R | null> {
    this.update({ pending: this.state.pending + 1 });
    const result = this.queue.then(call);
    this.queue = result.catch(() => undefined);
    return result.then(
      (reply) => {
        const pending = this.state.pending - 1;
        if (pending === 0) {
          // Nothing else is on its way, so this reply is the latest truth.
          this.adopt(reply);
        } else {
          this.update({ pending });
        }
        return reply;
      },
      (error: unknown) => {
        this.update({ pending: this.state.pending - 1 });
        this.fail(error);
        return null;
      },
    );
  }

  /** Takes the referee's state as the truth, anchored at the moment it arrived. */
  private adopt(reply: Snapshot<S>, puzzle: P | null = this.state.puzzle): void {
    if (this.state.phase === 'failed') {
      return;
    }
    const snap: Snapshot<S> = {
      status: reply.status,
      started_at: reply.started_at,
      seconds: reply.seconds,
      penalty_seconds: reply.penalty_seconds,
      state: reply.state,
    };
    this.update({
      puzzle,
      live: { snap, at: this.clock.now() },
      phase: isOver(snap.status) ? 'finished' : 'playing',
      pending: 0,
    });
    this.arm();
  }

  /** Draws a state the browser worked out by itself. */
  private show(live: Anchored<S>): void {
    if (live !== this.state.live) {
      this.update({ live });
    }
    this.arm();
  }

  private fail(error: unknown): void {
    this.disarm();
    const message = error instanceof Error ? error.message : 'Something went wrong.';
    this.update({ phase: 'failed', error: message });
  }

  private arm(): void {
    this.disarm();
    const { phase, puzzle, live } = this.state;
    if (!this.attached || phase !== 'playing' || puzzle === null || live === null) {
      return;
    }
    const due = this.deadline(puzzle, live);
    if (due === null) {
      return;
    }
    this.timer = this.timers.set(this.onDeadline, Math.max(0, due - this.clock.now()));
  }

  private disarm(): void {
    if (this.timer !== null) {
      this.timers.clear(this.timer);
      this.timer = null;
    }
  }

  private readonly onDeadline = (): void => {
    this.timer = null;
    const { phase, puzzle, live } = this.state;
    if (phase !== 'playing' || puzzle === null || live === null) {
      return;
    }
    const due = this.deadline(puzzle, live);
    if (due === null) {
      return;
    }
    const now = this.clock.now();
    if (now < due) {
      // The timer fired early. The minimum wait keeps this from spinning.
      this.timer = this.timers.set(this.onDeadline, Math.max(due - now, RETRY_MS));
      return;
    }
    if (this.optimism !== undefined) {
      const settled = this.optimism.settle(puzzle, live, now);
      if (settled === live) {
        // Rounding put the timer a hair before the deadline. Look again in a moment.
        this.timer = this.timers.set(this.onDeadline, RETRY_MS);
        return;
      }
      this.show(settled);
    }
    // The referee decides what really happened. Its reply re-arms the timer.
    void this.sync();
  };

  private update(patch: Partial<SessionState<P, S>>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of [...this.listeners]) {
      listener();
    }
  }
}
