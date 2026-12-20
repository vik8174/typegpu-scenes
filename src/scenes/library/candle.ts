import { nookBounds } from './nook.ts';
import { CANDLE, PAGES, WAX, WOOD, WOOD_DARK } from './palette.ts';
import type { Part } from './parts.ts';

/**
 * The table in the right third of the frame, the candle on it, and how its
 * light moves.
 *
 * The candle is the only real light in the scene. Everything the viewer sees
 * on the shelves is this one point light falling off with distance, so its
 * place and its flicker decide the picture.
 */

/** Where the floor's top face is, which the table legs stand on. */
const FLOOR = nookBounds.floor;
/** The height of the table's top face, a normal table above that floor. */
const TOP = FLOOR + 0.75;

/** The table and the candle, in metres. */
export const CANDLE_AT = {
  /** The middle of the table top. */
  table: [-3.41, 1.78] as const,
  /** How wide and deep the table top is. */
  top: [1.2, 0.75] as const,
  /** The height of the flame above the floor. */
  flame: TOP + 0.012 + 0.17 + 0.035,
} as const;

/** The flame's resting place in world space, before it wanders. */
export const FLAME_POSITION: readonly [number, number, number] = [
  CANDLE_AT.table[0],
  CANDLE_AT.flame,
  CANDLE_AT.table[1],
];

/** How bright and how far the candle reaches. */
export const CANDLE_LIGHT = {
  color: CANDLE,
  intensity: 3,
  range: 7.5,
} as const;

/** A hash of one integer, used to lay out the flicker's random values. */
function hashed(step: number): number {
  let value = Math.imul(step ^ 0x9e3779b9, 0x85ebca6b);
  value ^= value >>> 13;
  value = Math.imul(value, 0xc2b2ae35);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/**
 * Reads a smooth random signal at `t`, between 0 and 1.
 *
 * A sine reads as a pulsing lamp. This is value noise: random levels one
 * unit apart, eased between, so the flame never repeats.
 */
function wave(t: number): number {
  const step = Math.floor(t);
  const across = t - step;
  const eased = across * across * (3 - 2 * across);
  return hashed(step) * (1 - eased) + hashed(step + 1) * eased;
}

/** Reads the same signal centred on zero, between -1 and 1. */
const swing = (t: number) => wave(t) * 2 - 1;

/** How far the brightness moves either side of its resting level. */
const FLICKER = 0.15;
/** How fast the two layers of the flicker run, in hertz. */
const FAST = 6;
const SLOW = 0.5;
/** How far the flame wanders from its resting place, in metres. */
const WANDER = 0.004;

/**
 * Returns the candle's brightness at `seconds`, around 1.
 *
 * Two layers of noise, a fast one and a slow one, within 15% either way.
 * Correct flicker is almost invisible until you switch it off.
 */
export const flickerAt = (seconds: number) =>
  1 + FLICKER * (0.72 * swing(seconds * FAST) + 0.28 * swing(seconds * SLOW + 31));

/**
 * Returns where the flame sits at `seconds`.
 *
 * A few millimetres of movement, which is enough to make every shadow in the
 * room crawl.
 */
export function flameAt(seconds: number): [number, number, number] {
  return [
    FLAME_POSITION[0] + WANDER * swing(seconds * 3.1 + 7),
    FLAME_POSITION[1] + WANDER * 0.6 * swing(seconds * 4.3 + 13),
    FLAME_POSITION[2] + WANDER * swing(seconds * 2.7 + 19),
  ];
}

/** How far the open book lies from the candle, and how far its pages tip. */
const READING = { away: 0.44, tilt: 0.1 };
/**
 * How dark the paper is.
 *
 * White paper this near a candle is a white blank. Aged paper is darker than
 * it looks, and darker still is what keeps the page readable as a page.
 */
const PAPER = 0.3;

/**
 * A book left open on the table.
 *
 * Without it the table is a lit rectangle with a candle on it, and the eye
 * reads it as a floating slab. One open book says what the table is for.
 */
function openBook(x: number, z: number): Part[] {
  const page = (side: number): Part => ({
    shape: 'box',
    position: [x + side * 0.088, TOP + 0.022, z],
    scale: [0.175, 0.016, 0.24],
    rotation: [0, 0, Math.sin((side * READING.tilt) / 2), Math.cos((side * READING.tilt) / 2)],
    color: [PAGES[0] * PAPER, PAGES[1] * PAPER, PAGES[2] * PAPER],
    roughness: 0.95,
  });
  return [
    // The boards the pages rest on, which show as a dark line round the paper
    {
      shape: 'box',
      position: [x, TOP + 0.009, z],
      scale: [0.38, 0.018, 0.26],
      color: [WOOD_DARK[0] * 1.4, WOOD_DARK[1] * 1.1, WOOD_DARK[2] * 0.9],
      roughness: 0.6,
      grain: 0.5,
    },
    page(-1),
    page(1),
  ];
}

/** The table, the dish, the candle itself and the book left open beside it. */
export function candleParts(): Part[] {
  const [x, z] = CANDLE_AT.table;
  const [width, depth] = CANDLE_AT.top;
  const legHeight = TOP - 0.07 - FLOOR;
  const inset = 0.08;
  const legs: Part[] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx, sz]) => ({
    shape: 'box',
    position: [
      x + (sx as number) * (width / 2 - inset),
      FLOOR + legHeight / 2,
      z + (sz as number) * (depth / 2 - inset),
    ],
    scale: [0.07, legHeight, 0.07],
    color: WOOD,
    roughness: 0.82,
    grain: 1,
  }));
  return [
    ...legs,
    ...openBook(x - READING.away, z + 0.04),
    {
      shape: 'box',
      position: [x, TOP - 0.035, z],
      scale: [width, 0.07, depth],
      // Dark oak. A pale top under a candle this close turns to white paper.
      color: WOOD_DARK,
      roughness: 0.62,
      grain: 1,
    },
    {
      shape: 'cylinder',
      position: [x, TOP + 0.006, z],
      scale: [0.17, 0.012, 0.17],
      color: [0.025, 0.025, 0.028],
      roughness: 0.35,
    },
    {
      shape: 'cylinder',
      position: [x, TOP + 0.012 + 0.085, z],
      scale: [0.07, 0.17, 0.07],
      // The candle needs no emission: the light at its own wick lights it.
      // A point light 35 mm away is brutal, so the wax is kept dark enough
      // that only its top blows out, as a real one does.
      color: [WAX[0] * 0.22, WAX[1] * 0.2, WAX[2] * 0.17],
      roughness: 0.55,
    },
  ];
}
