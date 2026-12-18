import { addResult, type ChallengeRecord, type GameResult, markSent, readRecord } from './record';

/**
 * The browser's memory of the challenge: each day's record, and a random id for this player.
 * When the browser blocks storage, both last until the page is closed.
 */

const PLAYER_KEY = 'iqmo:player';
const NICKNAME_KEY = 'iqmo:nickname';
const DAY_PREFIX = 'iqmo:challenge:';
const dayKey = (day: string) => `${DAY_PREFIX}${day}`;

/** Holds only what the browser's storage refused. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let last: { text: string | null; record: ChallengeRecord } | null = null;

function read(key: string): string | null {
  const kept = memory.get(key);
  if (kept !== undefined) {
    return kept;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, text: string): void {
  try {
    window.localStorage.setItem(key, text);
    memory.delete(key);
  } catch {
    memory.set(key, text);
  }
}

function tell(): void {
  for (const listener of [...listeners]) {
    listener();
  }
}

/** Calls `listener` whenever a record changes, in this tab or in another one. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The day's record. It is the same object until something changes, which React relies on. */
export function getRecord(day: string): ChallengeRecord {
  const text = read(dayKey(day));
  if (last === null || last.record.day !== day || last.text !== text) {
    last = { text, record: readRecord(text, day) };
  }
  return last.record;
}

function setRecord(record: ChallengeRecord): void {
  write(dayKey(record.day), JSON.stringify(record));
  tell();
}

export function saveResult(day: string, result: GameResult): void {
  setRecord(addResult(getRecord(day), result));
}

export function confirmSent(day: string, gameId: string): void {
  setRecord(markSent(getRecord(day), gameId));
}

/** Forgets a day's attempt in this browser. The backend keeps what it has. */
export function forgetDay(day: string): void {
  memory.delete(dayKey(day));
  try {
    window.localStorage.removeItem(dayKey(day));
  } catch {
    // Storage is blocked, so there was nothing in it.
  }
  tell();
}

/**
 * Temporary, for the "New player" button: forgets the player id and every day's attempt.
 * The backend keeps the old player's results.
 */
export function forgetPlayer(): void {
  memory.clear();
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (key === PLAYER_KEY || key === NICKNAME_KEY || key.startsWith(DAY_PREFIX)) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage is blocked, so there was nothing in it.
  }
  tell();
}

/** This browser's player id, or null when it has never played. Never makes one. */
export function knownPlayerId(): string | null {
  const known = read(PLAYER_KEY);
  return known !== null && /^p_[0-9a-f]{16}$/.test(known) ? known : null;
}

/** The nickname the backend last accepted from this browser, or null. */
export function rememberedNickname(): string | null {
  return read(NICKNAME_KEY);
}

export function rememberNickname(nickname: string): void {
  write(NICKNAME_KEY, nickname);
}

/** This browser's random player id, made on first use. */
export function playerId(): string {
  const known = knownPlayerId();
  if (known !== null) {
    return known;
  }
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const id = `p_${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  write(PLAYER_KEY, id);
  return id;
}
