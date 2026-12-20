import { cameras, Particle, particles } from '@typegpu/kit';
import { d, std, type TgpuRoot } from 'typegpu';

/**
 * The flame on the wick.
 *
 * A handful of glowing quads that face the camera, lean a little and change
 * height, as the spec asks. They light nothing themselves: the point light at
 * the wick does that. These only give the eye something to look at where the
 * light comes from, and give the bloom something to bloom.
 */

/** How many flame quads are born a second, and how long each one lives. */
const RATE = 40;
const LIFE = 0.2;
/** How tall a flame quad is, in metres. */
const SIZE = 0.05;
/** The hottest part of the flame, then the colour it cools to. */
const CORE = d.vec3f(9, 6.2, 2.6);
const BODY = d.vec3f(5.5, 1.9, 0.35);

/** Leans the quad and narrows it, so the flame is a tongue rather than a disc. */
const standing = (flame: Particle, corner: d.v2f) => {
  'use gpu';
  const lean = std.sin(flame.age * 7 + flame.seed * 30) * 0.22;
  const rise = flame.age / flame.life;
  const half = flame.size * 0.5;
  const across = cameras.current.$.right * (corner.x * half * (0.42 - rise * 0.18) + lean * half * corner.y);
  const along = cameras.current.$.up * (corner.y * half);
  return flame.position + across + along;
};

/** Burns from a white-yellow core out to orange, and fades as it climbs. */
const burning = (flame: Particle, local: d.v2f) => {
  'use gpu';
  const age = flame.age / flame.life;
  const edge = std.saturate(1 - std.length(local));
  const heat = std.mix(CORE, BODY, std.smoothstep(0, 0.7, age));
  const fade = edge * edge * edge * (1 - age * age);
  return d.vec4f(heat * (fade * 0.55), 0);
};

/** Draws the flame in towards the wick line as it rises. */
const drawingIn = (flame: Particle) => {
  'use gpu';
  const next = Particle(flame);
  next.velocity = d.vec3f(next.velocity.x * 0.82, next.velocity.y + 0.04, next.velocity.z * 0.82);
  return next;
};

/**
 * Creates the flame.
 *
 * @param root - The device root.
 * @param options - The fixed step, and where the wick is.
 */
export function createFlame(
  root: TgpuRoot,
  options: { readonly step: number; readonly at: readonly [number, number, number] },
) {
  const fire = particles.create(root, {
    capacity: 64,
    step: options.step,
    label: 'flame',
    update: drawingIn,
    place: standing,
    shade: burning,
    settings: { gravity: [0, 0, 0], drag: 0.9 },
  });
  fire.stream(RATE, {
    position: [...options.at],
    area: [0.004, 0.002, 0.004],
    velocity: [0, 0.1, 0],
    scatter: 0.04,
    size: SIZE,
    life: LIFE,
    variance: 0.35,
  });

  return {
    drawing: fire.drawing,
    spawn: fire.spawn,
    step: fire.step,
    compact: fire.compact,
    initAsync: () => fire.initAsync(),
    destroy: () => fire.destroy(),
  };
}
