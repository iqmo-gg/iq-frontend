/**
 * Every call to the backend goes through here.
 * A call never throws and never waits more than 5 seconds, because the site has to work with the backend down.
 */

const TIMEOUT_MS = 5000;

export interface Reply {
  status: number;
  /** The parsed JSON, or undefined when the body was not JSON. */
  body: unknown;
}

/** Calls the backend. Null when it could not be reached in time. */
export async function callBackend(address: string, init: RequestInit = {}): Promise<Reply | null> {
  try {
    const response = await fetch(address, {
      ...init,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    return { status: response.status, body };
  } catch {
    return null;
  }
}
