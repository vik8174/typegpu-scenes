import { d } from 'typegpu';
import { linearOf } from '../../colour.ts';

/**
 * The scene palette, taken from `docs/scene-lighthouse.md`.
 *
 * Cold where the library is warm, and darker still: the rocks are nearly
 * black on purpose. A silhouette reads, procedural rock geometry does not.
 */

/** The night sky, overhead. */
export const SKY = linearOf('#070B12');
/** The glow that sits over the horizon. */
export const GLOW = linearOf('#121A26');
/**
 * How much the mist over the water lifts that glow.
 *
 * The palette gives the colour the horizon should look, and at that value the
 * mist comes out darker than the sea it lies on, which reads as more night
 * rather than as air. Moonlit mist is the lightest thing in a night seascape
 * after the lamp itself.
 */
const LIFT = 6.5;
/** The mist on the water and the band of sky it meets, which must be one colour. */
export const HORIZON: [number, number, number] = [GLOW[0] * LIFT, GLOW[1] * LIFT, GLOW[2] * LIFT];
/** Deep water, away from the beam. */
export const DEEP = linearOf('#0A1018');
/** A crest with the beam on it. */
export const CREST = linearOf('#9FB6C9');
/** Foam, which appears only on a lit crest. */
export const FOAM = linearOf('#D7E3EA');
/** The beam itself. */
export const BEAM = linearOf('#FFE9C4');
/** The tower, its lit side and its shaded side. */
export const TOWER = linearOf('#C9C3B4');
export const TOWER_DARK = linearOf('#1A1D22');
/** The rocks, which stay a silhouette. */
export const ROCK = linearOf('#05070A');
/** The moon: cold, very weak, casting nothing. */
export const MOON = linearOf('#1E2A3A');

/**
 * The same colour as a shader vector.
 *
 * Shader code cannot spread an array, so a colour a `'use gpu'` function
 * reads is built once here and captured as a constant.
 */
export const vec = (color: readonly [number, number, number]) =>
  d.vec3f(color[0], color[1], color[2]);
