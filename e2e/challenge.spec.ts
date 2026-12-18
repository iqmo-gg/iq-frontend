import type { Page } from '@playwright/test';
import { QUOTE_SETS } from '../src/lib/challenge/quotes';
import { expect, fakeBackend, forgetFailedRequests, shown, test } from './support';

const NO_COMPARISON = 'The comparison is not available right now.';

/** Presses Start on the Math rule card, and lets all 150 seconds pass with no answer. */
async function runOutMath(page: Page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(shown(page, 'question')).toBeVisible();
  await page.clock.fastForward(151_000);
  await expect(shown(page, 'final-time')).toHaveText('2:30.00');
}

/** Presses Start on a Chess or Hanoi rule card, then skips the puzzle with its two clicks. */
async function skipPuzzle(page: Page) {
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Skip puzzle' }).click();
  await page.getByRole('button', { name: 'Counts as 2:00. Click again to skip.' }).click();
  await expect(shown(page, 'final-time')).toHaveText('2:00.00');
}

/** Plays the whole challenge from the first rule card to the day's result, giving up on every game. */
async function playWholeDay(page: Page, query = '') {
  await page.goto(query === '' ? '/challenge' : `/challenge?${query}`);
  await runOutMath(page);
  await skipPuzzle(page);
  await skipPuzzle(page);
  await page.getByRole('button', { name: "See today's result" }).click();
  await expect(shown(page, 'challenge-done')).toBeVisible();
}

test.describe('the challenge', () => {
  test('plays every game in a row and ends with the day result', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await page.goto('/challenge');
    await expect(shown(page, 'challenge-next')).toBeVisible();
    await expect(shown(page, 'challenge-progress')).toHaveText('Game 1 of 3');
    await runOutMath(page);

    // The summary of Math and the Start of Chess are on one screen.
    await expect(shown(page, 'challenge-progress')).toHaveText('Game 1 of 3');
    await expect(shown(page, 'summary-score-math')).toHaveText('Score 111');
    await expect(shown(page, 'summary-math')).toContainText('2:30.00');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Next: Chess' })).toBeVisible();

    await skipPuzzle(page);
    await expect(shown(page, 'summary-score-chess')).toHaveText('Score 111');
    await skipPuzzle(page);
    await page.getByRole('button', { name: "See today's result" }).click();

    const done = shown(page, 'challenge-done');
    await expect(done).toBeVisible();
    await expect(shown(page, 'summary-math')).toContainText('2:30.00');
    await expect(shown(page, 'summary-chess')).toContainText('2:00.00');
    await expect(shown(page, 'summary-hanoi')).toContainText('2:00.00');
    await expect(shown(page, 'challenge-total')).toHaveText('6:30.00');
    await expect(shown(page, 'challenge-iq')).toHaveText('Relative IQ 111');
  });

  test('allows one attempt per game', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);

    await page.reload();
    await expect(shown(page, 'challenge-done')).toBeVisible();
    await expect(shown(page, 'challenge-total')).toHaveText('6:30.00');
    await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
  });

  test('picks up where it stopped after a reload', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'summary-score-math')).toHaveText('Score 111');

    await page.reload();
    await expect(shown(page, 'challenge-progress')).toHaveText('Game 2 of 3');
    await expect(shown(page, 'summary-math')).toContainText('2:30.00');
    await expect(shown(page, 'summary-score-math')).toHaveText('Score 111');
    const rules = page.getByRole('region', { name: 'How to play' });
    await expect(rules.getByRole('heading', { level: 2, name: 'Chess' })).toBeVisible();
    await expect(rules.getByRole('button', { name: 'Start' })).toBeVisible();
  });

  test('gives everyone the same puzzles on the same day', async ({ browser, baseURL }) => {
    // Each visit is a new browser context, so nothing is remembered between them.
    async function firstQuestion(day: string): Promise<string> {
      const context = await browser.newContext({ baseURL });
      try {
        const page = await context.newPage();
        await fakeBackend(page);
        await page.goto(`/challenge?day=${day}`);
        await page.getByRole('button', { name: 'Start' }).click();
        return await shown(page, 'question').innerText();
      } finally {
        await context.close();
      }
    }

    const first = await firstQuestion('2026-12-01');
    expect(await firstQuestion('2026-12-01')).toBe(first);
    expect(await firstQuestion('2026-12-02')).not.toBe(first);
  });

  test('still plays to the end with the backend down', async ({ page, pageLog }) => {
    const backend = await fakeBackend(page);
    backend.failing = true;
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'summary-math')).toContainText(NO_COMPARISON);
    await skipPuzzle(page);
    await skipPuzzle(page);
    await page.getByRole('button', { name: "See today's result" }).click();

    const done = shown(page, 'challenge-done');
    await expect(done).toContainText(NO_COMPARISON);
    await expect(shown(page, 'challenge-total')).toHaveText('6:30.00');
    await expect(shown(page, 'challenge-iq')).toHaveCount(0);
    await expect(shown(page, 'summary-score-math')).toHaveText('-');
    expect(backend.posted).toEqual([]);
    // Chrome logs every request that fails, which is the point here.
    forgetFailedRequests(pageLog);
  });

  test('lets a new player play the day again', async ({ page }) => {
    const backend = await fakeBackend(page);
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'summary-math')).toContainText('You are the first today');

    // The link keeps the finished challenge open in a hidden page, which the button has to drop.
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL('/');
    // The button reloads the page. A mark on the old page is gone once the new one has loaded.
    await page.evaluate(() => {
      (window as unknown as { oldPage: boolean }).oldPage = true;
    });
    await page.getByRole('button', { name: 'New player' }).click();
    await page.waitForFunction(() => !('oldPage' in window));
    await page.getByRole('link', { name: "Play today's challenge" }).click();
    await expect(shown(page, 'challenge-next')).toBeVisible();

    await runOutMath(page);
    await expect(shown(page, 'summary-math')).toContainText('Played by 2');
    expect(backend.posted.map(({ game }) => game)).toEqual(['math', 'math']);
    const [first, second] = backend.posted;
    expect(first.player).not.toBe(second.player);
  });

  test('sends a result again when the first try failed', async ({ page, pageLog }) => {
    const backend = await fakeBackend(page);
    backend.failing = true;
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'summary-math')).toContainText(NO_COMPARISON);
    expect(backend.posted).toEqual([]);

    backend.failing = false;
    await page.reload();
    await expect(shown(page, 'summary-score-math')).toHaveText('Score 111');
    expect(backend.posted.map(({ game }) => game)).toEqual(['math']);
    // Chrome logs the requests that failed on purpose.
    forgetFailedRequests(pageLog);
  });
});

