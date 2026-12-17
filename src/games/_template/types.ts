/** One puzzle, as the player sees it. Never put the answer in here if it should stay hidden. */
export interface TemplatePuzzle {
  number: number;
}

/** What changes while the game is played. */
export interface TemplateState {
  wrong_answers: number;
}

/** Everything a player can do. Most games need a `skip`. */
export type TemplateAction = { type: 'answer'; value: number } | { type: 'skip' };
