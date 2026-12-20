import { instances, shading } from '@typegpu/kit';
import { d, std } from 'typegpu';

/**
 * What the woodwork is made of.
 *
 * The specification says no textures, and there are none: nothing is loaded
 * and nothing is sampled. This is a few lines of arithmetic on the world
 * position, which gives a board the one thing a flat colour cannot, a surface
 * that is not the same everywhere. Without it the boards and the table top
 * read as coloured card, and at this light level that is the first thing the
 * eye catches.
 *
 * The strength is one number, `GRAIN`, and a piece opts in through its own
 * `grain` field, so the candle, the dish and the paper stay plain.
 */

/** How deep the grain cuts into the colour. Past about 0.2 it reads as a pattern. */
const GRAIN = 0.16;
/** How close the rings run, and how far the figure wanders along the board. */
const RINGS = 34;
const WANDER = 2.6;

/**
 * Returns how dark the wood is at a point, around 1.
 *
 * The rings run across the face and the figure wanders along it, so a board
 * reads as sawn along its length whichever way it is turned.
 */
const grainAt = (at: d.v3f, normal: d.v3f) => {
  'use gpu';
  // The axis the rings cross, and the axis they run along, from the face
  let across = d.f32(at.y);
  let along = d.f32(at.x);
  if (std.abs(normal.y) > 0.5) {
    across = d.f32(at.z);
    along = d.f32(at.x);
  } else if (std.abs(normal.x) > 0.5) {
    across = d.f32(at.y);
    along = d.f32(at.z);
  }
  const line = across * RINGS + std.sin(along * 1.7) * WANDER;
  const ring = std.sin(line);
  const fine = std.sin(line * 3.3 + along * 5.1);
  return 1 - GRAIN * (0.5 - 0.35 * ring - 0.15 * fine);
};

/**
 * A piece of the room: boards, uprights, the table, the floor.
 *
 * `grain` runs from 0 for a piece that is not wood to 1 for sawn oak.
 */
export const Timber = instances.define('Timber', {
  host: { grain: d.f32 },

  material: (pixel, base) => {
    'use gpu';
    const material = shading.Material(base);
    const level = std.mix(1, grainAt(pixel.point.position, pixel.point.normal), pixel.instance.grain);
    material.color = material.color * level;
    // The late wood takes a little more of the light than the early wood
    material.roughness = std.clamp(material.roughness + (1 - level) * 0.8, 0.1, 1);
    return material;
  },
});
