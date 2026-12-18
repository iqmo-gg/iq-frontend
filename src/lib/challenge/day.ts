/** The challenge's day, and the puzzles that belong to it. */

const EASTERN = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The date in US Eastern time, as `YYYY-MM-DD`. A new challenge starts at midnight there. */
export function challengeDay(now: Date): string {
  const parts = new Map(EASTERN.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`;
}

/** True for a date that exists, written as `YYYY-MM-DD`. */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return false;
  }
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

const READABLE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'full' });

/** A day for people to read, such as `Thursday, December 17, 2026`. */
export function formatDay(day: string): string {
  return READABLE.format(new Date(`${day}T00:00:00Z`));
}

/** The seed of one game's puzzle on one day (FNV-1a, 32 bits), so everyone gets the same one. */
export function daySeed(day: string, gameId: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(`${day}:${gameId}`)) {
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  }
  return hash;
}
