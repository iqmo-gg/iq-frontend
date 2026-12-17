export interface HanoiPuzzle {
  game: 'hanoi';
  /** The peg (0, 1 or 2) of each disk, from smallest to largest. */
  start: number[];
  target: number[];
  minimum_moves: number;
}

export interface HanoiState {
  /** The peg of each disk, from smallest to largest. */
  disks: number[];
  moves: number;
}

export type HanoiAction = { type: 'move'; from: number; to: number } | { type: 'skip' };
