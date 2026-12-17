import type { Page } from '@playwright/test';
import { randomInt, seededRng } from '../src/lib/random';
import samples from '../src/games/chess/samples.json';
import {
  clockSeconds,
  expect,
  secondsFrom,
  shown,
  skipUnlessLive,
  startGame,
  test,
} from './support';

type Sample = (typeof samples)[number];

const PIECE_NAMES: Record<string, string> = { q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' };

/** The first seed that makes the stand-in backend hand out each sample. */
const SEED_FOR = new Map<string, number>();
for (let seed = 0; seed < 2000 && SEED_FOR.size < samples.length; seed++) {
  const sample = samples[randomInt(seededRng(seed), 0, samples.length - 1)] as Sample;
  if (!SEED_FOR.has(sample._id)) {
    SEED_FOR.set(sample._id, seed);
  }
}

function sampleById(id: string): Sample {
  const sample = samples.find((each) => each._id === id);
  if (sample === undefined) {
    throw new Error(`No sample ${id}`);
  }
  return sample;
}

async function open(page: Page, id: string, extra = ''): Promise<Sample> {
  const sample = sampleById(id);
  await startGame(page, 'chess', `seed=${SEED_FOR.get(id)}${extra}`);
  // Make sure the seed really produced the puzzle this test is about.
  await expect(shown(page, 'chess-board')).toHaveAttribute('data-start-fen', sample.fen);
  return sample;
}

function square(page: Page, name: string) {
  return page.locator(`[data-square="${name}"]`).filter({ visible: true });
}

/** Plays a move by clicking its two squares, and picks the promotion piece when asked. */
async function play(page: Page, uci: string) {
  await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'false');
  await square(page, uci.slice(0, 2)).click();
  await square(page, uci.slice(2, 4)).click();
  const piece = uci[4];
  if (piece !== undefined) {
    await page.getByRole('button', { name: PIECE_NAMES[piece], exact: true }).click();
  }
}

async function fen(page: Page): Promise<string> {
  return (await shown(page, 'chess-board').getAttribute('data-fen')) ?? '';
}

