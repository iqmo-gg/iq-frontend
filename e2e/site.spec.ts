import { clockSeconds, expect, shown, test } from './support';

test.describe('the site', () => {
  test('lists the three games and greys out the ones under maintenance', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('IQ mo.gg');
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    for (const name of ['Math', 'Chess', 'Hanoi']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Play Math' })).toBeVisible();
    for (const id of ['chess', 'hanoi']) {
      const card = page.getByTestId(`game-card-${id}`);
      await expect(card).toHaveAttribute('data-status', 'maintenance');
      await expect(card).toContainText('Under maintenance');
      await expect(card.getByRole('link')).toHaveCount(0);
    }
    await expect(page.getByText('Nothing is saved or ranked yet.')).toBeVisible();
  });

  test('cannot start a game under maintenance from its own address', async ({ page }) => {
    await page.goto('/games/chess');
    await expect(page.getByText('Chess is under maintenance. Check back soon.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All games' })).toBeVisible();
  });

  test('opens Math from the home page and comes back', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Play Math' }).click();
    await expect(page).toHaveURL('/games/math');
    await expect(page).toHaveTitle('Math - iqmo.gg');
    await expect(page.getByRole('heading', { level: 1, name: 'Math' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    // The home page is still in the document, hidden, so look inside the rule card only.
    await expect(page.getByRole('region', { name: 'How to play' })).toContainText('Time limit');

    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
  });

  test('keeps the clock running while the player looks at another page', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.getByRole('link', { name: 'Play Math' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'question')).toBeVisible();

    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    await page.clock.fastForward(30_000);

    // Coming back finds the same game, 30 seconds further on.
    await page.getByRole('link', { name: 'Play Math' }).click();
    await expect(shown(page, 'question')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
    const clock = clockSeconds(await shown(page, 'clock').innerText());
    expect(clock).toBeGreaterThanOrEqual(30);
    expect(clock).toBeLessThan(40);
  });

  test('ends a game that ran out while the player was on another page', async ({ page }) => {
    await page.clock.install();
    await page.goto('/');
    await page.getByRole('link', { name: 'Play Math' }).click();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'question')).toBeVisible();

    await page.getByRole('link', { name: 'All games' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'IQ mo.gg' })).toBeVisible();
    await page.clock.fastForward(200_000);

    await page.getByRole('link', { name: 'Play Math' }).click();
    await expect(shown(page, 'result')).toContainText('Finished');
    await expect(shown(page, 'final-time')).toHaveText('2:30.00');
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

  test('shows the not-found page for an unknown game', async ({ page, pageLog }) => {
    // Next.js answers 200 here, because a shared route starts replying before it knows the id.
    await page.goto('/games/sudoku');
    await expect(page.getByText('This page could not be found.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
    // The browser may log the missing page itself, which is expected here.
    pageLog.errors.length = 0;
  });
});
