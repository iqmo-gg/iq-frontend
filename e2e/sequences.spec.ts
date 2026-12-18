import { answerOf, makePuzzle } from '../src/games/sequences/rules';
import { seededRng } from '../src/lib/random';
import { expect, secondsFrom, shown, skipUnlessLive, startGame, test } from './support';

const seed = 1;
const { sequences } = makePuzzle(seededRng(seed));

test.describe('Sequences', () => {
  test.beforeEach(({ request }) => skipUnlessLive(request, 'sequences'));

  test('opens from Single games and solves five sequences by typing', async ({ page }) => {
    await page.goto('/games');
    await expect(page.getByRole('link', { name: 'Play Sequences' })).toHaveAttribute(
      'href',
      '/games/sequences',
    );

    // The fake clock stands still until the test runs it, so a slow reply cannot arrive on its own.
    const start = new Date('2026-01-01T00:00:00Z');
    await page.clock.install({ time: start });
    await page.clock.pauseAt(new Date(start.getTime() + 1000));
    await page.goto(`/games/sequences?seed=${seed}&latency=400`);
    await expect(page.getByText('Find the next number in each of five sequences.')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await page.getByRole('button', { name: 'Start' }).click();
    // Start takes a round trip.
    await page.clock.runFor(400);

    const box = page.getByRole('textbox');
    await expect(box).toBeFocused();
    await box.pressSequentially('0');
    await expect(box).toHaveValue('0');
    await expect(shown(page, 'progress')).toHaveText('Sequence 1 of 5');

    for (const [index, sequence] of sequences.entries()) {
      await expect(shown(page, 'sequence')).toHaveText(sequence.join(', '));
      expect((await shown(page, 'sequence').innerText()).split(', ')).toHaveLength(5);
      await box.clear();
      await box.pressSequentially(String(answerOf(sequence)));
      if (index + 1 < sequences.length) {
        // The reply to this answer is still waiting on the clock, and the next sequence is already here.
        await expect(shown(page, 'progress')).toHaveText(`Sequence ${index + 2} of 5`);
        await expect(box).toHaveValue('');
        await expect(box).toBeFocused();
      }
      await page.clock.runFor(400);
    }

    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await expect(shown(page, 'result')).toContainText('5 of 5 answered.');
  });

  test('marks progress and ends unsolved at 2:00 when all five are skipped', async ({ page }) => {
    await startGame(page, 'sequences', `seed=${seed}`);
    const skip = page.getByRole('button', { name: 'Skip sequence (+24s)' });
    const marks = shown(page, 'marks').getByRole('listitem');
    await expect(marks).toHaveCount(5);
    for (const [index, sequence] of sequences.entries()) {
      await expect(shown(page, 'progress')).toHaveText(`Sequence ${index + 1} of 5`);
      await expect(shown(page, 'sequence')).toHaveText(sequence.join(', '));
      await expect(marks.nth(index)).toHaveAttribute('data-outcome', 'current');
      if (index > 0) {
        await expect(marks.nth(index - 1)).toHaveAttribute('data-outcome', 'skipped');
      }
      await expect(shown(page, 'result')).toHaveCount(0);
      await skip.click();
    }

    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'result')).toContainText('Not solved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
    await expect(shown(page, 'result')).toContainText('0 of 5 answered.');
    await expect(page.getByRole('cell', { name: 'Skipped' })).toHaveCount(5);
  });

  test('finishes with 24 seconds of penalty after one skip', async ({ page }) => {
    await startGame(page, 'sequences', `seed=${seed}`);
    await page.getByRole('button', { name: 'Skip sequence (+24s)' }).click();
    for (const sequence of sequences.slice(1)) {
      await expect(shown(page, 'sequence')).toHaveText(sequence.join(', '));
      await page.getByRole('textbox').pressSequentially(String(answerOf(sequence)));
    }

    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await expect(shown(page, 'result')).toContainText('Finished');
    await expect(shown(page, 'result')).toContainText('Includes +24s in penalties.');
    const time = secondsFrom(await shown(page, 'final-time').innerText());
    expect(time).toBeGreaterThanOrEqual(24);
    expect(time).toBeLessThan(120);
    await expect(shown(page, 'result')).toContainText('4 of 5 answered.');
    await expect(page.getByRole('cell', { name: 'Skipped' })).toHaveCount(1);
  });

  test('keeps the same clock and returns focus after a skip', async ({ page }) => {
    await page.clock.install();
    await startGame(page, 'sequences', `seed=${seed}`);
    await page.clock.fastForward(90_000);
    await page.getByRole('textbox').fill(String(answerOf(sequences[0])));
    await expect(shown(page, 'progress')).toHaveText('Sequence 2 of 5');
    await page.getByRole('button', { name: 'Skip sequence (+24s)' }).click();
    await expect(shown(page, 'progress')).toHaveText('Sequence 3 of 5');
    await expect(page.getByRole('textbox')).toBeFocused();
    const marks = shown(page, 'marks').getByRole('listitem');
    await expect(marks.nth(0)).toHaveAttribute('data-outcome', 'answered');
    await expect(marks.nth(1)).toHaveAttribute('data-outcome', 'skipped');
    await expect(marks.nth(2)).toHaveAttribute('data-outcome', 'current');
    await expect(marks.nth(3)).toHaveAttribute('data-outcome', 'waiting');
    await page.clock.fastForward(6_000);

    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
    await expect(shown(page, 'result')).toContainText('1 of 5 answered.');
  });
});
