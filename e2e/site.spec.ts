import { clockSeconds, expect, shown, test } from './support';

test.describe('the site', () => {
  test('lists the three games with their rules and links', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('IQ mo.gg');
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    for (const name of ['Math', 'Chess', 'Hanoi']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
      await expect(page.getByRole('link', { name: `Play ${name}` })).toBeVisible();
    }
    await expect(page.getByText('Nothing is saved or ranked yet.')).toBeVisible();
  });

  for (const game of ['Math', 'Chess', 'Hanoi']) {
    test(`opens ${game} from the home page and comes back`, async ({ page }) => {
      await page.goto('/');
      await page.getByRole('link', { name: `Play ${game}` }).click();
      await expect(page).toHaveURL(`/games/${game.toLowerCase()}`);
      await expect(page).toHaveTitle(`${game} - iqmo.gg`);
      await expect(page.getByRole('heading', { level: 1, name: game })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
      // The home page is still in the document, hidden, so look inside the rule card only.
      await expect(page.getByRole('region', { name: 'How to play' })).toContainText('Time limit');

      await page.getByRole('link', { name: 'All games' }).click();
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    });
  }

  test('keeps the clock running while the player looks at another page', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.getByRole('link', { name: 'Play Hanoi' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'hanoi-board')).toBeVisible();

    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    await page.clock.fastForward(30_000);

    // Coming back finds the same game, 30 seconds further on.
    await page.getByRole('link', { name: 'Play Hanoi' }).click();
    await expect(shown(page, 'hanoi-board')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
    const clock = clockSeconds(await shown(page, 'clock').innerText());
    expect(clock).toBeGreaterThanOrEqual(30);
    expect(clock).toBeLessThan(40);
  });

  test('ends a game that ran out while the player was on another page', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.getByRole('link', { name: 'Play Chess' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'chess-board')).toBeVisible();

    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    await page.clock.fastForward(200_000);

    await page.getByRole('link', { name: 'Play Chess' }).click();
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
  });

  test('tells phone visitors to use a computer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/games/math', '/games/chess', '/games/hanoi']) {
      await page.goto(path);
      await expect(page.getByText('Play this on a computer for now.')).toBeVisible();
      await expect(page.getByRole('heading', { level: 1 })).toBeHidden();
      await expect(page.getByRole('button', { name: 'Start' })).toBeHidden();
    }
  });

  test('hides the phone notice on a computer', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Play this on a computer for now.')).toBeHidden();
  });

  test('answers an unknown address with a not-found page', async ({ page, pageLog }) => {
    const response = await page.goto('/games/sudoku');
    expect(response?.status()).toBe(404);
    // The browser logs the failed request itself, which is expected here.
    pageLog.errors.length = 0;
  });
});
