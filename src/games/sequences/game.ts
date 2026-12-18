import type { GameDefinition } from '@/lib/game';
import { timedDeadline } from '@/lib/timed';
import {
  applySequences,
  createSequencesGame,
  LIMIT_SECONDS,
  SKIP_SECONDS,
  settleSequences,
} from './rules';
import { Board, Facts, offerSkip, Outcome } from './Screen';
import type { SequencesAction, SequencesPuzzle, SequencesState } from './types';

const sequences: GameDefinition<SequencesPuzzle, SequencesState, SequencesAction> = {
  info: {
    id: 'sequences',
    name: 'Sequences',
    rule: `Find the next number in each of five sequences. Skipping one adds ${SKIP_SECONDS} seconds.`,
    limit_seconds: LIMIT_SECONDS,
    status: 'live',
  },
  create: createSequencesGame,
  deadline: (_puzzle, live) => timedDeadline(LIMIT_SECONDS, live),
  optimism: {
    apply: applySequences,
    settle: (_puzzle, live, now) => settleSequences(live, now),
  },
  screen: { Board, Facts, Outcome, skip: offerSkip, solvedLabel: 'Finished' },
};

export default sequences;
