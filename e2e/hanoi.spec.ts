import type { Page } from '@playwright/test';
import { canMove, type HanoiMove, moveDisk, shortestPath, topDisk } from '../src/games/hanoi/rules';
import { expect, secondsFrom, shown, skipUnlessLive, startGame, test } from './support';

async function readDisks(page: Page, testId: 'hanoi-board' | 'hanoi-target'): Promise<number[]> {
  const text = await shown(page, testId).getAttribute('data-disks');
  if (text === null) {
    throw new Error(`No disks on ${testId}`);
  }
  return text.split(',').map(Number);
}

async function makeMove(page: Page, move: HanoiMove) {
  await shown(page, `peg-${move.from}`).click();
  await shown(page, `peg-${move.to}`).click();
}

/** A legal move that is immediately undone, to waste two moves. */
function anyMove(disks: number[]): HanoiMove {
  for (let from = 0; from < 3; from++) {
    for (let to = 0; to < 3; to++) {
      if (canMove(disks, from, to)) {
        return { from, to };
      }
    }
  }
  throw new Error('No legal move');
}

test.describe('hanoi', () => {
  test.beforeEach(({ request }) => skipUnlessLive(request, 'hanoi'));

  test('keeps the puzzle hidden until Start', async ({ page }) => {
    await page.goto('/games/hanoi?seed=5');
    await expect(page.getByText('Move the disks to match the target.')).toBeVisible();
    await expect(shown(page, 'hanoi-board')).toHaveCount(0);
    await expect(shown(page, 'hanoi-target')).toHaveCount(0);

    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'hanoi-board')).toBeVisible();
    await expect(shown(page, 'hanoi-target')).toBeVisible();
    const minimum = Number(await shown(page, 'minimum-moves').innerText());
    expect(minimum).toBeGreaterThanOrEqual(8);
    expect(minimum).toBeLessThanOrEqual(12);
    await expect(shown(page, 'moves')).toHaveText('0');
  });

  test('solves in the minimum number of moves with no penalty', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    const start = await readDisks(page, 'hanoi-board');
    const target = await readDisks(page, 'hanoi-target');
    const path = shortestPath(start, target);
    expect(path).toHaveLength(Number(await shown(page, 'minimum-moves').innerText()));

    for (const [index, move] of path.entries()) {
      await makeMove(page, move);
      await expect(shown(page, 'moves')).toHaveText(String(index + 1));
    }

    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'solved');
    await expect(result).toContainText(`Solved in the minimum ${path.length} moves.`);
    await expect(result).not.toContainText('penalt');
    expect(await readDisks(page, 'hanoi-board')).toEqual(target);
    expect(secondsFrom(await shown(page, 'final-time').innerText())).toBeLessThan(30);
    // The pegs no longer respond.
    await expect(shown(page, 'peg-0')).toBeDisabled();
  });

  test('adds 2 seconds for each move over the minimum', async ({ page }) => {
    await page.clock.install();
    await startGame(page, 'hanoi', 'seed=5');
    const start = await readDisks(page, 'hanoi-board');
    const target = await readDisks(page, 'hanoi-target');
    const path = shortestPath(start, target);

    // Waste two moves first: one move there and back.
    const wasted = anyMove(start);
    await makeMove(page, wasted);
    await makeMove(page, { from: wasted.to, to: wasted.from });
    expect(await readDisks(page, 'hanoi-board')).toEqual(start);
    await expect(shown(page, 'extra-moves')).toHaveText('0');

    for (const move of path) {
      await makeMove(page, move);
    }
    await expect(shown(page, 'extra-moves')).toHaveText('2');
    const result = shown(page, 'result');
    await expect(result).toContainText('Includes +4s in penalties.');
    await expect(result).toContainText(`Solved in ${path.length + 2} moves, 2 over the minimum.`);
    const total = secondsFrom(await shown(page, 'final-time').innerText());
    expect(total).toBeGreaterThanOrEqual(4);
    expect(total).toBeLessThan(30);
  });

  test('shows the penalty on the clock as soon as an extra move is made', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    const start = await readDisks(page, 'hanoi-board');
    const minimum = Number(await shown(page, 'minimum-moves').innerText());
    const wasted = anyMove(start);
    for (let made = 0; made < minimum; made++) {
      const forward = made % 2 === 0;
      await makeMove(page, forward ? wasted : { from: wasted.to, to: wasted.from });
    }
    await expect(shown(page, 'penalty')).not.toContainText('penalt');
    const forward = minimum % 2 === 0;
    await makeMove(page, forward ? wasted : { from: wasted.to, to: wasted.from });
    await expect(shown(page, 'penalty')).toHaveText('Includes +2s in penalties');
    await expect(shown(page, 'extra-moves')).toHaveText('1');
  });

  test('refuses a larger disk on a smaller one without counting a move', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    const disks = await readDisks(page, 'hanoi-board');
    // Find a peg whose top disk cannot go onto another peg.
    let blocked: HanoiMove | null = null;
    for (let from = 0; from < 3 && blocked === null; from++) {
      for (let to = 0; to < 3; to++) {
        if (from !== to && topDisk(disks, from) !== null && !canMove(disks, from, to)) {
          blocked = { from, to };
          break;
        }
      }
    }
    if (blocked === null) {
      throw new Error('This puzzle has no blocked move to try');
    }

    await shown(page, `peg-${blocked.from}`).click();
    await expect(shown(page, `peg-${blocked.from}`)).toHaveAttribute('data-hint', 'held');
    await expect(shown(page, `peg-${blocked.to}`)).toHaveAttribute('data-hint', 'closed');
    await shown(page, `peg-${blocked.to}`).click();

    await expect(shown(page, 'moves')).toHaveText('0');
    expect(await readDisks(page, 'hanoi-board')).toEqual(disks);
    // The disk is still in the air, so it can be put down somewhere else.
    await expect(shown(page, `peg-${blocked.from}`)).toHaveAttribute('aria-pressed', 'true');
  });

  test('lets a lifted disk be put back, which is not a move', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    const disks = await readDisks(page, 'hanoi-board');
    const move = anyMove(disks);
    const peg = shown(page, `peg-${move.from}`);

    await peg.click();
    await expect(peg).toHaveAttribute('aria-pressed', 'true');
    await expect(shown(page, `peg-${move.to}`)).toHaveAttribute('data-hint', 'open');
    await peg.click();
    await expect(peg).toHaveAttribute('aria-pressed', 'false');
    await expect(shown(page, 'moves')).toHaveText('0');
    expect(moveDisk(disks, move.from, move.to)).not.toEqual(disks);
    expect(await readDisks(page, 'hanoi-board')).toEqual(disks);
  });

  test('does nothing when an empty peg is clicked first', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=1');
    const disks = await readDisks(page, 'hanoi-board');
    const empty = [0, 1, 2].find((peg) => topDisk(disks, peg) === null);
    if (empty === undefined) {
      throw new Error('This puzzle has no empty peg');
    }
    await shown(page, `peg-${empty}`).click();
    await expect(shown(page, `peg-${empty}`)).toHaveAttribute('aria-pressed', 'false');
    await expect(shown(page, 'moves')).toHaveText('0');
  });

  test('ends unsolved at 2:00', async ({ page }) => {
    await page.clock.install();
    await startGame(page, 'hanoi', 'seed=5');
    await page.clock.fastForward(119_000);
    await expect(shown(page, 'result')).toHaveCount(0);
    await page.clock.fastForward(1_500);

    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'unsolved');
    await expect(result).toContainText('Not solved');
    await expect(result).toContainText('An unsolved game counts as the full 2:00.');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
    await expect(shown(page, 'peg-0')).toBeDisabled();
  });

  test('skips only after a second click', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    await page.getByRole('button', { name: 'Skip puzzle' }).click();
    const armed = page.getByRole('button', { name: 'Counts as 2:00. Click again to skip.' });
    await expect(armed).toBeVisible();
    await expect(shown(page, 'result')).toHaveCount(0);

    await armed.click();
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
  });

  test('forgets a half-made skip when the player clicks elsewhere', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5');
    await page.getByRole('button', { name: 'Skip puzzle' }).click();
    await expect(page.getByRole('button', { name: /Click again to skip/ })).toBeVisible();
    await shown(page, 'peg-0').click();
    await expect(page.getByRole('button', { name: 'Skip puzzle' })).toBeVisible();
    await expect(shown(page, 'result')).toHaveCount(0);
  });

  test('stays in step with a slow backend', async ({ page }) => {
    await startGame(page, 'hanoi', 'seed=5&latency=400');
    await expect(shown(page, 'hanoi-board')).toBeVisible();
    const start = await readDisks(page, 'hanoi-board');
    const target = await readDisks(page, 'hanoi-target');
    let disks = start;
    for (const move of shortestPath(start, target)) {
      await makeMove(page, move);
      disks = moveDisk(disks, move.from, move.to);
      // The disk lands at once, without waiting for the reply.
      expect(await readDisks(page, 'hanoi-board')).toEqual(disks);
    }
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved', {
      timeout: 15_000,
    });
    await expect(shown(page, 'result')).not.toContainText('penalt');
  });
});
