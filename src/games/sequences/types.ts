/** The five numbers a player sees. The answer is the sixth. */
export type Sequence = readonly [number, number, number, number, number];

export interface SequencesPuzzle {
  sequences: readonly Sequence[];
}

export interface SequencesState {
  /** One result per closed sequence, in puzzle order. */
  results: SequenceResult[];
}

export type SequenceResult = 'answered' | 'skipped';

export type SequencesAction =
  { type: 'answer'; index: number; value: number } | { type: 'skip'; index: number };
