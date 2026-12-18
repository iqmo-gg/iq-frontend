import { callBackend } from '../backend';
import { type GameResult, isObject } from './record';
import { confirmSent, getRecord, playerId } from './store';

/**
 * The calls that save results and compare them with everyone else's.
 * They never throw, because the challenge has to work with the backend down.
 */

/** One game of a day: how everyone did, and how this player did. */
export interface GameStats {
  game: string;
  players: number;
  typical_seconds: number;
  yours: { seconds: number; solved: boolean; penalty_seconds: number; score: number } | null;
}

/** A day as this player sees it. */
export interface DayView {
  day: string;
  games: GameStats[];
}

/** Saves one finished game, and returns the day. Null on any failure. */
export function sendResult(
  day: string,
  player: string,
  result: GameResult,
): Promise<DayView | null> {
  const { game, seconds, solved, penalty_seconds, estimate } = result;
  return request('/api/results', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ day, game, player, seconds, solved, penalty_seconds, estimate }),
  });
}

/** Reads the day. Null on any failure. */
export function loadDay(day: string, player: string): Promise<DayView | null> {
  return request(`/api/days/${day}?player=${encodeURIComponent(player)}`);
}

async function request(address: string, init: RequestInit = {}): Promise<DayView | null> {
  const reply = await callBackend(address, init);
  return reply?.status === 200 ? readDayView(reply.body) : null;
}

/** Checks the shape of an answer. Null when it is not a day. */
export function readDayView(json: unknown): DayView | null {
  if (!isObject(json) || typeof json.day !== 'string' || !Array.isArray(json.games)) {
    return null;
  }
  const games: unknown[] = json.games;
  return games.every(isGameStats) ? { day: json.day, games } : null;
}

function isGameStats(value: unknown): value is GameStats {
  return (
    isObject(value) &&
    typeof value.game === 'string' &&
    typeof value.players === 'number' &&
    typeof value.typical_seconds === 'number' &&
    (value.yours === null ||
      (isObject(value.yours) &&
        typeof value.yours.seconds === 'number' &&
        typeof value.yours.solved === 'boolean' &&
        typeof value.yours.penalty_seconds === 'number' &&
        typeof value.yours.score === 'number'))
  );
}

let queue: Promise<void> = Promise.resolve();

/**
 * Sends every result the backend has not confirmed, then makes sure the day has been read.
 * Calls wait for each other, so no result is on its way twice.
 * It resolves with true when every result of the day has been confirmed.
 */
export function syncDay(day: string, onView: (view: DayView) => void): Promise<boolean> {
  const done = queue.then(async () => {
    const player = playerId();
    let latest: DayView | null = null;
    for (const result of getRecord(day).results) {
      if (!result.sent) {
        latest = await sendResult(day, player, result);
        if (latest !== null) {
          confirmSent(day, result.game);
          onView(latest);
        }
      }
    }
    latest ??= await loadDay(day, player);
    if (latest !== null) {
      onView(latest);
    }
    return getRecord(day).results.every(({ sent }) => sent);
  });
  queue = done.then(() => undefined);
  return done;
}
