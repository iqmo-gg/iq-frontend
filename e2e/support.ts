import {
  type APIRequestContext,
  test as base,
  expect,
  type Locator,
  type Page,
} from '@playwright/test';

/**
 * Every test fails if the page logs an error or throws.
 * Warnings are collected too, so a test can look at them.
 */
export const test = base.extend<{ pageLog: { errors: string[]; warnings: string[] } }>({
  pageLog: [
    async ({ page }, use) => {
      const log = { errors: [] as string[], warnings: [] as string[] };
      page.on('console', (message) => {
        if (message.type() === 'error') {
          log.errors.push(message.text());
        } else if (message.type() === 'warning') {
          log.warnings.push(message.text());
        }
      });
      page.on('pageerror', (error) => {
        log.errors.push(String(error));
      });
      await use(log);
      expect(log.errors, 'the page logged errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Finds an element by test id among what is on screen.
 * Next.js keeps the previous page in the document, hidden, so a plain lookup could match that one.
 */
export function shown(page: Page, testId: string): Locator {
  return page.getByTestId(testId).filter({ visible: true });
}

/** Opens a game and presses Start. `query` carries the testing switches, such as `seed=3`. */
export async function startGame(page: Page, game: 'math' | 'chess' | 'hanoi', query = '') {
  await page.goto(`/games/${game}${query === '' ? '' : `?${query}`}`);
  await page.getByRole('button', { name: 'Start' }).click();
}

/** Reads a final time such as `44.25s` or `2:00.00` as seconds. */
export function secondsFrom(text: string): number {
  const trimmed = text.trim();
  const minutes = /^(\d+):(\d\d\.\d\d)$/.exec(trimmed);
  if (minutes !== null) {
    return Number(minutes[1]) * 60 + Number(minutes[2]);
  }
  const seconds = /^(\d+\.\d\d)s$/.exec(trimmed);
  if (seconds !== null) {
    return Number(seconds[1]);
  }
  throw new Error(`Not a final time: ${text}`);
}

/** Reads a running clock such as `0:31.4` as seconds. */
export function clockSeconds(text: string): number {
  const match = /^(\d+):(\d\d\.\d)$/.exec(text.trim());
  if (match === null) {
    throw new Error(`Not a clock: ${text}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Skips a test while its game is not playable, which shows as a home page card without a link. */
export async function skipUnlessLive(request: APIRequestContext, game: string) {
  const home = await (await request.get('/')).text();
  test.skip(!home.includes(`href="/games/${game}"`), `${game} is under maintenance`);
}
