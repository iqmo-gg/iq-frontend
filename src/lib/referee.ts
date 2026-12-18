import { type Clock, type Timers, systemClock, systemTimers } from './clock';
import {
  type ActionReply,
  ContractError,
  type Referee,
  type Sequenced,
  type Snapshot,
  type StartReply,
} from './contract';
import { type Anchored, begin } from './anchored';

/**
 * The referee hands out puzzles, keeps the clock and checks answers, all inside the browser.
 * Results are taken on good faith, so nothing here is safe against cheating.
 */

/** How long a puzzle is expected to take, before anyone has played it. */
export interface Estimate {
  /** The time an average player needs. */
  seconds: number;
  /** How far apart players' times are, as a ratio: 0.35 is close together, 0.9 is far apart. */
  spread: number;
}

/** One play of a game: the puzzle, its rules and any secret it needs to judge actions. */
export interface LocalGame<P, S, A> {
  /** What the screen is allowed to see. */
  puzzle: P;
  /** Scores start from this, and real times take over as people play. */
  estimate: Estimate;
  initial: Snapshot<S>;
  /** Closes whatever has run out of time. Returns the same object when nothing changed. */
  settle(live: Anchored<S>, now: number): Anchored<S>;
  apply(
    live: Anchored<S>,
    action: A,
    now: number,
  ): { live: Anchored<S>; accepted: boolean; reply?: string };
  /** The snapshot as it reads at `now`, rounded the way it is stored and sent. */
  view(live: Anchored<S>, now: number): Snapshot<S>;
}

export class LocalReferee<P, S, A> implements Referee<P, S, A> {
  private live: Anchored<S>;
  private lastSeq = 0;
  private readonly replies = new Map<number, ActionReply<S>>();

  constructor(
    private readonly game: LocalGame<P, S, A>,
    private readonly clock: Clock = systemClock,
  ) {
    this.live = { snap: game.initial, at: clock.now() };
  }

  async start(): Promise<StartReply<P, S>> {
    const now = this.clock.now();
    if (this.live.snap.status === 'waiting') {
      this.live = begin(this.live.snap, now);
    } else {
      // Starting twice does not restart the clock.
      this.live = this.game.settle(this.live, now);
    }
    return { puzzle: this.game.puzzle, ...this.game.view(this.live, now) };
  }

  async act(action: Sequenced<A>): Promise<ActionReply<S>> {
    if (this.live.snap.status === 'waiting') {
      throw new ContractError(409, 'game_not_started', 'Start the game before playing it.');
    }
    const earlier = this.replies.get(action.seq);
    if (earlier !== undefined) {
      // A repeat of something already handled counts once.
      return earlier;
    }
    if (action.seq !== this.lastSeq + 1) {
      throw new ContractError(400, 'out_of_order', `Expected action ${this.lastSeq + 1}.`);
    }
    const now = this.clock.now();
    const result = this.game.apply(this.live, action, now);
    this.live = result.live;
    this.lastSeq = action.seq;
    const reply: ActionReply<S> = {
      accepted: result.accepted,
      ...this.game.view(this.live, now),
    };
    if (result.reply !== undefined) {
      reply.reply = result.reply;
    }
    this.replies.set(action.seq, reply);
    return reply;
  }

  async sync(): Promise<Snapshot<S>> {
    const now = this.clock.now();
    if (this.live.snap.status !== 'waiting') {
      this.live = this.game.settle(this.live, now);
    }
    return this.game.view(this.live, now);
  }
}

/**
 * Delays every request and every reply by half of `roundTripMs`.
 * It imitates a real network, which is how the screens get tested against slow replies.
 */
export function withLatency<P, S, A>(
  referee: Referee<P, S, A>,
  roundTripMs: number,
  timers: Timers = systemTimers,
): Referee<P, S, A> {
  if (roundTripMs <= 0) {
    return referee;
  }
  const oneWay = () => new Promise<void>((resolve) => timers.set(resolve, roundTripMs / 2));
  const delayed = async <T>(call: () => Promise<T>): Promise<T> => {
    await oneWay();
    try {
      return await call();
    } finally {
      await oneWay();
    }
  };
  return {
    start: () => delayed(() => referee.start()),
    act: (action) => delayed(() => referee.act(action)),
    sync: () => delayed(() => referee.sync()),
  };
}
