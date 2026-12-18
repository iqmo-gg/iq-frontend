import type { GameDefinition } from '@/lib/game';
import { timedDeadline } from '@/lib/timed';
import { createTemplateGame, LIMIT_SECONDS } from './rules';
import { Board, Facts, offerSkip, Outcome } from './Screen';
import type { TemplateAction, TemplatePuzzle, TemplateState } from './types';

const template: GameDefinition<TemplatePuzzle, TemplateState, TemplateAction> = {
  info: {
    // The folder name, which is also the page address: /games/<id>.
    id: 'template',
    // What players see.
    name: 'Double it',
    // One line, shown before the game starts.
    rule: 'Double the number as fast as you can. A wrong answer adds 5 seconds.',
    // The most a game can take, penalties included.
    limit_seconds: LIMIT_SECONDS,
    // 'live' is listed under single games and can be played. 'maintenance' greys it out.
    // Neither adds it to the daily challenge, whose list is in src/lib/challenge/lineup.ts.
    status: 'live',
  },
  // Makes a new puzzle and its judge.
  create: createTemplateGame,
  // When the time runs out if the player does nothing.
  deadline: (_puzzle, live) => timedDeadline(LIMIT_SECONDS, live),
  // How it looks, and the word for a good ending.
  screen: { Board, Facts, Outcome, skip: offerSkip, solvedLabel: 'Solved' },
};

export default template;
