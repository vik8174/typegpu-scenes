import { cameras, materials, passes, shading } from '@typegpu/kit';
import type { Inject } from '@typegpu/kit/inject';
import { meshes } from '@typegpu/kit/geometry';
import { perlin2d } from '@typegpu/noise';
import { d, std, tgpu, type TgpuUniform } from 'typegpu';
import { Beam } from './beam.ts';
import { ROCKS_AT, TOWER_AT } from './island.ts';
import { milkyAt } from './night.ts';
import { CREST, DEEP, FOAM, vec } from './palette.ts';

/**
 * The sea.
 *
 * Four Gerstner waves carry the surface and its normal. On their own they
 * give a swell that reads as moulded plastic, because real water carries
 * ripples a few times smaller than anything a grid this size can hold. So a
 * layer of noise rides on top that moves the normal and never the height.
 * It costs two noise lookups and a difference, and it is the one thing that
 * decides whether this scene works.
 */

/** How wide the water is, and how many quads across. */
const SIZE = 500;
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
const CALM_METRES = 140;

/**
 * How much of the galaxy's band the water gives back, and in what colour.
 *
 * A sea mirrors the sky, and the band is the only large shape a night sky
 * has. The stars themselves are left out on purpose: see the note where the
 * glint is worked out.
 */
const GLINT = 0.5;
const GLINT_COLOUR = d.vec3f(0.42, 0.5, 0.74);

/**
 * How rough the water is.
 *
 * Lower than this and the sea mirrors the sky too cleanly and reads as black
 * plastic, which is the failure the specification warns about. The ripple
 * below carries the fine detail; the roughness only has to spread what the
 * ripple cannot.
 */
const ROUGHNESS = 0.26;
/**
 * The wash round the island as a whole: a wide, weak band of broken water.
 *
 * The spray against each rock sits on top of this. Together they are what
 * makes the rocks read at night, which nearly black stone on nearly black
 * water cannot do on its own.
 */
const WASH = { outer: 34, inner: 11, depth: 0.4 };
/** How far from a rock the sea is still breaking on it, in metres. */
const SPRAY_REACH = 12;
/** How much white a rock throws up when a crest arrives on it. */
const SPRAY_DEPTH = 2.4;
/**
 * How high the broken water piles against a rock, in metres.
 *
 * White water on a flat surface is paint. This lifts the surface where it
 * breaks, so the foam has a shape of its own that catches the light on one
 * side and falls away on the other.
 */
const SPRAY_LIFT = 2.3;
/** How coarse the lumps in the piled water are, in metres. */
const SPRAY_TUMBLE = 2.6;
/** How coarse the churn is, in metres, and how fast it drifts. */
const CHURN_METRES = 3.4;
const CHURN_DRIFT = 0.4;
/** Where the island sits, which the wash gathers round. */
const ISLAND = d.vec2f(TOWER_AT[0], TOWER_AT[1]);

/** One rock as the water reads it: where it stands and how far it reaches. */
const Rock = d.struct({ at: d.vec2f, footing: d.f32 });
const ROCK_COUNT = ROCKS_AT.length;
/** Every rock, fixed at build time, for the water to break against. */
const ROCKS = tgpu.const(
  d.arrayOf(Rock, ROCK_COUNT),
  ROCKS_AT.map((rock) =>
    Rock({ at: d.vec2f(rock.position[0], rock.position[2]), footing: rock.footing }),
  ),
);

/** How far `place` is outside the nearest rock, in metres, below zero inside it. */
const outsideRocks = (place: d.v2f) => {
  'use gpu';
  let nearest = d.f32(1e9);
  for (const slot of std.range(ROCK_COUNT)) {
    const rock = ROCKS.$[slot];
    nearest = std.min(nearest, std.length(place - rock.at) - rock.footing);
  }
  return nearest;
};

/** Where a crest has to reach before foam forms on it, as a share of the tallest wave. */
const FOAMING = 0.62;
/** How much foam a fully lit crest carries. */
const FOAM_DEPTH = 0.8;
/**
 * How much of its own colour the foam carries.
 *
 * As with the water, the palette gives what foam should look like, not what
 * it is made of.
 */
const WHITENESS = 5;

const water = meshes.unindexed(
  meshes.plane({ width: SIZE, depth: SIZE, widthSegments: GRID, depthSegments: GRID }),
);

/**
 * How much of its own colour the water carries.
 *
 * The palette gives the colour the water should look, not what it is made
 * of. Fed in as an albedo it comes out as the colour times the little light
 * there is, which is black. This carries it back up to where the palette
 * meant it to land.
 */
const BODY = 6;

/** The water's colours, as the shader reads them. */
const WATER = d.vec3f(DEEP[0] * BODY, DEEP[1] * BODY, DEEP[2] * BODY);
const WHITE = d.vec3f(FOAM[0] * WHITENESS, FOAM[1] * WHITENESS, FOAM[2] * WHITENESS);
const TOPS = vec(CREST);

