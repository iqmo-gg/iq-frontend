import type { GameId } from '@/lib/contract';

/**
 * What a player is told about each game before it starts, plus its limits.
 * These values will come from `GET /api/today` once the backend exists.
 */
export interface GameInfo {
  game: GameId;
  name: string;
  /** The one-line rule card. */
  rule: string;
  limit_seconds: number;
}

export interface MathInfo extends GameInfo {
  game: 'math';
  question_seconds: number;
}

export interface ChessInfo extends GameInfo {
  game: 'chess';
  wrong_move_penalty_seconds: number;
}

export interface HanoiInfo extends GameInfo {
  game: 'hanoi';
  extra_move_penalty_seconds: number;
}

export const MATH_INFO: MathInfo = {
  game: 'math',
  name: 'Math',
  rule: 'Answer 10 arithmetic questions. Each one gives you 15 seconds, and the next appears the moment you type the right answer.',
  limit_seconds: 150,
  question_seconds: 15,
};

export const CHESS_INFO: ChessInfo = {
  game: 'chess',
  name: 'Chess',
  rule: 'Find the checkmate in 1 or 2 moves. A wrong move adds 10 seconds.',
  limit_seconds: 120,
  wrong_move_penalty_seconds: 10,
};

export const HANOI_INFO: HanoiInfo = {
  game: 'hanoi',
  name: 'Hanoi',
  rule: "Move the disks to match the target. A disk can't go on a smaller one, and each move over the minimum adds 2 seconds.",
  limit_seconds: 120,
  extra_move_penalty_seconds: 2,
};

export const ALL_GAMES: readonly GameInfo[] = [MATH_INFO, CHESS_INFO, HANOI_INFO];
