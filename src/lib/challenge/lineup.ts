import { findGame } from '@/games';
import type { AnyGame } from '../game';

/**
 * The daily challenge's games, in order.
 * This fixed list stands in until a way to choose each day's games is built.
 * A new game is not on it, so it can be played under single games without joining the challenge.
 */
export const CHALLENGE_GAMES: readonly string[] = ['math', 'chess', 'hanoi'];

/** Today's games: the challenge's list, without any that is missing or under maintenance. */
export const LINEUP: readonly AnyGame[] = CHALLENGE_GAMES.map((id) => findGame(id)).filter(
  (game): game is AnyGame => game !== undefined && game.info.status === 'live',
);
export const LINEUP_IDS = LINEUP.map(({ info }) => info.id);
