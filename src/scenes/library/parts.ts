/**
 * What the layout code hands to the renderer.
 *
 * The nook is laid out by plain functions that know nothing about the GPU.
 * They return these descriptions, and the scene file turns each one into an
 * instance row. Keeping the two apart means the layout can be read, changed
 * and checked without a device.
 */

/** The shapes the nook is built from. Both are procedural, neither is a model. */
export type Shape = 'box' | 'cylinder';

/** How a book is bound, which the spine shading reads. */
export interface Binding {
  /** How faded and roughened it is, 0 for new and 1 for well handled. */
  readonly wear: number;
  /** Where the raised bands sit up the spine, -1 at the tail and 1 at the head. */
  readonly band: number;
  /** 0 for cloth, 1 for polished leather. */
  readonly sheen: number;
}

/** One piece of the nook, ready to become an instance row. */
export interface Part {
  readonly shape: Shape;
  readonly position: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  /** A unit quaternion, `[x, y, z, w]`. Left out for a piece that stands straight. */
  readonly rotation?: readonly [number, number, number, number];
  /** Linear RGB. */
  readonly color: readonly [number, number, number];
  readonly roughness: number;
  /** Linear RGB given off by the piece. Only the flame has one. */
  readonly emission?: readonly [number, number, number];
  /** Present on a book, which shades as a bound spine rather than a box. */
  readonly binding?: Binding;
  /** How much sawn grain the piece carries, 0 for anything that is not wood. */
  readonly grain?: number;
}

/**
 * Returns the quaternion for a lean of `angle` radians about the z axis.
 *
 * @param angle - Radians. Positive leans the top towards -x.
 */
export const leaning = (angle: number): [number, number, number, number] => [
  0,
  0,
  Math.sin(angle / 2),
  Math.cos(angle / 2),
];

/**
 * Returns where to place a piece that leans about its base rather than its middle.
 *
 * An instance turns about its own centre, so a leaning book would sink into
 * the shelf. This moves the centre so the foot of the book stays put.
 *
 * @param base - The middle of the piece's bottom face.
 * @param height - The piece's height.
 * @param angle - The lean in radians, as `leaning` takes it.
 */
export function overBase(
  base: readonly [number, number, number],
  height: number,
  angle: number,
): [number, number, number] {
  const half = height / 2;
  return [base[0] - Math.sin(angle) * half, base[1] + Math.cos(angle) * half, base[2]];
}
