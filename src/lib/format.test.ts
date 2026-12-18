import { describe, expect, it } from 'vitest';
import { ordinal } from './format';

describe('ordinal', () => {
  it('writes ranks with the right ending', () => {
    const cases: [number, string][] = [
      [1, '1st'],
      [2, '2nd'],
      [3, '3rd'],
      [4, '4th'],
      [11, '11th'],
      [12, '12th'],
      [13, '13th'],
      [21, '21st'],
      [102, '102nd'],
      [111, '111th'],
      [3412, '3,412th'],
    ];
    for (const [rank, text] of cases) {
      expect(ordinal(rank)).toBe(text);
    }
  });
});
