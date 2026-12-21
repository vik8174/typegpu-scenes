import { cameras, passes } from '@typegpu/kit';
import type { Inject } from '@typegpu/kit/inject';
import { perlin2d } from '@typegpu/noise';
import { d, std, tgpu, type TgpuRoot, type TgpuUniform } from 'typegpu';
import { BEAM, vec } from './palette.ts';

/**
 * The beam, which is the hero of the scene.
 *
 * The reference says the beam is read in the air, not on the water: it cuts
 * the frame on a diagonal and holds the composition together, and the sea
 * only answers it. So the beam is drawn, not traced: one additive quad that
 * turns about the beam's own axis to face the camera, soft across its width,
 * fading along its length, with noise drifting down it.
 *
 * Volume tracing would cost the frame rate and add almost nothing to what
 * the reference shows.
 */

/** Where the beam points and how bright it is, for everything that reads it. */
export const Beam = d.struct({
  /** The middle of the lantern. */
  origin: d.vec3f,
  /** The unit direction the beam points along. */
  aim: d.vec3f,
  /** The cosines of the inner and outer half angles. */
  cone: d.vec2f,
  /** How bright the beam is now, around 1. */
  level: d.f32,
});

/**
 * How long one turn takes, in seconds.
 *
 * Real lighthouses take eight to ten. Six, which this scene first carried,
 * reads as a warning light rather than as a lighthouse once the cone itself
 * is visible.
 */
export const TURN_SECONDS = 9;
/**
 * How far below level the beam points, in radians.
 *
 * Enough that the cone crosses the frame on a diagonal and reaches the water
 * inside it, which is what the reference's composition rests on. Steeper and
 * the cone meets the sea while it is still narrow and reads as a wire;
 * shallower and the water it lights is so far off that nothing answers.
 */
const TILT = 0.15;
/** The half angles of the cone, in radians. The lamp that lights the water takes the same. */
export const CONE = { inner: 0.03, outer: 0.075 };
/**
 * The half angle of the drawn haze, which is wider than the light itself.
 *
 * Light scatters out of a beam before it reaches whatever it is aimed at, so
 * the glow in the air is always broader than the pool at the end of it.
 */
const HALO = 0.105;
/** How far the drawn cone reaches, in metres, and how wide it starts. */
const REACH = 240;
const MOUTH = 0.7;
/** How bright the drawn cone is. The light the water sees is set by the lamp. */
const STRENGTH = 0.28;
/**
 * How much the lantern's own optics soften the rim of the cone.
 *
 * The chord already falls to nothing there. This rounds it a little further,
 * because no real lamp has a perfectly sharp edge and without it the cone
 * ends on a drawn line.
 */
const SOFTNESS = 0.45;
/**
 * Over what share of the chord the rim is eased out.
 *
 * The chord falls to nothing at the edge of the cone, but it falls slowly,
 * and the last value before the quad ends is still well above a night sky.
 * That step is read as a drawn line. This takes the last of it out.
 */
const RIM = 0.4;
/**
 * Over how many metres the scattered light halves, near enough.
 *
 * The haze in the air sends back a share of what passes through it. The
 * light spreads over the square of the distance while the eye's ray crosses
 * a cone that widens with it, so what comes back falls as one over the
 * distance and not as its square. That is why a real beam is brightest at
 * the lamp and thins evenly instead of stopping.
 */
const SCATTER = 120;
/**
 * How much brighter the cone burns where it enters the mist on the water,
 * and over how many metres of height that gain falls away.
 *
 * The mist is a layer on the sea, so the beam picks up as it comes down into
 * it. That brightening is most of what says the air has anything in it.
 */
const MIST = { gain: 1.7, height: 9 };
/** How fast the haze drifts down the beam, in beam lengths a second. */
const DRIFT = 0.3;
/**
 * How high above the water the cone gives way, in metres.
 *
 * Measured on the beam's own axis, not on each point of the quad. The quad
 * stands tall across the beam, so fading it point by point cut away most of
 * the cone and left a wire. The axis fades the whole cross section together,
 * and the sea's own depth clips whatever still dips below it.
 */
const SURFACE = 9;

/** The six corners of the quad: x runs along the beam, y across it. */
const QUAD = tgpu.const(d.arrayOf(d.vec2f, 6), [
  d.vec2f(0, -1),
  d.vec2f(1, -1),
  d.vec2f(1, 1),
  d.vec2f(0, -1),
  d.vec2f(1, 1),
  d.vec2f(0, 1),
]);

