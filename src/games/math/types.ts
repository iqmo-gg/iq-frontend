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

export type MathAction =
  { type: 'answer'; question: number; value: number } | { type: 'skip'; question: number };
