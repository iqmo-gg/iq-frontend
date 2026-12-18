import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { begin, isOver, round2 } from '@/lib/anchored';
import type { GameView } from '@/lib/game';
import { seededRng } from '@/lib/random';
import { CHALLENGE_GAMES } from '@/lib/challenge/lineup';
import template from './_template/game';
import { GAMES } from './index';

/** The basics every game has to get right. A new game in the list is checked automatically. */
describe.each([...GAMES, template].map((game) => ({ id: game.info.id, game })))(
  '$id',
  ({ game }) => {
    const { info } = game;
    const start = 1_000_000;

    it('describes itself completely', () => {
      expect(info.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(info.name.trim()).not.toBe('');
      expect(info.rule.trim()).not.toBe('');
      expect(info.rule).not.toContain('\n');
      expect(info.limit_seconds).toBeGreaterThan(0);
      expect(['live', 'maintenance']).toContain(info.status);
    });

    it('gives the same puzzle for the same seed', () => {
      expect(game.create(seededRng(7)).puzzle).toEqual(game.create(seededRng(7)).puzzle);
    });

    it('estimates how long its puzzle takes', () => {
      const { estimate } = game.create(seededRng(7));
      expect(estimate.seconds).toBeGreaterThan(0);
      expect(estimate.seconds).toBeLessThanOrEqual(info.limit_seconds);
      // The backend refuses a spread outside these, and the player would lose the comparison.
      expect(estimate.spread).toBeGreaterThanOrEqual(0.05);
      expect(estimate.spread).toBeLessThanOrEqual(3);
    });

    it('stays within what the backend accepts', () => {
      expect(info.id.length).toBeLessThanOrEqual(30);
      expect(info.limit_seconds).toBeLessThanOrEqual(3600);
    });

    it('starts out waiting, with no time used', () => {
      const { initial } = game.create(seededRng(7));
      expect(initial).toMatchObject({ status: 'waiting', seconds: 0, penalty_seconds: 0 });
    });

    it('ends by itself within its limit when nobody plays', () => {
      const play = game.create(seededRng(7));
      const over = play.settle(begin(play.initial, start), start + (info.limit_seconds + 1) * 1000);
      expect(isOver(over.snap.status)).toBe(true);
      expect(over.snap.seconds).toBeLessThanOrEqual(info.limit_seconds);
      expect(game.deadline(play.puzzle, over)).toBeNull();
    });

    it('never lets giving up beat playing', () => {
      // Skip everything the moment the game starts: that must cost at least the whole time limit.
      const play = game.create(seededRng(7));
      let live = begin(play.initial, start);
      let skips = 0;
      while (!isOver(live.snap.status)) {
        const view = {
          // The skip offer only looks at the puzzle and the state, so no session is needed.
          session: undefined as never,
          puzzle: play.puzzle,
          live,
          playable: true,
          finished: false,
        } satisfies GameView<unknown, unknown, unknown>;
        const offer = game.screen.skip(view);
        if (offer === null) {
          break;
        }
        skips += 1;
        if (skips > 1000) {
          throw new Error('The game still offers a skip after 1,000 of them.');
        }
        live = play.apply(live, offer.action, start).live;
      }
      if (skips > 0) {
        expect(isOver(live.snap.status)).toBe(true);
        expect(live.snap.seconds).toBeGreaterThanOrEqual(info.limit_seconds);
      }
    });

    it('reports times to a hundredth of a second', () => {
      const play = game.create(seededRng(7));
      const { seconds } = play.view(begin(play.initial, start), start + 1234.567);
      expect(seconds).toBe(round2(seconds));
      expect(seconds).toBe(1.23);
    });
  },
);

describe('the list of games', () => {
  it('names only real games in the daily challenge', () => {
    for (const id of CHALLENGE_GAMES) {
      expect(GAMES.map((game) => game.info.id)).toContain(id);
    }
  });

  it('holds every game folder exactly once, under its own name', () => {
    const folders: string[] = [];
    for (const name of readdirSync(import.meta.dirname)) {
      if (name !== '_template' && existsSync(path.join(import.meta.dirname, name, 'game.ts'))) {
        folders.push(name);
      }
    }
    expect(GAMES.map((game) => game.info.id).sort()).toEqual(folders.sort());
  });
});