/** The beam's colour, as the shader reads it. */
const GLEAM = vec(BEAM);

const Corner = d.struct({ position: d.vec4f, local: d.vec2f, world: d.vec3f });
const Seen = d.struct({ color: d.vec4f });

/** Adds light to what is already drawn, and writes no depth of its own. */
const ADD: GPUBlendState = {
  color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
  alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
};

export interface BeamOptions {
  /** The middle of the lantern room, where the beam starts. */
  readonly at: readonly [number, number, number];
  /** Seconds since the scene started, for the haze drifting down the cone. */
  readonly time: TgpuUniform<d.F32>;
  /** Cached noise gradients, which the haze samples. */
  readonly noise: { inject(): Inject };
}

export function createBeam(root: TgpuRoot, options: BeamOptions) {
  const { time, noise } = options;
  const origin = d.vec3f(...options.at);
  const beam = root.createUniform(Beam, {
    origin,
    aim: d.vec3f(1, 0, 0),
    cone: d.vec2f(Math.cos(CONE.inner), Math.cos(CONE.outer)),
    level: 1,
  });

  const cone: passes.Drawing<typeof Corner, d.Infer<typeof Seen>> = {
    label: 'beam',
    Vertex: Corner,
    blend: ADD,
    depthStencil: { depthWriteEnabled: false },

    at: (vertexIndex: number) => {
      'use gpu';
      const local = QUAD.$[vertexIndex];
      const lamp = beam.$;
      const toEye = std.normalize(cameras.current.$.position - lamp.origin);
      // The quad turns about the beam's own axis so its width always faces
      // the camera. Pointed at the eye there is no such axis, and the
      // camera's own right stands in until the fade below takes over.
      let across = d.vec3f(std.cross(lamp.aim, toEye));
      if (std.length(across) < 0.002) {
        across = d.vec3f(cameras.current.$.right);
      }
      const half = MOUTH + local.x * (REACH * std.tan(HALO) - MOUTH);
      const world =
        lamp.origin + lamp.aim * (local.x * REACH) + std.normalize(across) * (local.y * half);
      return Corner({ position: cameras.toClip(world), local, world });
    },

    pixelOf: (corner) => {
      'use gpu';
      const along = corner.local.x;
      const across = corner.local.y;
      // How far the eye's ray travels inside the cone at this point. A round
      // beam is deepest through its middle, so the chord is what sets the
      // shape across the width, not a curve chosen by eye.
      const chord = std.sqrt(std.saturate(1 - across * across));
      const width = chord * std.mix(1, chord, SOFTNESS) * std.smoothstep(0, RIM, chord);
      // One over the distance from the lamp, which is what the chord through
      // a spreading cone leaves of an inverse square
      const length = std.smoothstep(0, 0.02, along) / (1 + (along * REACH) / SCATTER);
      const haze =
        0.72 + 0.28 * perlin2d.sample(d.vec2f(along * 7 - time.$ * DRIFT * 7, across * 1.4));
      // Head on, the quad is a blob rather than a beam, so it gives way
      const toEye = std.normalize(cameras.current.$.position - beam.$.origin);
      const turned = std.smoothstep(0.995, 0.93, std.abs(std.dot(beam.$.aim, toEye)));
      const axis = beam.$.origin.y + along * REACH * beam.$.aim.y;
      const clear = std.smoothstep(0, SURFACE, axis);
      const mist = 1 + MIST.gain * std.exp(-std.max(axis, 0) / MIST.height);
      const level = width * length * haze * turned * clear * mist * beam.$.level * STRENGTH;
      return Seen({ color: d.vec4f(GLEAM * level, 0) });
    },

    color: passes.shaded,
    inject: () => noise.inject(),
    draw(pass) {
      pass.draw(6);
    },
  };

  return {
    uniform: beam,
    drawing: cone,

    /**
     * Turns the beam to where it points at `seconds`.
     *
     * @returns The unit direction, for the lamp that lights the water.
     */
    turn(seconds: number): [number, number, number] {
      const angle = (seconds / TURN_SECONDS) * Math.PI * 2;
      const aim: [number, number, number] = [
        Math.cos(angle) * Math.cos(TILT),
        -Math.sin(TILT),
        Math.sin(angle) * Math.cos(TILT),
      ];
      beam.writePartial({ aim: d.vec3f(...aim) });
      return aim;
    },
  };
}