test.describe('chess', () => {
  test.beforeEach(({ request }) => skipUnlessLive(request, 'chess'));

  test('keeps the position hidden until Start', async ({ page }) => {
    await page.goto('/games/chess?seed=1');
    await expect(page.getByText('Find the checkmate in 1 or 2 moves.')).toBeVisible();
    await expect(shown(page, 'chess-board')).toHaveCount(0);
    await expect(shown(page, 'chess-goal')).toHaveCount(0);

    await page.getByRole('button', { name: 'Start' }).click();
    await expect(shown(page, 'chess-board')).toBeVisible();
    await expect(shown(page, 'chess-goal')).toHaveText(/^Mate in [12]$/);
  });

  test('has a seed for every sample', () => {
    expect(SEED_FOR.size).toBe(samples.length);
  });

  for (const sample of samples) {
    test(`solves ${sample._id}, a mate in ${sample.mate_in} for ${sample.player}`, async ({
      page,
    }) => {
      await open(page, sample._id);
      const side = sample.player === 'white' ? 'White' : 'Black';
      await expect(shown(page, 'chess-side')).toHaveText(side);
      await expect(shown(page, 'chess-goal')).toHaveText(`Mate in ${sample.mate_in}`);
      await expect(shown(page, 'chess-message')).toHaveText(
        `${side} to move. Mate in ${sample.mate_in}.`,
      );

      const playerMoves = sample.solution.filter((_, index) => index % 2 === 0);
      for (const [turn, move] of playerMoves.entries()) {
        const before = await fen(page);
        await play(page, move);
        await expect.poll(() => fen(page)).not.toBe(before);
        if (turn < playerMoves.length - 1) {
          // The opponent answers by itself, and then it is the player's turn again.
          await expect(shown(page, 'chess-message')).toHaveText(`${side} to move. Mate in 1.`);
          await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'false');
        }
      }

      const result = shown(page, 'result');
      await expect(result).toHaveAttribute('data-status', 'solved');
      await expect(result).toContainText('Solved');
      await expect(result).not.toContainText('penalt');
      await expect(shown(page, 'chess-message')).toHaveText('Checkmate.');
      await expect(shown(page, 'wrong-moves')).toHaveText('0');
      expect(secondsFrom(await shown(page, 'final-time').innerText())).toBeLessThan(30);
      await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'true');
    });
  }

  test('shows where a clicked piece can go', async ({ page }) => {
    await open(page, 'chess-6KkcU');
    const queen = square(page, 'e3');
    const quiet = square(page, 'e4').locator('> div').last();
    await expect(quiet).not.toHaveCSS('background-image', /radial-gradient/);

    await queen.click();
    await expect(quiet).toHaveCSS('background-image', /radial-gradient/);
    await expect(square(page, 'h6').locator('> div').last()).toHaveCSS(
      'background-image',
      /radial-gradient/,
    );
    // A square the queen cannot reach stays plain.
    await expect(square(page, 'a8').locator('> div').last()).not.toHaveCSS(
      'background-image',
      /radial-gradient/,
    );

    // Clicking somewhere it cannot go is not a move. It only puts the piece down.
    const before = await fen(page);
    await square(page, 'a8').click();
    await expect(quiet).not.toHaveCSS('background-image', /radial-gradient/);
    expect(await fen(page)).toBe(before);
    await expect(shown(page, 'wrong-moves')).toHaveText('0');
  });

  test('does not let the player move the other side', async ({ page }) => {
    await open(page, 'chess-6KkcU');
    const before = await fen(page);
    await square(page, 'a7').click();
    await square(page, 'a2').click();
    expect(await fen(page)).toBe(before);
    await expect(shown(page, 'wrong-moves')).toHaveText('0');
    await expect(shown(page, 'penalty')).not.toContainText('penalt');
  });

  test('takes a wrong move back and adds 10 seconds', async ({ page }) => {
    await page.clock.install();
    const sample = await open(page, 'chess-6KkcU');
    await play(page, 'e3e4');

    await expect(shown(page, 'chess-message')).toHaveText('Not that move. +10s.');
    await expect(shown(page, 'wrong-moves')).toHaveText('1');
    await expect(shown(page, 'penalty')).toHaveText('Includes +10s in penalties');
    // The move is shown for a moment and then snaps back.
    await page.clock.runFor(1_000);
    expect(await fen(page)).toBe(sample.fen);
    await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'false');
    const clock = clockSeconds(await shown(page, 'clock').innerText());
    expect(clock).toBeGreaterThanOrEqual(10);
    expect(clock).toBeLessThan(20);

    // The puzzle can still be solved, and the penalty stays in the result.
    await play(page, 'e3h6');
    await page.clock.runFor(1_000);
    await play(page, 'd3g3');
    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'solved');
    await expect(result).toContainText('Includes +10s in penalties.');
    await expect(result).toContainText('1 wrong move along the way.');
    expect(secondsFrom(await shown(page, 'final-time').innerText())).toBeGreaterThanOrEqual(10);
  });

  test('accepts a different checkmate on the last move', async ({ page }) => {
    const sample = await open(page, 'chess-X1l0v');
    expect(sample.accepted_final_moves).toEqual(['d2e4', 'd2f3']);
    expect(sample.solution[2]).toBe('d2e4');
    await play(page, 'h6h5');
    await expect(shown(page, 'chess-message')).toHaveText('Black to move. Mate in 1.');
    await play(page, 'd2f3');
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await expect(shown(page, 'wrong-moves')).toHaveText('0');
  });

  test('accepts a queen where the listed solution promotes to a rook', async ({ page }) => {
    const sample = await open(page, 'chess-y3KEX');
    expect(sample.solution).toEqual(['h7h8r']);
    await play(page, 'h7h8q');
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await expect(shown(page, 'wrong-moves')).toHaveText('0');
  });

  test('asks what a pawn becomes, and lets the player back out', async ({ page }) => {
    const sample = await open(page, 'chess-y3KEX');
    await square(page, 'h7').click();
    await square(page, 'h8').click();
    const choices = page.getByRole('group', { name: 'Choose what the pawn becomes' });
    await expect(choices.getByRole('button')).toHaveText([
      'Queen',
      'Rook',
      'Bishop',
      'Knight',
      'Cancel',
    ]);
    await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'true');

    await choices.getByRole('button', { name: 'Cancel' }).click();
    await expect(choices).toHaveCount(0);
    expect(await fen(page)).toBe(sample.fen);
    await expect(shown(page, 'wrong-moves')).toHaveText('0');

    // A bishop is a legal choice, but it is not checkmate.
    await play(page, 'h7h8b');
    await expect(shown(page, 'wrong-moves')).toHaveText('1');
    await expect(shown(page, 'chess-message')).toHaveText('Not that move. +10s.');
  });

  test('can be played by dragging the pieces', async ({ page }) => {
    await open(page, 'chess-9F6vS');
    const from = await square(page, 'h1').boundingBox();
    const to = await square(page, 'h8').boundingBox();
    if (from === null || to === null) {
      throw new Error('The board is not on screen');
    }
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
  });

  test('ends unsolved at 2:00 and keeps the solution to itself', async ({ page }) => {
    await page.clock.install();
    const sample = await open(page, 'chess-6KkcU');
    await page.clock.fastForward(119_000);
    await expect(shown(page, 'result')).toHaveCount(0);
    await page.clock.fastForward(1_500);

    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
    await expect(shown(page, 'chess-message')).toHaveText('Not solved.');
    expect(await fen(page)).toBe(sample.fen);
    // The board no longer takes moves.
    await square(page, 'e3').click();
    await square(page, 'h6').click();
    expect(await fen(page)).toBe(sample.fen);
  });

  test('ends the game when wrong moves use up the time', async ({ page }) => {
    await page.clock.install();
    await open(page, 'chess-6KkcU');
    for (let wrong = 1; wrong <= 12; wrong++) {
      if ((await shown(page, 'result').count()) > 0) {
        break;
      }
      await play(page, 'e3e4');
      await expect(shown(page, 'wrong-moves')).toHaveText(String(wrong));
      await page.clock.runFor(1_000);
    }
    const result = shown(page, 'result');
    await expect(result).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
  });

  test('skips only after a second click', async ({ page }) => {
    await open(page, 'chess-6KkcU');
    await page.getByRole('button', { name: 'Skip puzzle' }).click();
    await expect(shown(page, 'result')).toHaveCount(0);
    await page.getByRole('button', { name: 'Counts as 2:00. Click again to skip.' }).click();
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'unsolved');
    await expect(shown(page, 'final-time')).toHaveText('2:00.00');
  });

  test('gives a new puzzle on Play again', async ({ page }) => {
    const sample = await open(page, 'chess-9F6vS');
    await play(page, sample.solution[0] as string);
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(shown(page, 'result')).toHaveCount(0);
    await expect(shown(page, 'chess-board')).toHaveAttribute('data-locked', 'false');
    await expect(shown(page, 'wrong-moves')).toHaveText('0');
    await expect(shown(page, 'clock')).toHaveText(/^0:0\d\.\d$/);
  });

  test('stays in step with a slow backend', async ({ page }) => {
    const sample = await open(page, 'chess-6KkcU', '&latency=400');
    await play(page, 'e3e4');
    // The piece moves at once, and the verdict follows.
    expect(await fen(page)).not.toBe(sample.fen);
    await expect(shown(page, 'wrong-moves')).toHaveText('1');
    await expect.poll(() => fen(page)).toBe(sample.fen);

    await play(page, 'e3h6');
    await expect(shown(page, 'chess-message')).toHaveText('White to move. Mate in 1.');
    await play(page, 'd3g3');
    await expect(shown(page, 'result')).toHaveAttribute('data-status', 'solved');
    await expect(shown(page, 'result')).toContainText('Includes +10s in penalties.');
  });
});
