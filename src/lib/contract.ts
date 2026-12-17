/**
 * The shapes that travel between this app and the backend.
 * They mirror "API contract" in docs/spec.md, so change that file first.
 * Field names are snake_case because they are JSON on the wire.
 */

export type GameId = 'math' | 'chess' | 'hanoi';

/** `solved` and `unsolved` are final. */
export type GameStatus = 'waiting' | 'playing' | 'solved' | 'unsolved';

/** A game's state as the backend reports it. */
export interface Snapshot<S> {
  status: GameStatus;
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
  /** Chess only: the opponent's answer to an accepted move, in UCI notation. */
  reply?: string;
}

// Puzzles, as sent to the browser. They never include a solution.

export type MathOp = '+' | '-' | '*' | '/';

export interface MathQuestion {
  a: number;
  op: MathOp;
  b: number;
}

export interface MathPuzzle {
  game: 'math';
  questions: MathQuestion[];
}

export interface ChessPuzzle {
  game: 'chess';
  /** The position the player sees. */
  fen: string;
  player: 'white' | 'black';
  mate_in: number;
}

export interface HanoiPuzzle {
  game: 'hanoi';
  /** The peg (0, 1 or 2) of each disk, from smallest to largest. */
  start: number[];
  target: number[];
  minimum_moves: number;
}

// The `state` of each game.

export type MathOutcome = 'answered' | 'timed_out' | 'skipped';

export interface MathResult {
  seconds: number;
  outcome: MathOutcome;
}

export interface MathState {
  /** Index of the open question. Equals the number of questions once the game is over. */
  question: number;
  /** Seconds already spent on the open question. */
  question_elapsed: number;
  /** One entry per closed question, in order. */
  results: MathResult[];
}

export interface ChessState {
  /** Every move played so far in UCI notation: the player's accepted moves and the opponent's replies. */
  moves: string[];
  wrong_moves: number;
}

export interface HanoiState {
  /** The peg of each disk, from smallest to largest. */
  disks: number[];
  moves: number;
}

// Actions. `seq` is added when an action is sent.

export type MathAction =
  { type: 'answer'; question: number; value: number } | { type: 'skip'; question: number };

export type ChessAction = { type: 'move'; move: string } | { type: 'skip' };

export type HanoiAction = { type: 'move'; from: number; to: number } | { type: 'skip' };

/** Counts up from 1 within a game, so the backend can ignore a repeat. */
export type Sequenced<A> = A & { seq: number };

/**
 * One game of one run, seen from the browser.
 * The backend implements this over HTTP. Until it exists, `src/local` stands in for it.
 */
export interface Referee<P, S, A> {
  /** Starts the clock and returns the puzzle. Calling it again returns the same puzzle and the current state. */
  start(): Promise<StartReply<P, S>>;
  /** Sends one answer, move or skip. */
  act(action: Sequenced<A>): Promise<ActionReply<S>>;
  /** Returns the current state, after closing anything whose time is up. */
  sync(): Promise<Snapshot<S>>;
}

/** A request the backend refuses. `status` follows the HTTP codes in the spec. */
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
