import { Particle, particles } from '@typegpu/kit';
import { d, std, type TgpuRoot } from 'typegpu';

/**
 * The dust hanging in the room.
 *
 * Each speck is lit by the candle the same way everything else is, by the
 * inverse square of its distance, so the dust draws the shape of the light
 * without any volume tracing. It is what tells the eye the air is there.
 */

/** How many specks hang in the air, and how long each one takes to cross. */
const COUNT = 3000;
const LIFE = 26;
/** The box the dust drifts through, around the candle and the shelves. */
const AREA = [1.7, 0.85, 0.9] as const;
/** How wide a speck is, in metres. */
const SIZE = 0.011;
/** How warm a lit speck is. */
const LIT = d.vec3f(1, 0.68, 0.33);
/**
 * How fast the light falls off across the dust.
 *
 * Steeper than the candle's own falloff on purpose: a speck a metre away has
 * to be near invisible, or the room reads as a night sky rather than as dust
 * in a beam.
 */
const FALLOFF = 5;
/** The brightest a speck gets, before the final pass. */
const PEAK = 0.9;

/**
 * Creates the dust.
 *
 * @param root - The device root.
 * @param options - The fixed step, where the flame is, and the middle of the box.
 */
export function createDust(
  root: TgpuRoot,
  options: {
    readonly step: number;
    readonly at: readonly [number, number, number];
    readonly middle: readonly [number, number, number];
  },
) {
  // The flame moves a little each frame, and every speck reads it
  const flame = root.createUniform(d.vec3f, d.vec3f(...options.at));

  /** Drifts, with a slow turn so the specks never fall in formation. */
  const drifting = (speck: Particle, _dt: number, slot: number) => {
    'use gpu';
    const next = Particle(speck);
    const turn = speck.age * 0.35 + d.f32(slot) * 0.7;
    next.velocity += d.vec3f(std.sin(turn) * 0.0025, std.cos(turn * 0.7) * 0.0018, std.cos(turn) * 0.0025);
    return next;
  };

  /** Lights a speck by its distance from the flame, and fades it in and out. */
  const shining = (speck: Particle, local: d.v2f) => {
    'use gpu';
    const edge = std.saturate(1 - std.length(local));
    const toFlame = flame.$ - speck.position;
    const reach = 1 / (1 + std.dot(toFlame, toFlame) * FALLOFF);
    const life = speck.age / speck.life;
    const fade = std.smoothstep(0, 0.12, life) * (1 - std.smoothstep(0.78, 1, life));
    const level = edge * edge * fade * reach * PEAK;
    return d.vec4f(LIT * level, level);
  };

  const motes = particles.create(root, {
    capacity: COUNT,
    step: options.step,
    label: 'dust',
    blend: 'over',
    update: drifting,
    shade: shining,
    settings: { gravity: [0, -0.004, 0], drag: 0.25 },
  });
  motes.stream(COUNT / LIFE, {
    position: [...options.middle],
    area: [...AREA],
    velocity: [0.01, 0.004, 0],
    scatter: 0.012,
    size: SIZE,
    life: LIFE,
    variance: 0.5,
    // Without this the whole room would fade out together every 26 seconds
    aged: true,
  });

  return {
    drawing: motes.drawing,
    spawn: motes.spawn,
    step: motes.step,
    compact: motes.compact,
    initAsync: () => motes.initAsync(),
    destroy: () => motes.destroy(),

    /** Tells the dust where the flame is this frame. */
    follow(at: readonly [number, number, number]) {
      flame.write(d.vec3f(at[0], at[1], at[2]));
    },
  };
}
