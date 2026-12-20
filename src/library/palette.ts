/**
 * The scene palette, taken from `docs/scene-library.md`.
 *
 * Every colour there is written as a screen colour. Lights and materials in
 * the kit work in linear light, so each one is converted once, here.
 */

/** Converts one sRGB channel, 0 to 1, into linear light. */
const channel = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/**
 * Converts a `#rrggbb` screen colour into linear RGB.
 *
 * @param hex - The colour, with or without the leading hash.
 * @returns The three linear channels, 0 to 1.
 */
export function linearOf(hex: string): [number, number, number] {
  const digits = hex.replace('#', '');
  const value = Number.parseInt(digits, 16);
  return [
    channel(((value >> 16) & 0xff) / 255),
    channel(((value >> 8) & 0xff) / 255),
    channel((value & 0xff) / 255),
  ];
}

/** Scales a linear colour. */
export const scaled = (
  color: readonly [number, number, number],
  factor: number,
): [number, number, number] => [color[0] * factor, color[1] * factor, color[2] * factor];

/** The wood of the shelves, in the light of the candle. */
export const WOOD = linearOf('#6B4A2F');
/** The wood of the shelves, away from the candle. */
export const WOOD_DARK = linearOf('#2A1C12');
/** The room behind the shelves, and every deep shadow. */
export const DARK = linearOf('#0B0906');
/** The four colours a spine takes, before its own hue and brightness shift. */
export const SPINES = [
  linearOf('#6E2B26'),
  linearOf('#A9762F'),
  linearOf('#3F4A33'),
  linearOf('#2C3448'),
] as const;
/** The cut edge of the pages, on the books that stand the other way round. */
export const PAGES = linearOf('#C9B48A');
/** The candle flame. */
export const CANDLE = linearOf('#FFB45A');
/** The core of the flame, which the bloom picks up. */
export const FLAME_CORE = linearOf('#FFE3A3');
/** The wax of the candle itself. */
export const WAX = linearOf('#E8DAB4');
/** The cold fill, which keeps the far end of the shelves out of pure black. */
export const FILL = linearOf('#2A3242');
