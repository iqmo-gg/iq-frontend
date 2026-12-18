import type { Page } from '@playwright/test';
import { clockSeconds, expect, secondsFrom, shown, startGame, test } from './support';

/** Works out the answer from the question as the player sees it, such as `47 + 38`. */
function solve(text: string): number {
  const match = /^(\d+) (.) (\d+)$/.exec(text.trim());
  if (match === null) {
    throw new Error(`Not a question: ${text}`);
  }
  const a = Number(match[1]);
  const b = Number(match[3]);
  switch (match[2]) {
    case '+':
      return a + b;
    case '−':
      return a - b;
    case '×':
      return a * b;
    case '÷':
      return a / b;
    default:
      throw new Error(`Unknown sign in: ${text}`);
  }
}

async function answerOpenQuestion(page: Page): Promise<string> {
  const question = await shown(page, 'question').innerText();
  await page.getByRole('textbox').pressSequentially(String(solve(question)));
  return question;
}

test.describe('math', () => {
  test('keeps the questions hidden until Start', async ({ page }) => {
    await page.goto('/games/math?seed=3');
    await expect(page.getByRole('heading', { level: 1, name: 'Math' })).toBeVisible();
    await expect(page.getByText('Answer 10 arithmetic questions.')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(shown(page, 'question')).toHaveCount(0);

    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'progress')).toHaveText('Question 1 of 10');
    await expect(page.getByRole('textbox')).toBeFocused();
  });

  test('moves on the moment the right answer is typed, with no submit', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    const first = await answerOpenQuestion(page);
    await expect(shown(page, 'progress')).toHaveText('Question 2 of 10');
    await expect(page.getByRole('textbox')).toHaveValue('');
    await expect(page.getByRole('textbox')).toBeFocused();
    expect(await shown(page, 'question').innerText()).not.toBe(first);
    await expect(shown(page, 'marks').getByRole('listitem').first()).toHaveAttribute(
      'data-outcome',
      'answered',
    );
  });

  test('lets a wrong answer be corrected, and it costs nothing', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    const answer = solve(await shown(page, 'question').innerText());
    const box = page.getByRole('textbox');

    await box.pressSequentially(String(answer + 1));
    await page.keyboard.press('Enter');
    await expect(shown(page, 'progress')).toHaveText('Question 1 of 10');
    await expect(shown(page, 'penalty')).not.toContainText('penalt');

    await box.fill('');
    await box.pressSequentially(String(answer));
    await expect(shown(page, 'progress')).toHaveText('Question 2 of 10');
  });

  test('only takes digits', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    const box = page.getByRole('textbox');
    await box.pressSequentially('a-b.c e');
    await expect(box).toHaveValue('');
    await box.pressSequentially('9999999999');
    await expect(box).toHaveValue('999999');
  });

  test('plays all ten questions and shows a result that adds up', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    for (let question = 1; question <= 10; question++) {
      await expect(shown(page, 'progress')).toHaveText(`Question ${question} of 10`);
      await answerOpenQuestion(page);
    }

    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'solved');
    await expect(result).toContainText('Finished');
    await expect(shown(page, 'tally')).toHaveText('10 answered.');

    const rows = page.getByRole('row').filter({ visible: true });
    await expect(rows).toHaveCount(11);
    let sum = 0;
    for (const cell of await page.locator('tbody tr td:last-child').allInnerTexts()) {
      sum += secondsFrom(cell);
    }
    const total = secondsFrom(await shown(page, 'final-time').innerText());
    // A finished time is never below 0.1s, and this test can answer faster than that.
    expect(Math.abs(Math.max(0.1, sum) - total)).toBeLessThan(0.005);

    await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
    await expect(page.getByRole('button', { name: /Skip/ })).toHaveCount(0);
  });

  test('skips a question for its full 15 seconds', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    await page.getByRole('button', { name: 'Skip question (counts as 15s)' }).click();
    await expect(shown(page, 'progress')).toHaveText('Question 2 of 10');
    await expect(shown(page, 'marks').getByRole('listitem').first()).toHaveAttribute(
      'data-outcome',
      'skipped',
    );
    expect(clockSeconds(await shown(page, 'clock').innerText())).toBeGreaterThanOrEqual(15);
    // Typing still works straight after clicking the button.
    await expect(page.getByRole('textbox')).toBeFocused();
  });

  test('moves on by itself when a question runs out', async ({ page }) => {
    await page.clock.install();
    await startGame(page, 'math', 'seed=3');
    const first = await shown(page, 'question').innerText();

    await page.clock.fastForward(14_000);
    await expect(shown(page, 'progress')).toHaveText('Question 1 of 10');
    await page.clock.fastForward(1_500);

    await expect(shown(page, 'progress')).toHaveText('Question 2 of 10');
    expect(await shown(page, 'question').innerText()).not.toBe(first);
    await expect(shown(page, 'marks').getByRole('listitem').first()).toHaveAttribute(
      'data-outcome',
      'timed_out',
    );
    // The next question started when the first ran out, half a second ago.
    const left = Number(await shown(page, 'question-left').innerText());
    expect(left).toBeGreaterThan(14);
    expect(left).toBeLessThanOrEqual(14.5);
  });

  test('finishes at 2:30 when nobody answers', async ({ page }) => {
    await page.clock.install();
    await startGame(page, 'math', 'seed=3');
    await page.clock.fastForward(151_000);

    await expect(shown(page, 'result')).toContainText('Finished');
    await expect(shown(page, 'final-time')).toHaveText('2:30.00');
    await expect(shown(page, 'tally')).toHaveText('0 answered, 10 missed at 15s each.');
    await expect(page.locator('tbody tr[data-outcome="timed_out"]')).toHaveCount(10);
  });

  test('keeps the answer of a missed question to itself', async ({ page }) => {
    await startGame(page, 'math', 'seed=3');
    const skipped = await shown(page, 'question').innerText();
    await page.getByRole('button', { name: /Skip question/ }).click();
    for (let question = 2; question <= 10; question++) {
      await answerOpenQuestion(page);
    }
    const firstRow = page.locator('tbody tr').first();
    await expect(firstRow).toContainText(skipped);
    await expect(firstRow).not.toContainText('=');
    await expect(page.locator('tbody tr').nth(1)).toContainText('=');
  });

  test('gives the same questions for the same seed, and new ones on Play again', async ({
    page,
  }) => {
    await page.clock.install();
    await startGame(page, 'math', 'seed=3');
    const first = await shown(page, 'question').innerText();
    await page.reload();
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'question')).toHaveText(first);

    await page.clock.fastForward(151_000);
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(shown(page, 'progress')).toHaveText('Question 1 of 10');
    expect(await shown(page, 'question').innerText()).not.toBe(first);
    await expect(shown(page, 'clock')).toHaveText(/^0:0\d\.\d$/);
  });

  test('stays in step with a slow backend', async ({ page }) => {
    // The fake clock stands still until the test runs it, so a slow reply cannot arrive on its own.
    const start = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 1000));
    await startGame(page, 'math', 'seed=3&latency=400');
    // Start itself takes a round trip.
    await page.clock.runFor(400);
    await expect(shown(page, 'progress')).toHaveText('Question 1 of 10');
    for (let question = 1; question <= 10; question++) {
      // The next question is there at once, before the reply to the last answer.
      await expect(shown(page, 'progress')).toHaveText(`Question ${question} of 10`);
      await answerOpenQuestion(page);
      await page.clock.runFor(400);
    }
    await expect(shown(page, 'result')).toContainText('Finished');
    await expect(shown(page, 'tally')).toHaveText('10 answered.');
    await expect(page.locator('tbody tr[data-outcome="answered"]')).toHaveCount(10);
  });
});
