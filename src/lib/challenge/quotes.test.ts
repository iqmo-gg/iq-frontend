import { describe, expect, it } from 'vitest';
import { QUOTE_SETS, type QuoteSet, quoteFor } from './quotes';

const high: QuoteSet = { from: 110, quotes: ['high 1', 'high 2'] };
const middle: QuoteSet = { from: 90, quotes: ['middle 1', 'middle 2'] };
const low: QuoteSet = { from: 60, quotes: ['low 1', 'low 2'] };
const sets = [high, middle, low];

describe('quoteFor', () => {
  it('uses the set with the highest limit that is not above the score', () => {
    for (const iq of [160, 110]) {
      expect(quoteFor(iq, 0, sets)).toBe('high 1');
    }
    for (const iq of [109, 90]) {
      expect(quoteFor(iq, 0, sets)).toBe('middle 1');
    }
    for (const iq of [89, 60, 40]) {
      expect(quoteFor(iq, 0, sets)).toBe('low 1');
    }
  });

  it('picks the first quote for 0, the last for 0.999, and ignores the order of the sets', () => {
    expect(quoteFor(100, 0, sets)).toBe('middle 1');
    expect(quoteFor(100, 0.999, sets)).toBe('middle 2');
    expect(quoteFor(100, 0.999, [low, middle, high])).toBe('middle 2');
    expect(quoteFor(40, 0, [middle, low, high])).toBe('low 1');
  });

  it('gives nothing for an empty set', () => {
    expect(quoteFor(100, 0.5, [{ from: 90, quotes: [] }])).toBeNull();
  });
});

describe('QUOTE_SETS', () => {
  it('has at least one quote in every set', () => {
    for (const set of QUOTE_SETS) {
      expect(set.quotes.length).toBeGreaterThan(0);
    }
  });
});
