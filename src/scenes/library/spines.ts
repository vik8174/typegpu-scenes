import { instances, shading } from '@typegpu/kit';
import { d, std } from 'typegpu';

/**
 * What a book spine is made of.
 *
 * A book here is a box, and a box reads as a box: one flat colour from head
 * to tail, a hard edge against its neighbour, no sheen. A real spine is
 * round, darker at the edges where it turns away, worn at the head where the
 * dust sits, and on a bound book it carries raised bands.
 *
 * None of that is geometry. The shape stays a box and this bends the normal
 * across the spine and changes the material per pixel, which costs nothing
 * per book and is what turns a row of coloured strips into a shelf.
 */

/** How far the normal bends at the edge of a spine. Higher reads as a fatter book. */
const BULGE = 0.85;
/** How dark the very edges of a spine go, where it meets its neighbours. */
const EDGE = 0.45;
/** How much the head of a worn book darkens under its dust. */
const DUSTED = 0.4;
/** How dark a raised band is, and how wide, as a share of the spine's height. */
const BAND = { depth: 0.45, width: 0.07, apart: 0.52 };
/** The roughness of cloth and of polished leather. */
const CLOTH = 0.92;
const LEATHER = 0.34;
/** Below this sheen a book is cloth, and carries no bands. */
const BOUND = 0.5;

/** Returns how much of a band falls at `up`, with its middle at `at`. */
const bandAt = (up: number, at: number) => {
  'use gpu';
  return std.smoothstep(BAND.width, 0, std.abs(up - at));
};

/**
 * A book: a box that shades as a bound spine.
 *
 * `wear` fades and roughens it, `band` places the raised bands up its height,
 * and `sheen` runs from cloth at 0 to polished leather at 1.
 */
export const Book = instances.define('Book', {
  host: { wear: d.f32, band: d.f32, sheen: d.f32 },

  surface: (pixel, base) => {
    'use gpu';
    const point = shading.Point(pixel.point);
    const row = pixel.instance;

    // Where the pixel sits on the spine: -1 to 1 across it, and -1 to 1 up it
    const across = std.clamp((point.position.x - row.position.x) / (row.scale.x * 0.5), -1, 1);
    const up = std.clamp((point.position.y - row.position.y) / (row.scale.y * 0.5), -1, 1);
    // 1 on the face that looks into the room, 0 on the top and the sides
    const facing = std.saturate(point.normal.z);

    // Bend the flat face into a round one. The highlight it carries moves
    // with the eye, which is what says the book is not a card.
    const bent = std.normalize(point.normal + d.vec3f(across * BULGE * facing, 0, 0));
    point.normal = d.vec3f(bent);

    const material = shading.Material(base);
    let level = d.f32(1);
    // The edges turn away into the gap between books
    level *= std.mix(1 - EDGE, 1, 1 - across * across * facing);
    // Dust and handling take the head of the book first
    level *= std.mix(1, 1 - DUSTED, std.smoothstep(0.35, 1, up) * row.wear);
    if (row.sheen > BOUND) {
      level *= 1 - BAND.depth * (bandAt(up, row.band) + bandAt(up, row.band - BAND.apart));
    }
    material.color = material.color * level;
    material.roughness = std.mix(CLOTH, LEATHER, row.sheen) + row.wear * 0.06;
    return instances.Shaded({ point, material });
  },
});
