/**
 * Screen colours to linear light.
 *
 * Every scene writes its palette as the hex colours its specification lists.
 * Lights and materials in the kit work in linear light, so each colour is
 * converted once, where the palette declares it.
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

