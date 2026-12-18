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

/** Skips a test while its game is not playable, which shows as a games page card without a link. */
export async function skipUnlessLive(request: APIRequestContext, game: string) {
  const games = await (await request.get('/games')).text();
  test.skip(!games.includes(`href="/games/${game}"`), `${game} is under maintenance`);
}

/** What the browser sends to save one finished game. */
export interface PostedResult {
  day: string;
  game: string;
  player: string;
  seconds: number;
  solved: boolean;
  penalty_seconds: number;
}

export interface FakeBackend {
  /** Every save the fake answered, in order, repeats included. */
  posted: PostedResult[];
  /** While true, every call fails as if the backend were down. */
  failing: boolean;
  /** Forgets every nickname, as the real backend does after 48 hours. */
  forgetNicknames(): void;
}

/** The score the fake gives every result. */
export const FAKE_SCORE = 111;

/**
 * Stands in for the results, day and board addresses of the backend, so a test never reaches a real one.
 * It keeps results and nicknames in memory for as long as the test runs, like the real one with one result per day, game and player.
 * Every score is 111, and the number of players is the number of different players it has seen.
 * Tags are 0001, 0002 and so on, in the order players first appear.
 * Its board lists players with a nickname who have every asked game, the most recent finisher first.
 */
export async function fakeBackend(page: Page): Promise<FakeBackend> {
  const stored: PostedResult[] = [];
  const nicknames = new Map<string, string>();
  const tags = new Map<string, string>();
  const backend: FakeBackend = {
    posted: [],
    failing: false,
    forgetNicknames: () => nicknames.clear(),
  };

  const nameKey = (day: string, player: string) => `${day}/${player}`;
  const tagOf = (player: string) => {
    let tag = tags.get(player);
    if (tag === undefined) {
      tag = String(tags.size + 1).padStart(4, '0');
      tags.set(player, tag);
    }
    return tag;
  };

  const view = (day: string, player: string) => {
    const games: object[] = [];
    const seen = new Set<string>();
    for (const first of stored) {
      if (first.day !== day || seen.has(first.game)) {
        continue;
      }
      seen.add(first.game);
      const all = stored.filter(({ day: d, game }) => d === day && game === first.game);
      const mine = all.find((one) => one.player === player);
      let total = 0;
      for (const { seconds } of all) {
        total += seconds;
      }
      games.push({
        game: first.game,
        players: all.length,
        typical_seconds: Math.round((total / all.length) * 10) / 10,
        yours:
          mine === undefined
            ? null
            : {
                seconds: mine.seconds,
                solved: mine.solved,
                penalty_seconds: mine.penalty_seconds,
                score: FAKE_SCORE,
              },
      });
    }
    return { day, games };
  };

  /** Everyone with a result for every asked game, the most recent finisher last. */
  const finishers = (day: string, asked: string[]) => {
    const order: { player: string; seconds: number }[] = [];
    for (const { player } of stored) {
      if (order.some((one) => one.player === player)) {
        continue;
      }
      const mine = stored.filter((one) => one.day === day && one.player === player);
      const results = asked.map((game) => mine.find((one) => one.game === game));
      if (results.every((one) => one !== undefined)) {
        let seconds = 0;
        for (const one of results) {
          seconds += one?.seconds ?? 0;
        }
        order.push({ player, seconds: Math.round(seconds * 100) / 100 });
      }
    }
    // `order` follows each player's first result, so sort by the last asked result saved.
    const lastSaved = (player: string) =>
      Math.max(
        ...asked.map((game) =>
          stored.findIndex((one) => one.day === day && one.player === player && one.game === game),
        ),
      );
    return order.sort((one, other) => lastSaved(one.player) - lastSaved(other.player));
  };

  const board = (day: string, asked: string[], player: string) => {
    const done = finishers(day, asked);
    const entry = (one: { player: string; seconds: number }) => ({
      tag: tagOf(one.player),
      iq: FAKE_SCORE,
      scores: asked.map(() => FAKE_SCORE),
      seconds: one.seconds,
    });
    const listed = done.filter(({ player: one }) => nicknames.has(nameKey(day, one))).reverse();
    const rows = listed.map((one, index) => ({
      rank: index + 1,
      nickname: nicknames.get(nameKey(day, one.player)),
      ...entry(one),
      you: one.player === player,
    }));
    const mine = done.find((one) => one.player === player);
    let you = null;
    if (mine !== undefined) {
      const nickname = nicknames.get(nameKey(day, player)) ?? null;
      const later = done.slice(done.indexOf(mine) + 1);
      const rank =
        nickname === null
          ? 1 + later.filter(({ player: one }) => nicknames.has(nameKey(day, one))).length
          : listed.indexOf(mine) + 1;
      you = { rank, listed: nickname !== null, nickname, ...entry(mine) };
    }
    return { day, games: asked, players: listed.length, rows, you };
  };

  await page.route('**/api/results', async (route) => {
    if (backend.failing) {
      await route.abort();
      return;
    }
    const body = route.request().postDataJSON() as PostedResult;
    backend.posted.push(body);
    const known = stored.some(
      ({ day, game, player }) => day === body.day && game === body.game && player === body.player,
    );
    if (!known) {
      stored.push(body);
      tagOf(body.player);
    }
    await route.fulfill({ json: view(body.day, body.player) });
  });
  await page.route('**/api/days/*', async (route) => {
    if (backend.failing) {
      await route.abort();
      return;
    }
    const url = new URL(route.request().url());
    const day = url.pathname.split('/').pop() ?? '';
    await route.fulfill({ json: view(day, url.searchParams.get('player') ?? '') });
  });
  await page.route('**/api/days/*/board*', async (route) => {
    if (backend.failing) {
      await route.abort();
      return;
    }
    const url = new URL(route.request().url());
    const day = url.pathname.split('/')[3] ?? '';
    const asked = url.searchParams.getAll('games');
    await route.fulfill({ json: board(day, asked, url.searchParams.get('player') ?? '') });
  });
  await page.route('**/api/days/*/players/*', async (route) => {
    if (backend.failing) {
      await route.abort();
      return;
    }
    const parts = new URL(route.request().url()).pathname.split('/');
    const [day, player] = [parts[3] ?? '', decodeURIComponent(parts[5] ?? '')];
    const { nickname } = route.request().postDataJSON() as { nickname: string };
    const clean = nickname.trim().replace(/\s+/g, ' ');
    if (clean.length < 1 || clean.length > 20) {
      await route.fulfill({ status: 422, json: { detail: 'bad nickname' } });
      return;
    }
    nicknames.set(nameKey(day, player), clean);
    await route.fulfill({ json: { nickname: clean, tag: tagOf(player) } });
  });
  return backend;
}

/**
 * Drops the console errors that Chrome writes for requests the test made fail on purpose.
 * Any other error stays, and still fails the test.
 */
export function forgetFailedRequests(log: { errors: string[] }) {
  const others = log.errors.filter((message) => !message.startsWith('Failed to load resource'));
  log.errors.length = 0;
  log.errors.push(...others);
}
