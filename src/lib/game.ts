import type { ComponentType } from 'react';
import type { Anchored } from './anchored';
import type { Rng } from './random';
import type { LocalGame } from './referee';
import type { GameSession, Optimism } from './session';

export type { Estimate, LocalGame } from './referee';

/**
 * What a game is. Every folder in `src/games` exports one `GameDefinition` from its `game.ts`.
 * The three type parameters are the game's own shapes: P for the puzzle, S for the state, A for an action.
 */

/** `live` can be played. `maintenance` is greyed out and cannot be started. */
export type GameStatus = 'live' | 'maintenance';

export interface GameInfo {
  /** The folder name, which is also the page address: lower case, such as `sequences`. */
  id: string;
  /** The name players see. */
  name: string;
  /** One line that explains the game before it starts. */
  rule: string;
  /** The most a game can take, penalties included. */
  limit_seconds: number;
  status: GameStatus;
}

/** Everything a screen needs to draw itself. */
export interface GameView<P, S, A> {
  session: GameSession<P, S, A>;
  puzzle: P;
  live: Anchored<S>;
  /** True while the player can act. */
  playable: boolean;
  /** True once the referee has confirmed the end, so the numbers are final. */
  finished: boolean;
}

export interface SkipOffer<A> {
  label: string;
  /** Shown as a second step before skipping. Null skips on the first click. */
  warning: string | null;
  action: A;
}

export interface GameScreen<P, S, A> {
  /** The playing surface. */
  Board: ComponentType<{ view: GameView<P, S, A> }>;
  /** Facts about this game, shown beside the board. */
  Facts: ComponentType<{ view: GameView<P, S, A> }>;
  /** Extra lines under the final time. */
  Outcome: ComponentType<{ view: GameView<P, S, A> }>;
  /** What skipping does right now, or null when there is nothing to skip. */
  skip(view: GameView<P, S, A>): SkipOffer<A> | null;
  /** The word for a good ending, such as "Solved". */
  solvedLabel: string;
}

export interface GameDefinition<P, S, A> {
  info: GameInfo;
  /** Makes one new puzzle and its judge. The same random numbers must give the same puzzle. */
  create(rng: Rng): LocalGame<P, S, A>;
  /** The next moment the game changes by time alone, or null when no clock is running. */
  deadline(puzzle: P, live: Anchored<S>): number | null;
  /**
   * Optional: rules the screen applies by itself, so it changes before the referee replies.
   * An action refused here is never sent, so leave this out if a wrong action must cost time.
   */
  optimism?: Optimism<P, S, A>;
  screen: GameScreen<P, S, A>;
}

/** A game whose own shapes do not matter, for lists and lookups. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameDefinition<any, any, any>;
