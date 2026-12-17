/** What the screen gets. It never includes the solution. */
export interface ChessPuzzle {
  game: 'chess';
  /** The position the player sees. */
  fen: string;
  player: 'white' | 'black';
  mate_in: number;
}

export interface ChessState {
  /** Every move played so far in UCI notation: the player's accepted moves and the opponent's replies. */
  moves: string[];
  wrong_moves: number;
}

export type ChessAction = { type: 'move'; move: string } | { type: 'skip' };
