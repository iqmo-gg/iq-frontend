import { callBackend } from '../backend';
import { isObject } from '../challenge/record';

/** One listed player on a day's board. */
export interface BoardRow {
  rank: number;
  nickname: string;
  tag: string;
  iq: number;
  /** One score per game, in the order of the board's games. */
  scores: number[];
  seconds: number;
  /** True for the asking player's own row. */
  you: boolean;
}

/** The asking player. When not listed, `rank` is where joining would put them. */
export interface BoardYou {
  rank: number;
  listed: boolean;
  nickname: string | null;
  tag: string;
  iq: number;
  scores: number[];
  seconds: number;
}

export interface Board {
  day: string;
  games: string[];
  /** How many players are listed. */
  players: number;
  /** The first rows, at most 100. */
  rows: BoardRow[];
  /** Null when no player was given or they have not finished. */
  you: BoardYou | null;
}

/** Reads a day's board for these games. Null on any failure. */
export async function loadBoard(
  day: string,
  games: readonly string[],
  player: string | null,
): Promise<Board | null> {
  const query = new URLSearchParams();
  for (const game of games) {
    query.append('games', game);
  }
  if (player !== null) {
    query.set('player', player);
  }
  const reply = await callBackend(`/api/days/${day}/board?${query.toString()}`);
  return reply?.status === 200 ? readBoard(reply.body) : null;
}

/** Saves a nickname for a day's board. `'invalid'` when the backend refused it, null on any other failure. */
export async function saveNickname(
  day: string,
  player: string,
  nickname: string,
): Promise<{ nickname: string; tag: string } | 'invalid' | null> {
  const reply = await callBackend(`/api/days/${day}/players/${encodeURIComponent(player)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname }),
  });
  if (reply === null) {
    return null;
  }
  if (reply.status === 422) {
    return 'invalid';
  }
  const { body } = reply;
  if (
    reply.status === 200 &&
    isObject(body) &&
    typeof body.nickname === 'string' &&
    typeof body.tag === 'string'
  ) {
    return { nickname: body.nickname, tag: body.tag };
  }
  return null;
}

/** Checks the shape of a board. Null when it is not one. */
export function readBoard(json: unknown): Board | null {
  if (
    !isObject(json) ||
    typeof json.day !== 'string' ||
    !isStrings(json.games) ||
    typeof json.players !== 'number' ||
    !Array.isArray(json.rows)
  ) {
    return null;
  }
  const rows: unknown[] = json.rows;
  if (!rows.every(isRow) || !(json.you === null || isYou(json.you))) {
    return null;
  }
  return { day: json.day, games: json.games, players: json.players, rows, you: json.you };
}

function isRow(value: unknown): value is BoardRow {
  return (
    isObject(value) &&
    typeof value.rank === 'number' &&
    typeof value.nickname === 'string' &&
    typeof value.you === 'boolean' &&
    isEntry(value)
  );
}

function isYou(value: unknown): value is BoardYou {
  return (
    isObject(value) &&
    typeof value.rank === 'number' &&
    typeof value.listed === 'boolean' &&
    (value.nickname === null || typeof value.nickname === 'string') &&
    isEntry(value)
  );
}

function isEntry(value: Record<string, unknown>): boolean {
  return (
    typeof value.tag === 'string' &&
    typeof value.iq === 'number' &&
    Array.isArray(value.scores) &&
    value.scores.every((score) => typeof score === 'number') &&
    typeof value.seconds === 'number'
  );
}

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}