const Corner = d.struct({
  position: d.vec4f,
  world: d.vec3f,
  normal: d.vec3f,
  /** How near this point is to the top of its swell, 0 to 1. */
  crest: d.f32,
  /** Where this point sits in its swell, -1 in the trough and 1 on the top. */
  rise: d.f32,
  /** How hard the sea is breaking here, 0 in open water and 1 against a rock. */
  spray: d.f32,
});
const Seen = d.struct({ color: d.vec4f });
/** What the swell does at one point: where it moved it, which way it faces, how near its top. */
const Swell = d.struct({ moved: d.vec3f, normal: d.vec3f, crest: d.f32, rise: d.f32 });

/** Where the surface at `place` has moved to, and which way it faces. */
const swellAt = (place: d.v2f, time: number) => {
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
const rippleSlope = (place: d.v2f, time: number) => {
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

export interface SeaOptions {
  /** Seconds since the scene started, which the waves run on. */
  readonly time: TgpuUniform<d.F32>;
  /** Where the beam points, which decides where foam shows. */
  readonly beam: TgpuUniform<typeof Beam>;
  /** Cached noise gradients, which the ripple samples. */
  readonly noise: { inject(): Inject };
}

/** Creates the water as one drawing for the scene pass. */
export function createSea(options: SeaOptions) {
  const { time, beam, noise } = options;

  const surface: passes.Drawing<typeof Corner, d.Infer<typeof Seen>> = {
    label: 'sea',
    Vertex: Corner,

    at: (vertexIndex: number) => {
      'use gpu';
      const flat = water.vertexAt(vertexIndex).position;
      const swell = swellAt(flat.xz, time.$);
      // A rock throws white water when a crest arrives on it and drains in
      // the trough, so the spray beats with the swell rather than sitting there
      const against = std.smoothstep(SPRAY_REACH, 0, outsideRocks(swell.moved.xz));
      const surge = std.saturate(swell.rise * 1.6 + 0.35);
      const spray = std.saturate(against * surge * surge * SPRAY_DEPTH);
      // Broken water is lumpy. A smooth mound of it reads as a snowdrift.
      const tumble =
        0.5 + 0.5 * perlin2d.sample(swell.moved.xz / SPRAY_TUMBLE + time.$ * 0.35);
      const piled = swell.moved + d.vec3f(0, spray * SPRAY_LIFT * tumble, 0);
      return Corner({
        position: cameras.toClip(piled),
        world: piled,
        normal: swell.normal,
        crest: swell.crest,
        rise: swell.rise,
        spray,
      });
    },

    pixelOf: (corner) => {
      'use gpu';
      const toEye = cameras.current.$.position - corner.world;
      const away = std.length(toEye);
      // Far off, a ripple is smaller than a pixel: holding it only shimmers
      const near = std.saturate(1 - away / CALM_METRES);
      const slope = rippleSlope(corner.world.xz, time.$) * near;
      const normal = std.normalize(
        std.normalize(corner.normal) + d.vec3f(-slope.x, 0, -slope.y),
      );

      const lit = materials.glossy(WATER, ROUGHNESS);
      // Foam only where a crest stands under the beam, in a thin band
      const towards = std.normalize(corner.world - beam.$.origin);
      const inBeam = std.smoothstep(
        beam.$.cone.y,
        beam.$.cone.x,
        std.dot(towards, beam.$.aim),
      );
      const litCrest = corner.crest * inBeam * FOAM_DEPTH * beam.$.level;

      // Broken water round the island, under the spray the rocks throw up
      const churn =
        0.5 +
        0.5 *
          perlin2d.sample((corner.world.xz + d.vec2f(time.$ * CHURN_DRIFT, 0)) / CHURN_METRES);
      const wash =
        std.smoothstep(WASH.outer, WASH.inner, std.length(corner.world.xz - ISLAND)) *
        std.saturate(corner.rise * 1.1 + 0.55) *
        WASH.depth;
      const broken = (wash + corner.spray) * churn;

      const foam = std.saturate(litCrest + broken);
      lit.color = std.mix(lit.color, WHITE, foam);
      lit.roughness = std.mix(ROUGHNESS, 0.88, foam);
      // A lit crest keeps a little of the water's own colour as it turns
      lit.color = std.mix(lit.color, TOPS, corner.crest * inBeam * 0.45);

      const point = shading.pointAt(corner.world, normal);

      /*
       * What the sea gives back of the sky above it.
       *
       * Only the band, never the stars themselves. A star is a point, and a
       * wave only returns it where a facet happens to bisect the eye and the
       * star exactly, which on a sea with any swell on it is almost nowhere
       * and never twice in the same place. Drawn anyway it reads as specks
       * crawling over the water. The band is wide enough that a whole stretch
       * of sea can answer it at once, which is what the eye actually sees.
       */
      const toward = toEye / away;
      const mirrored = std.reflect(toward * -1, normal);
      const fresnel = 0.02 + 0.98 * std.pow(std.saturate(1 - std.dot(normal, toward)), 5);
      const glint = GLINT_COLOUR * (milkyAt(mirrored) * fresnel * GLINT * (1 - foam));

      return Seen({ color: d.vec4f(shading.shade(lit, point) + glint, 1) });
    },

    color: passes.shaded,
    inject: () => noise.inject(),
    draw(pass) {
      pass.draw(water.vertexCount);
    },
  };

  return { drawing: surface, width: SIZE };
}
