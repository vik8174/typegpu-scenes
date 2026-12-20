/**
 * A small deterministic generator.
 *
 * The nook is laid out once, at start-up, from thousands of random draws. A
 * seeded generator keeps every run identical, so a screenshot taken today
 * matches the one taken tomorrow.
 */

/**
 * Creates a generator from a seed.
 *
 * @param seed - Any integer. The same seed gives the same sequence.
 * @returns A function returning the next number in [0, 1).
 */
export function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next = (next + Math.imul(next ^ (next >>> 7), 61 | next)) ^ next;
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draws a number between `low` and `high`. */
export const between = (next: () => number, low: number, high: number) =>
  low + next() * (high - low);

/** Draws one item from `items`. */
export const oneOf = <T>(next: () => number, items: readonly T[]) =>
  items[Math.floor(next() * items.length)] as T;
