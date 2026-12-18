export interface QuoteSet {
  /** The lowest relative IQ that gets this set. */
  from: number;
  quotes: string[];
}

/** Edit freely: add or remove sets, move the limits, add quotes. `from` is the lowest IQ of a set. */
export const QUOTE_SETS: QuoteSet[] = [
  {
    from: 110,
    quotes: [
      'Placeholder 1 for 110 to 160.',
      'Placeholder 2 for 110 to 160.',
      'Placeholder 3 for 110 to 160.',
    ],
  },
  {
    from: 90,
    quotes: [
      'Placeholder 1 for 90 to 109.',
      'Placeholder 2 for 90 to 109.',
      'Placeholder 3 for 90 to 109.',
    ],
  },
  {
    from: 60,
    quotes: [
      'Placeholder 1 for 60 to 89.',
      'Placeholder 2 for 60 to 89.',
      'Placeholder 3 for 60 to 89.',
    ],
  },
];

/**
 * The quote for a relative IQ, or null when its set has none.
 * The set is the one with the highest `from` that is not above the IQ, and the lowest set below all of them.
 * `pick` is a number from 0 up to 1 that chooses the quote within the set.
 */
export function quoteFor(
  iq: number,
  pick: number,
  sets: readonly QuoteSet[] = QUOTE_SETS,
): string | null {
  let chosen: QuoteSet | null = null;
  let lowest: QuoteSet | null = null;
  for (const set of sets) {
    if (set.from <= iq && (chosen === null || set.from > chosen.from)) {
      chosen = set;
    }
    if (lowest === null || set.from < lowest.from) {
      lowest = set;
    }
  }
  const { quotes } = chosen ?? lowest ?? { quotes: [] };
  if (quotes.length === 0) {
    return null;
  }
  const index = Math.min(quotes.length - 1, Math.max(0, Math.floor(pick * quotes.length)));
  return quotes[index] ?? null;
}
