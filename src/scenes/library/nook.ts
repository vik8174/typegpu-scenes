import { DARK, PAGES, SPINES, WOOD, WOOD_DARK } from './palette.ts';
import { between, generator, oneOf } from '../../random.ts';
import { leaning, overBase, type Binding, type Part } from './parts.ts';

/**
 * The bookcase, the room around it and the books on it, as plain descriptions.
 *
 * Every measurement is in metres and follows `docs/scene-library.md`: a board
 * about an eighth as thick as the gap above it, books filling 80 to 90% of
 * that gap, three full shelves in the frame with one cropped above and one
 * below, and the irregularity that tells a shelf from a comb.
 */

/** The case, measured from the wall it stands against. */
const CASE = {
  /** The outer faces of the two side panels. */
  left: -4.7,
  right: 3.4,
  /** The wall the case stands against. */
  wall: -0.35,
  /** How deep a board reaches out from the wall. */
  depth: 0.34,
  /** How thick a board is, about an eighth of the gap above it. */
  board: 0.07,
  /** How thick the side panels and the divider are. */
  upright: 0.08,
  /** The top face of the floor the case stands on. */
  floor: -0.45,
  /** The middle height of each board, from the one cropped below the frame up. */
  rows: [-0.27, 0.35, 0.97, 1.59, 2.21, 2.83],
  /** The uprights that split the case into sections, the nearer at about 60% across the frame. */
  dividers: [-1.4, 0.9],
} as const;

/** The clear height between one board's top face and the next board's underside. */
const GAP = CASE.rows[1] - CASE.rows[0] - CASE.board;
/** Where a board's middle sits, between the wall and its front edge. */
const BOARD_Z = CASE.wall + CASE.depth / 2;
/** How wide a board is, panel to panel. */
const SPAN = { from: CASE.left + CASE.upright / 2, to: CASE.right - CASE.upright / 2 };

/** How a book is cut: the limits the generator draws each one between. */
const BOOK = {
  /** The thickness of a spine. */
  width: [0.026, 0.062],
  /** The height, 80 to 90% of the clear gap. */
  height: [GAP * 0.8, GAP * 0.9],
  /** How far a book reaches out from the wall. */
  depth: [0.17, 0.25],
  /** The air between two books. */
  air: [0.002, 0.012],
  /** How far a book stands back from the front edge of the board. */
  setback: [0.0, 0.055],
} as const;

/** How many books in ten are bound in leather rather than cloth. */
const LEATHER_IN_TEN = 4;

/** Draws how one book is bound: how worn it is, where its bands sit, how it shines. */
function binding(next: () => number): Binding {
  const leather = next() < LEATHER_IN_TEN / 10;
  return {
    // Most books on a shelf are handled, a few are not
    wear: next() ** 1.6,
    band: between(next, -0.05, 0.5),
    sheen: leather ? between(next, 0.62, 1) : between(next, 0, 0.32),
  };
}

/** One book in this many stands the other way round, showing the cut edge of its pages. */
const PAGES_IN = 20;
/** One book in this many leans. */
const LEANING_IN = 14;
/** One slot in this many is a gap where a book is missing. */
const GAP_IN = 42;
/** How far a leaning book tips, in radians. */
const LEAN = [0.06, 0.17] as const;

/** Picks a spine colour and shifts its brightness and hue, so no two books match. */
function spineColor(next: () => number): [number, number, number] {
  if (next() < 1 / PAGES_IN) {
    const worn = between(next, 0.7, 1.15);
    return [PAGES[0] * worn, PAGES[1] * worn, PAGES[2] * worn];
  }
  const base = oneOf(next, SPINES);
  const level = between(next, 0.55, 1.45);
  return [
    base[0] * level * between(next, 0.86, 1.14),
    base[1] * level * between(next, 0.9, 1.1),
    base[2] * level * between(next, 0.86, 1.14),
  ];
}

/** Fills one run of a shelf with books, from `from` to `to`, and returns them. */
function booksAlong(next: () => number, from: number, to: number, baseY: number): Part[] {
  const books: Part[] = [];
  let x = from;
  while (x < to) {
    const width = between(next, BOOK.width[0], BOOK.width[1]);
    if (x + width > to) break;
    if (next() < 1 / GAP_IN) {
      x += width + between(next, 0.01, 0.05);
      continue;
    }
    const height = between(next, BOOK.height[0], BOOK.height[1]);
    const depth = between(next, BOOK.depth[0], BOOK.depth[1]);
    const front = CASE.wall + CASE.depth - between(next, BOOK.setback[0], BOOK.setback[1]);
    const base = [x + width / 2, baseY, front - depth / 2] as const;
    const leans = next() < 1 / LEANING_IN;
    const angle = leans ? between(next, LEAN[0], LEAN[1]) * (next() < 0.5 ? -1 : 1) : 0;
    books.push({
      shape: 'box',
      position: leans ? overBase(base, height, angle) : [base[0], baseY + height / 2, base[2]],
      scale: [width, height, depth],
      ...(leans ? { rotation: leaning(angle) } : {}),
      color: spineColor(next),
      roughness: between(next, 0.62, 0.88),
      binding: binding(next),
    });
    x += width + between(next, BOOK.air[0], BOOK.air[1]);
  }
  return books;
}

