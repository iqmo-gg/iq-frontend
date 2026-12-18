import type { Page } from '@playwright/test';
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

/** Plays the whole challenge from the intro to the day's result, giving up on every game. */
async function playWholeDay(page: Page) {
  await page.goto('/challenge');
  await page.getByRole('button', { name: 'Begin' }).click();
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
    await expect(shown(page, 'challenge-intro')).toBeVisible();
    await page.getByRole('button', { name: 'Begin' }).click();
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
    await expect(page.getByRole('button', { name: 'Begin' })).toHaveCount(0);
  });

  test('picks up where it stopped after a reload', async ({ page }) => {
    await fakeBackend(page);
    await page.clock.install();
    await page.goto('/challenge');
    await page.getByRole('button', { name: 'Begin' }).click();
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
        await page.getByRole('button', { name: 'Begin' }).click();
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
    await page.getByRole('button', { name: 'Begin' }).click();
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
    await page.getByRole('button', { name: 'Begin' }).click();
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
    await expect(shown(page, 'challenge-intro')).toBeVisible();

    await page.getByRole('button', { name: 'Begin' }).click();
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
    await page.getByRole('button', { name: 'Begin' }).click();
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