/** Types a nickname into the form on the day's result and presses its button. */
async function joinAs(page: Page, nickname: string, button = 'Join the leaderboard') {
  await page.getByRole('textbox', { name: 'Nickname' }).fill(nickname);
  await page.getByRole('button', { name: button }).click();
}

/** The player's own row has the mark, and the others do not. */
async function expectOwnRow(page: Page, nickname: string) {
  const own = shown(page, 'board-row').filter({ hasText: nickname });
  await expect(own).toHaveAttribute('data-you', 'true');
  await expect(shown(page, 'board-row').and(page.locator('[data-you="true"]'))).toHaveCount(1);
}

test.describe('nicknames and the leaderboard', () => {
  test('opens on the first game with no intro screen', async ({ page }) => {
    await fakeBackend(page);
    await page.goto('/challenge');
    await expect(shown(page, 'challenge-progress')).toHaveText('Game 1 of 3');
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Math' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Begin' })).toHaveCount(0);
  });

  test('shows the challenge day on the home page', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-18T04:30:00Z') });
    await page.goto('/');
    await expect(page.getByTestId('menu-challenge').getByTestId('menu-day')).toHaveText(
      'Thursday, December 17, 2026',
    );
  });

  test('lets a finished player join the leaderboard', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);
    await expect(shown(page, 'standing-rank')).toHaveText('You would be 1st of 1.');

    await joinAs(page, ' Neo ');
    await expect(shown(page, 'standing-rank')).toHaveText("1st of 1 on today's leaderboard");
    await expect(shown(page, 'standing-name')).toHaveText('Playing as Neo #0001');
    await expect(shown(page, 'standing-mogged')).toHaveCount(0);

    await page.reload();
    await expect(shown(page, 'standing-name')).toHaveText('Playing as Neo #0001');
    await expect(page.getByRole('textbox', { name: 'Nickname' })).toHaveCount(0);
  });

  test('ranks two players and marks the player on the leaderboard', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);
    await joinAs(page, 'Neo');
    await expect(shown(page, 'standing-name')).toHaveText('Playing as Neo #0001');

    // The result has its own Home link too, so use the one in the page header.
    await page.locator('header').getByRole('link', { name: 'Home' }).click();
    await expect(page).toHaveURL('/');
    await page.evaluate(() => {
      (window as unknown as { oldPage: boolean }).oldPage = true;
    });
    await page.getByRole('button', { name: 'New player' }).click();
    await page.waitForFunction(() => !('oldPage' in window));

    await playWholeDay(page);
    await joinAs(page, 'Trinity');
    await expect(shown(page, 'standing-rank')).toHaveText("1st of 2 on today's leaderboard");
    await expect(shown(page, 'standing-mogged')).toHaveText('You mogged 1 player.');

    await shown(page, 'mini-board').getByRole('link', { name: 'See the leaderboard' }).click();
    await expect(page).toHaveURL('/leaderboard');
    await expect(shown(page, 'board-row')).toHaveCount(2);
    await expect(shown(page, 'board-count')).toContainText('2 players');
    await expectOwnRow(page, 'Trinity');
  });

  test('lists the player in the compact leaderboard and links to the full one', async ({
    page,
  }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);
    await joinAs(page, 'Neo');

    // The header row is hidden, so look at the name and IQ cells and not at the whole text.
    const mini = shown(page, 'mini-board');
    const rows = mini.getByTestId('mini-board-row');
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveAttribute('data-rank', '1');
    await expect(rows).toHaveAttribute('data-you', 'true');
    await expect(rows.getByRole('rowheader')).toHaveText('Neo');
    await expect(rows.getByRole('cell').last()).toHaveText('111');
    await expect(rows).not.toContainText('0001');

    await mini.getByRole('link', { name: 'See the leaderboard' }).click();
    await expect(page).toHaveURL('/leaderboard');
    await expect(shown(page, 'board-row')).toHaveCount(1);
  });

  test('shows a nickname as plain text', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);
    await joinAs(page, '<b>Neo</b>');
    await expect(shown(page, 'standing-name')).toHaveText('Playing as <b>Neo</b> #0001');

    await shown(page, 'mini-board').getByRole('link', { name: 'See the leaderboard' }).click();
    const row = shown(page, 'board-row');
    await expect(row).toHaveCount(1);
    await expect(row.getByRole('rowheader')).toContainText('<b>Neo</b> #0001');
    await expect(row.locator('b')).toHaveCount(0);
  });

  test('says so when the backend is down', async ({ page, pageLog }) => {
    const backend = await fakeBackend(page);
    backend.failing = true;
    await page.clock.install();
    await playWholeDay(page);
    await expect(shown(page, 'standing-rank')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Nickname' })).toHaveCount(0);
    await expect(shown(page, 'mini-board')).toContainText(
      'The leaderboard is not available right now.',
    );

    await page.goto('/leaderboard');
    await expect(page.getByText('The leaderboard is not available right now.')).toBeVisible();
    // Chrome logs the requests that failed on purpose.
    forgetFailedRequests(pageLog);
  });

  test('puts a returning player on the next day with the remembered nickname', async ({ page }) => {
    const backend = await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page, 'day=2026-12-01');
    await joinAs(page, 'Neo');
    await expect(shown(page, 'standing-name')).toHaveText('Playing as Neo #0001');

    backend.forgetNicknames();
    await playWholeDay(page, 'day=2026-12-02');
    await expect(shown(page, 'standing-rank')).toHaveText("1st of 1 on today's leaderboard");
    await expect(shown(page, 'standing-name')).toHaveText('Playing as Neo #0001');
    await expect(page.getByRole('textbox', { name: 'Nickname' })).toHaveCount(0);
  });

  test('shows a quote from the set for the relative IQ', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await playWholeDay(page);
    await expect(shown(page, 'challenge-iq')).toHaveText('Relative IQ 111');
    // The set with the highest limit that is not above 111.
    const set = QUOTE_SETS.filter(({ from }) => from <= 111).sort((a, b) => b.from - a.from)[0];
    expect(set?.quotes).toContain(await shown(page, 'challenge-quote').innerText());
    await expect(page.getByText('For fun, not a real IQ test.')).toHaveCount(0);
  });

  test('draws the score curves', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'curve-math')).toBeVisible();
    await skipPuzzle(page);
    await skipPuzzle(page);
    await page.getByRole('button', { name: "See today's result" }).click();
    await expect(shown(page, 'curve-iq')).toBeVisible();
  });

  test('draws no curve with the backend down', async ({ page, pageLog }) => {
    const backend = await fakeBackend(page);
    backend.failing = true;
    await page.clock.install();
    await page.goto('/challenge');
    await runOutMath(page);
    await expect(shown(page, 'summary-math')).toContainText(NO_COMPARISON);
    await expect(shown(page, 'curve-math')).toHaveCount(0);
    await skipPuzzle(page);
    await skipPuzzle(page);
    await page.getByRole('button', { name: "See today's result" }).click();
    await expect(shown(page, 'challenge-done')).toContainText(NO_COMPARISON);
    await expect(shown(page, 'curve-iq')).toHaveCount(0);
    // Chrome logs the requests that failed on purpose.
    forgetFailedRequests(pageLog);
  });
});
