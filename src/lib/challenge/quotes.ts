export interface QuoteSet {
  /** The lowest relative IQ that gets this set. */
  from: number;
  quotes: string[];
}

/** Edit freely: add or remove sets, move the limits, add quotes. `from` is the lowest IQ of a set. */
export const QUOTE_SETS: QuoteSet[] = [
  {
    from: 120,
    quotes: [
      'Harvard is calling',
      'Academic weapon',
      'Unbearable at dinner parties',
      "That's my quant",
      'Too many thoughts, not enough employment',
    ],
  },
  {
    from: 105,
    quotes: [
      'Big fish in a suspiciously small pond',
      'Potentially employable',
      'Insufferable at parties',
      'Intellectually above sea level',
    ],
  },
  {
    from: 95,
    quotes: [
      'Default Fortnite skin', 
      'Statistically an NPC', 
      'The control group', 
      'A tool in a shed', 
      'Aggressively mediocre'
    ],
  },
  {
    from: 80,
    quotes: [
      'Almost sentient',
      'Slightly smarter than an investment banker',
      "It's over. Start jestermaxxing",
      'A solid argument against standardized testing',
      'Catastrophic cognitive recession',
    ],
  },
  {
    from: 60,
    quotes: [
      'Room temperature IQ',
      "Yep, you're banned",
      'A worthy opponent for a CAPTCHA',
      "You have two brain cells, and they're fighting for third place",
      "Lights are on, nobody's home",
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
