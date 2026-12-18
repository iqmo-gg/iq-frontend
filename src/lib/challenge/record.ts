import { round2 } from '../anchored';
import type { Snapshot } from '../contract';
import type { Estimate } from '../referee';

/** What the browser remembers about one day's challenge. */

export interface GameResult {
  game: string;
  seconds: number;
  solved: boolean;
  penalty_seconds: number;
  estimate: Estimate;
  /** True once the backend has confirmed it. */
  sent: boolean;
}

export interface ChallengeRecord {
  day: string;
  results: readonly GameResult[];
}

/** Reads a stored record. Anything missing, broken or from another day counts as nothing played. */
export function readRecord(text: string | null, day: string): ChallengeRecord {
  const empty: ChallengeRecord = { day, results: [] };
  if (text === null) {
    return empty;
  }
  try {
    const stored: unknown = JSON.parse(text);
    if (isObject(stored) && stored.day === day && Array.isArray(stored.results)) {
      const results: unknown[] = stored.results;
      if (results.every(isGameResult)) {
        return { day, results };
      }
    }
  } catch {
    // Not JSON, so there is nothing to read.
  }
  return empty;
}

/** Adds a result. The first one for a game stands. */
export function addResult(record: ChallengeRecord, result: GameResult): ChallengeRecord {
  if (record.results.some(({ game }) => game === result.game)) {
    return record;
  }
  return { ...record, results: [...record.results, result] };
}

/** Notes that the backend has a game's result. */
export function markSent(record: ChallengeRecord, gameId: string): ChallengeRecord {
  return {
    ...record,
    results: record.results.map((result) =>
      result.game === gameId ? { ...result, sent: true } : result,
    ),
  };
}

/** The first game without a result, or null when every game has one. */
export function nextGame(lineup: readonly string[], record: ChallengeRecord): string | null {
  return lineup.find((id) => !record.results.some(({ game }) => game === id)) ?? null;
}

export function resultFrom(
  gameId: string,
  snapshot: Snapshot<unknown>,
  estimate: Estimate,
): GameResult {
  return {
    game: gameId,
    seconds: snapshot.seconds,
    solved: snapshot.status === 'solved',
    penalty_seconds: snapshot.penalty_seconds,
    estimate,
    sent: false,
  };
}

/** The time of the whole lineup so far, to a hundredth of a second. */
export function totalSeconds(lineup: readonly string[], record: ChallengeRecord): number {
  let total = 0;
  for (const { game, seconds } of record.results) {
    if (lineup.includes(game)) {
      total += seconds;
    }
  }
  return round2(total);
}

function isGameResult(value: unknown): value is GameResult {
  return (
    isObject(value) &&
    typeof value.game === 'string' &&
    typeof value.seconds === 'number' &&
    typeof value.solved === 'boolean' &&
    typeof value.penalty_seconds === 'number' &&
    isObject(value.estimate) &&
    typeof value.estimate.seconds === 'number' &&
    typeof value.estimate.spread === 'number' &&
    typeof value.sent === 'boolean'
  );
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
