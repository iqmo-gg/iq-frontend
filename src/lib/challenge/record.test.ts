import { describe, expect, it } from 'vitest';
import { readDayView } from './api';
import {
  addResult,
  type ChallengeRecord,
  type GameResult,
  markSent,
  nextGame,
  readRecord,
} from './record';

const DAY = '2026-12-17';

const result = (game: string, overrides: Partial<GameResult> = {}): GameResult => ({
  game,
  seconds: 28,
  solved: true,
  penalty_seconds: 0,
  estimate: { seconds: 45, spread: 0.35 },
  sent: false,
  ...overrides,
});

const empty: ChallengeRecord = { day: DAY, results: [] };

describe('reading a record', () => {
  it("gives an empty record for anything that is not today's record", () => {
    const otherDay = JSON.stringify({ day: '2026-12-16', results: [result('math')] });
    const wrongShape = JSON.stringify({ day: DAY, results: [{ game: 'math' }] });
    for (const text of [null, 'not json', wrongShape, otherDay]) {
      expect(readRecord(text, DAY)).toEqual(empty);
    }
  });

  it('survives being written and read back', () => {
    const record = addResult(addResult(empty, result('math')), result('chess', { sent: true }));
    expect(readRecord(JSON.stringify(record), DAY)).toEqual(record);
  });
});

describe('changing a record', () => {
  it('keeps the first result for a game and leaves the given record alone', () => {
    const first = addResult(empty, result('math', { seconds: 28 }));
    const again = addResult(first, result('math', { seconds: 5 }));
    expect(again.results).toEqual([result('math', { seconds: 28 })]);
    expect(empty.results).toEqual([]);
    expect(first.results).toHaveLength(1);
  });

  it('follows the lineup, and marks only its own game as sent', () => {
    const lineup = ['math', 'chess', 'hanoi'];
    expect(nextGame(lineup, empty)).toBe('math');
    const record = addResult(addResult(empty, result('math')), result('chess'));
    expect(nextGame(lineup, record)).toBe('hanoi');
    expect(nextGame(lineup, addResult(record, result('hanoi')))).toBeNull();

    const marked = markSent(record, 'chess');
    expect(marked.results.map(({ game, sent }) => [game, sent])).toEqual([
      ['math', false],
      ['chess', true],
    ]);
    expect(record.results.every(({ sent }) => !sent)).toBe(true);
  });
});

describe('reading a day from the backend', () => {
  it('accepts the day as the backend gives it', () => {
    const day = {
      day: DAY,
      games: [
        {
          game: 'math',
          players: 1,
          typical_seconds: 43.1,
          yours: { seconds: 28.0, solved: true, penalty_seconds: 0, score: 119 },
        },
        { game: 'chess', players: 3, typical_seconds: 60, yours: null },
      ],
    };
    expect(readDayView(day)).toEqual(day);
  });

  it('gives null for anything else', () => {
    expect(readDayView(null)).toBeNull();
    expect(readDayView('day')).toBeNull();
    expect(readDayView({ day: DAY })).toBeNull();
    expect(readDayView({ day: DAY, games: [{ game: 'math', players: '1' }] })).toBeNull();
  });
});
