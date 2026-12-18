import type { AnyGame } from '@/lib/game';
import chess from './chess/game';
import hanoi from './hanoi/game';
import math from './math/game';

/** Every game on the site, in the order the games page and the challenge use. Adding a game means adding it here. */
export const GAMES: readonly AnyGame[] = [math, chess, hanoi];

export function findGame(id: string): AnyGame | undefined {
  return GAMES.find((game) => game.info.id === id);
}