/** Lays a short stack of books flat, the way a reader leaves them. */
function stackAt(next: () => number, x: number, baseY: number, count: number): Part[] {
  const stack: Part[] = [];
  let y = baseY;
  for (let book = 0; book < count; book++) {
    const width = between(next, 0.16, 0.23);
    const depth = between(next, 0.2, 0.25);
    const height = between(next, 0.028, 0.05);
    stack.push({
      shape: 'box',
      position: [x + between(next, -0.02, 0.02), y + height / 2, CASE.wall + 0.16],
      scale: [width, height, depth],
      rotation: [0, Math.sin(between(next, -0.05, 0.05)), 0, 1],
      color: spineColor(next),
      roughness: between(next, 0.6, 0.85),
      binding: binding(next),
    });
    y += height;
  }
  return stack;
}

/**
 * Shifts a wood colour a little, so no two boards match.
 *
 * One colour across every board of a case reads as a drawing of a case. Real
 * boards differ by the cut they came from, and the eye reads the difference
 * long before it can name it.
 */
function timber(next: () => number, base: readonly [number, number, number]): [number, number, number] {
  const level = between(next, 0.72, 1.12);
  return [
    base[0] * level * between(next, 0.93, 1.07),
    base[1] * level,
    base[2] * level * between(next, 0.9, 1.06),
  ];
}

/** The boards, the uprights, the back of the case and the room it stands in. */
function carcass(next: () => number): Part[] {
  const width = SPAN.to - SPAN.from;
  const middle = (SPAN.from + SPAN.to) / 2;
  const height = CASE.rows[CASE.rows.length - 1] - CASE.rows[0] + 0.4;
  const centre = (CASE.rows[0] + CASE.rows[CASE.rows.length - 1]) / 2;
  const uprights = [CASE.left, CASE.right, ...CASE.dividers];
  return [
    // The wall behind the case, which the candle never reaches
    {
      shape: 'box',
      position: [middle, centre, CASE.wall - 0.02],
      scale: [width + 0.4, height + 0.6, 0.04],
      color: WOOD_DARK,
      roughness: 0.95,
      grain: 0.6,
    },
    ...CASE.rows.map(
      (row): Part => ({
        shape: 'box',
        position: [middle, row, BOARD_Z],
        scale: [width, CASE.board, CASE.depth],
        color: timber(next, WOOD),
        roughness: between(next, 0.76, 0.92),
        grain: 1,
      }),
    ),
    ...uprights.map(
      (x): Part => ({
        shape: 'box',
        position: [x, centre, BOARD_Z],
        scale: [CASE.upright, height, CASE.depth],
        color: timber(next, WOOD),
        roughness: between(next, 0.74, 0.9),
        grain: 1,
      }),
    ),
    // The floor, and a ceiling that keeps the bloom from leaking into open sky
    {
      shape: 'box',
      position: [middle, CASE.floor - 0.1, 0.9],
      scale: [width + 6, 0.2, 7],
      color: WOOD_DARK,
      roughness: 0.9,
      grain: 1,
    },
    {
      shape: 'box',
      position: [middle, centre + height / 2 + 0.5, 0.9],
      scale: [width + 6, 0.2, 7],
      color: DARK,
      roughness: 1,
    },
  ];
}

/**
 * Builds every piece of the nook.
 *
 * @param seed - Picks the layout. The same seed gives the same shelves.
 * @returns The carcass first, then every book.
 */
export function nook(seed = 7): Part[] {
  const next = generator(seed);
  const parts = carcass(next);
  const edges = [SPAN.from + 0.04, ...CASE.dividers.flatMap((x) => [x - CASE.upright / 2, x + CASE.upright / 2]), SPAN.to - 0.04];
  for (const row of CASE.rows.slice(0, -1)) {
    const baseY = row + CASE.board / 2;
    for (let run = 0; run < edges.length; run += 2) {
      parts.push(...booksAlong(next, edges[run] as number, edges[run + 1] as number, baseY));
    }
  }
  parts.push(...stackAt(next, 0.55, CASE.rows[1] + CASE.board / 2, 5));
  return parts;
}

/** Where the rest of the scene finds the case, so the table and camera agree with it. */
export const nookBounds = {
  ...CASE,
  gap: GAP,
  /** The z of the front edge of a board. */
  front: CASE.wall + CASE.depth,
} as const;
