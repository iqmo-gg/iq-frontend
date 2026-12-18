import { GAMES } from '@/games';

/** Today's games: every live one, in list order. The challenge and the leaderboard share it. */
export const LINEUP = GAMES.filter(({ info }) => info.status === 'live');
export const LINEUP_IDS = LINEUP.map(({ info }) => info.id);
