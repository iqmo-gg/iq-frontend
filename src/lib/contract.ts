/**
 * How a screen and the referee of a game talk to each other.
 * Nothing here belongs to a single game. Each game's own shapes live in its folder.
 * Field names are snake_case, so results can be sent to the backend as they are.
 */

/** Where one play of a game stands. `solved` and `unsolved` are final. */
export type PlayStatus = 'waiting' | 'playing' | 'solved' | 'unsolved';

/** A game's state as the referee reports it. */
export interface Snapshot<S> {
  status: PlayStatus;
  /** UTC, ISO 8601. Null until the game starts. */
  started_at: string | null;
  /** Time used so far, penalties included. */
  seconds: number;
  penalty_seconds: number;
  /** What the browser needs to draw the game and to resume it. */
  state: S;
}

export interface StartReply<P, S> extends Snapshot<S> {
  puzzle: P;
}

export interface ActionReply<S> extends Snapshot<S> {
  /** False when the action changed nothing or counted as a mistake. */
  accepted: boolean;
  /** The opponent's answer to an accepted move, in games that have one. */
  reply?: string;
}

/** `seq` counts up from 1 within a game, so the referee can ignore a repeat. */
export type Sequenced<A> = A & { seq: number };

/**
 * Judges one play of one game: it hands out the puzzle, keeps the clock and checks actions.
 * `LocalReferee` in `referee.ts` does this in the browser.
 */
export interface Referee<P, S, A> {
  /** Starts the clock and returns the puzzle. Calling it again returns the same puzzle and the current state. */
  start(): Promise<StartReply<P, S>>;
  /** Sends one answer, move or skip. */
  act(action: Sequenced<A>): Promise<ActionReply<S>>;
  /** Returns the current state, after closing anything whose time is up. */
  sync(): Promise<Snapshot<S>>;
}

/** An action the referee refuses. `status` follows HTTP codes. */
export class ContractError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ContractError';
  }
}
