import type { Page } from '@playwright/test';
import { expect, test } from './support';

type Health = { status: number; database: string };

/** Answers /api/health with the given replies in turn, and the last one for every later call. */
async function answerHealth(page: Page, replies: (Health | 'abort')[]) {
  let calls = 0;
  await page.route('**/api/health', async (route) => {
    const reply = replies[Math.min(calls, replies.length - 1)];
    calls += 1;
    if (reply === 'abort') {
      await route.abort();
      return;
    }
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        database: reply.database,
        python: '3.14.0',
        time: '2026-12-17T12:00:00.000Z',
      }),
    });
  });
}

async function expectRows(page: Page, backend: [string, string], database: [string, string]) {
  const site = page.getByTestId('status-site').filter({ visible: true });
  await expect(site).toHaveText('Working');
  const backendRow = page.getByTestId('status-backend').filter({ visible: true });
  await expect(backendRow).toHaveText(backend[0]);
  await expect(backendRow).toHaveAttribute('data-state', backend[1]);
  const databaseRow = page.getByTestId('status-database').filter({ visible: true });
  await expect(databaseRow).toHaveText(database[0]);
  await expect(databaseRow).toHaveAttribute('data-state', database[1]);
}

test.describe('the status page', () => {
  test('shows everything working', async ({ page }) => {
    await answerHealth(page, [{ status: 200, database: 'ok' }]);
    await page.goto('/status');
    await expect(page).toHaveTitle('Status - iqmo.gg');
    await expectRows(page, ['Working', 'ok'], ['Working', 'ok']);
  });

  test('shows a working backend with an unreachable database', async ({ page, pageLog }) => {
    await answerHealth(page, [{ status: 503, database: 'unreachable' }]);
    await page.goto('/status');
    await expectRows(page, ['Working', 'ok'], ['Not reachable', 'down']);
    // The browser logs a failed request itself, which is expected here.
    pageLog.errors.length = 0;
  });

  test('shows a database that is not set up', async ({ page, pageLog }) => {
    await answerHealth(page, [{ status: 503, database: 'not_configured' }]);
    await page.goto('/status');
    await expectRows(page, ['Working', 'ok'], ['Not set up', 'down']);
    pageLog.errors.length = 0;
  });

  test('shows a backend that cannot be reached', async ({ page, pageLog }) => {
    await answerHealth(page, ['abort']);
    await page.goto('/status');
    await expectRows(page, ['Not reachable', 'down'], ['Not reachable', 'down']);
    pageLog.errors.length = 0;
  });

  test('checks again on request', async ({ page, pageLog }) => {
    await answerHealth(page, ['abort']);
    await page.goto('/status');
    await expectRows(page, ['Not reachable', 'down'], ['Not reachable', 'down']);
    await answerHealth(page, [{ status: 200, database: 'ok' }]);
    await page.getByRole('button', { name: 'Check again' }).click();
    await expectRows(page, ['Working', 'ok'], ['Working', 'ok']);
    pageLog.errors.length = 0;
  });

  test('is linked from the home page', async ({ page }) => {
    await answerHealth(page, [{ status: 200, database: 'ok' }]);
    await page.goto('/');
    await page.getByRole('link', { name: 'Status' }).click();
    await expect(page).toHaveURL('/status');
  });
});
