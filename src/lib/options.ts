/** Settings for one play of a game. */
export interface LocalOptions {
  /** The same seed always gives the same puzzle. */
  seed: number;
  /** Pretend network delay for a request and its reply together. 0 means none. */
  latencyMs: number;
}

/**
 * Reads the testing switches from the page address.
 * `?seed=7` fixes the puzzles, and each "Play again" moves on to the next seed.
 * `?latency=200` delays every reply, to see how the screens cope with a slow connection.
 */
export function readLocalOptions(search: string, run: number): LocalOptions {
  const params = new URLSearchParams(search);
  const seed = wholeNumber(params.get('seed'));
  const latency = wholeNumber(params.get('latency'));
  return {
    seed: seed === null ? Math.floor(Math.random() * 0x100000000) : seed + run,
    latencyMs: latency === null ? 0 : Math.min(latency, 5000),
  };
}

function wholeNumber(text: string | null): number | null {
  if (text === null || !/^\d{1,9}$/.test(text)) {
    return null;
  }
  return Number(text);
}
