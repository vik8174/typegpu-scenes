import { perlin2d, randf } from '@typegpu/noise';
import { d, std } from 'typegpu';
import { HORIZON, SKY, vec } from './palette.ts';

/**
 * What the night sky is, as a function of the direction you look in.
 *
 * Written once here because two things read it: the sky itself, and the
 * water, which mirrors its large shapes. Both must agree or the sea will
 * reflect a different sky from the one above it.
 *
 * Everything takes a unit direction in world space, so the sky stays where
 * it is while the boat rocks under it.
 */

/** The two ends of the gradient, and the colours the galaxy and its stars take. */
const LOW = vec(HORIZON);
const HIGH = vec(SKY);
const MILKY = d.vec3f(0.5, 0.56, 0.78);
const STAR_COOL = d.vec3f(0.72, 0.82, 1);
const STAR_WARM = d.vec3f(1, 0.86, 0.68);

/** How far up the gradient reaches from the horizon. */
const RISE = { from: -0.03, to: 0.55 };

/**
 * The axis the galactic band stands at right angles to.
 *
 * The band is the great circle of directions square to this, so moving it
 * swings the whole arc across the sky.
 */
const POLE = std.normalize(d.vec3f(0.62, 0.52, 0.59));
/**
 * How wide the band is, and how bright its brightest part gets.
 *
 * Faint. The galaxy is a suggestion in a night sky, not a light source: at
 * any level where it reads as a wash it is competing with the lantern, which
 * is the one thing in this frame that should be bright.
 */
const BAND = { width: 0.27, level: 0.1 };
/** How fine the clouds along the band are, and how deep its dust lanes cut. */
const CLOUDS = 9;
const LANES = 0.8;

/** How the sky is cut into patches for stars: rings round, bands up. */
const RINGS = 192;
const BANDS = 96;
/**
 * How rare a bright star is.
 *
 * Each patch rolls a number and raises it to this power, so almost every
 * patch holds nothing and a few hold something worth seeing. Real skies are
 * mostly empty.
 */
const FAINTNESS = 9;
/** How wide a star is across its patch, and how bright the brightest get. */
const STAR_SIZE = 0.2;
const STAR_LEVEL = 2.6;
/** How many more stars the galactic band carries than the empty sky. */
const BAND_STARS = 2.4;

/** Turns a direction into the angles the sky is laid out in: round, then up. */
const anglesOf = (dir: d.v3f) => {
  'use gpu';
  const round = std.atan2(dir.z, dir.x) / (Math.PI * 2) + 0.5;
  const up = std.asin(std.clamp(dir.y, -1, 1)) / Math.PI + 0.5;
  return d.vec2f(round, up);
};

/**
 * How much of the galactic band lies in this direction, 0 to 1.
 *
 * The water reads this too: a sea mirrors the shape of the sky, and the band
 * is the only shape a night sky has.
 */
export const milkyAt = (dir: d.v3f) => {
  'use gpu';
  const across = std.abs(std.dot(dir, POLE));
  const arc = std.pow(std.saturate(1 - across / BAND.width), 2.2);
  const angles = anglesOf(dir);
  // Two scales: clumps of light along the band, and the dark lanes of dust
  // that cut across it. Without the lanes the galaxy is a smooth wedge.
  const clouds = 0.5 + 0.5 * perlin2d.sample(angles * CLOUDS * d.vec2f(12, 5));
  const lanes = 0.5 + 0.5 * perlin2d.sample(angles * d.vec2f(46, 19) + 11);
  return arc * (0.25 + 0.75 * clouds * clouds) * (1 - LANES * lanes * lanes);
};

/** The sky without its stars: the gradient and the galaxy, which the sea mirrors. */
export const skyAt = (dir: d.v3f) => {
  'use gpu';
  const up = std.smoothstep(RISE.from, RISE.to, dir.y);
  return std.mix(LOW, HIGH, up) + MILKY * (milkyAt(dir) * BAND.level);
};

/**
 * The stars in this direction.
 *
 * The sky is cut into patches and each patch holds at most one star, set
 * where its own roll puts it. One lookup a pixel, and no star straddles two
 * patches, so none of them flicker as the view turns.
 */
export const starsAt = (dir: d.v3f, seconds: number) => {
  'use gpu';
  const sky = anglesOf(dir) * d.vec2f(RINGS, BANDS);
  const patch = std.floor(sky);
  const inside = sky - patch;

  randf.seed2(patch);
  const place = d.vec2f(randf.sample(), randf.sample());
  const roll = randf.sample();
  const tint = randf.sample();
  const phase = randf.sample();

  const magnitude = std.pow(roll, FAINTNESS) * (1 + BAND_STARS * milkyAt(dir));
  const disc = std.pow(std.saturate(1 - std.length(inside - place) / STAR_SIZE), 9);
  // Air moves in front of a star, which is the only reason one twinkles
  const twinkle = 0.78 + 0.22 * std.sin(seconds * 2.6 + phase * 40);
  return std.mix(STAR_COOL, STAR_WARM, tint) * (disc * magnitude * twinkle * STAR_LEVEL);
};
