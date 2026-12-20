import { meshes } from '@typegpu/kit/geometry';
import { perlin2d } from '@typegpu/noise';
import { d, std, tgpu } from 'typegpu';

/**
 * The shape of the open sea.
 *
 * Four Gerstner waves carry the surface and its normal. On their own they
 * give a swell that reads as moulded plastic, because real water carries
 * ripples a few times smaller than anything a grid this size can hold. So a
 * layer of noise rides on top that moves the normal and never the height.
 * It costs two lookups and a difference, and it is the one thing that
 * decides whether this scene works.
 *
 * What breaks on the rocks and what the water gives back of the sky are in
 * `sea.ts`, which draws this.
 */

/** How wide the water is, and how many quads across. */
export const SIZE = 500;
const GRID = 256;

/**
 * The four waves: where each runs, how long it is, how tall, and how sharp
 * its crest is.
 *
 * The speeds are not chosen. Deep water carries a wave at the square root of
 * gravity over its number, so a long wave outruns a short one and the four
 * never line up twice. The longest here comes round in about five seconds,
 * which is the ripple period the specification asks for.
 */
const WAVES = [
  { towards: [0.97, 0.24], metres: 34, height: 0.82, sharp: 0.78 },
  { towards: [0.68, -0.73], metres: 19, height: 0.44, sharp: 0.72 },
  { towards: [-0.41, 0.91], metres: 11.5, height: 0.2, sharp: 0.66 },
  { towards: [0.89, 0.46], metres: 6.5, height: 0.09, sharp: 0.6 },
] as const;

const GRAVITY = 9.8;
/** Each wave as the shader reads it: direction, number, height, sharpness, speed. */
const TOWARDS = WAVES.map((wave) => d.vec2f(wave.towards[0], wave.towards[1]));
const NUMBER = WAVES.map((wave) => (Math.PI * 2) / wave.metres);
const HEIGHT = WAVES.map((wave) => wave.height);
const SHARP = WAVES.map((wave) => wave.sharp);
const SPEED = NUMBER.map((number) => Math.sqrt(GRAVITY * number));
const TALLEST = HEIGHT.reduce((sum, height) => sum + height, 0);
const EVERY = [0, 1, 2, 3] as const;

/** The ripple layer: how far across it runs, how it drifts, and how far it tips the normal. */
const RIPPLE_METRES = [2.6, 0.9] as const;
const RIPPLE_DRIFT = [d.vec2f(0.5, 0.21), d.vec2f(-0.3, 0.44)] as const;
const RIPPLE_SLOPE = [1.05, 0.55] as const;
/** How far apart the two lookups that measure the ripple's slope are, in its own units. */
const RIPPLE_STEP = 0.14;
/** Past this distance the ripple is smaller than a pixel, and holding it only shimmers. */
export const CALM_METRES = 140;

/** Where a crest has to reach before foam forms on it, as a share of the tallest wave. */
const FOAMING = 0.62;

/** The grid the swell is carried on. */
export const water = meshes.unindexed(
  meshes.plane({ width: SIZE, depth: SIZE, widthSegments: GRID, depthSegments: GRID }),
);

/** What the swell does at one point: where it moved it, which way it faces, how near its top. */
export const Swell = d.struct({ moved: d.vec3f, normal: d.vec3f, crest: d.f32, rise: d.f32 });

/** Where the surface at `place` has moved to, and which way it faces. */
export const swellAt = (place: d.v2f, time: number) => {
  'use gpu';
  let moved = d.vec3f(place.x, 0, place.y);
  let slope = d.vec2f();
  let lift = d.f32(0);
  let tallest = d.f32(0);
  for (const wave of tgpu.unroll(EVERY)) {
    const towards = TOWARDS[wave];
    const number = NUMBER[wave];
    const height = HEIGHT[wave];
    const sharp = SHARP[wave];
    const phase = number * std.dot(towards, place) + SPEED[wave] * time;
    const alongWave = std.cos(phase);
    const upWave = std.sin(phase);
    moved += d.vec3f(
      towards.x * sharp * height * alongWave,
      height * upWave,
      towards.y * sharp * height * alongWave,
    );
    slope += towards * (number * height * alongWave);
    lift += sharp * number * height * upWave;
    tallest += height * upWave;
  }
  const normal = std.normalize(d.vec3f(-slope.x, 1 - lift, -slope.y));
  const rise = tallest / TALLEST;
  const crest = std.saturate((rise - FOAMING) / (1 - FOAMING));
  return Swell({ moved, normal, crest, rise });
};

/**
 * How far the ripple tips the normal at `place`.
 *
 * Height is left alone on purpose. A grid of 1.5 metre quads cannot carry a
 * ripple this small, and trying would only make the surface boil. The eye
 * reads ripples off their shading, not off their shape.
 */
export const rippleSlope = (place: d.v2f, time: number) => {
  'use gpu';
  let slope = d.vec2f();
  for (const layer of tgpu.unroll([0, 1] as const)) {
    const at = (place + RIPPLE_DRIFT[layer] * time) / RIPPLE_METRES[layer];
    const here = perlin2d.sample(at);
    const east = perlin2d.sample(at + d.vec2f(RIPPLE_STEP, 0));
    const north = perlin2d.sample(at + d.vec2f(0, RIPPLE_STEP));
    slope += (d.vec2f(east - here, north - here) * RIPPLE_SLOPE[layer]) / RIPPLE_STEP;
  }
  return slope;
};
