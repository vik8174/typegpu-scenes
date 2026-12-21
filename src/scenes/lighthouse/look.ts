import {
  bloom,
  cameras,
  finish,
  lighting,
  passes,
  pipelines,
  shading,
  taa,
  targets,
  tone,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { randf } from '@typegpu/noise';
import { d, std, type TgpuRoot } from 'typegpu';
import { GLOW, HORIZON, MOON, SKY } from './palette.ts';

/**
 * Everything between the geometry and the canvas.
 *
 * Lighter than the library's chain: no occlusion. The rocks are a silhouette
 * and the sea has no creases, so tracing visibility would cost a third of
 * the frame and change nothing anyone could see.
 *
 * What stays: temporal antialiasing, which the sea needs more than the
 * library did, because a specular highlight on moving water crawls at one
 * sample a pixel. Then bloom, a tone curve, a cold grade and grain.
 */

/** The slot the beam takes in the lamp table, which its own falloff reads. */
export const BEAM_SLOT = 0;
/**
 * How far the beam carries, in metres.
 *
 * A lighthouse beam is collimated. A bare point light dies by the inverse
 * square within a few metres of the lantern and would leave every wave past
 * the rocks black, so the beam's own falloff is nearly flat over this reach
 * and only then gives way.
 */
const BEAM_REACH = 70;
/** How much of the current frame TAA keeps. Water wants more than a still room does. */
const BLEND = 0.3;
/** Above this, light blooms: the lantern and the beam, nothing the sea reflects. */
const THRESHOLD = 1.6;
/** How the picture is finished. */
const LOOK = { exposure: 0.95, vignette: 0.4, glowIntensity: 0.22 };
/** How much grain the picture carries, in display range. */
const GRAIN = 0.014;
/** How the tone splits: the shadows this way, what the beam reaches that way. */
const COLD = d.vec3f(0.86, 0.95, 1.14);
const PALE = d.vec3f(1.02, 1.01, 0.98);
/**
 * The mist that lies on the sea at night.
 *
 * It is a layer, not a haze: thick on the water and thinning fast with
 * height, so the far swell goes soft and the foot of the tower sits in it
 * while the lantern stays clear above. `falloff` sets how fast, as one over
 * the metres it takes to thin by e.
 */
const FOG = { density: 0.013, start: 5, falloff: 0.16 };

export interface LookOptions {
  /** The lamps the scene turns: the beam first, then the lantern's own glow. */
  readonly lamps: lighting.LightTable;
}

export function createLook(
  root: TgpuRoot,
  surface: Surface,
  view: cameras.OrbitCamera,
  options: LookOptions,
) {
  /** How much of a lamp reaches a point, with the beam carrying further than a point can. */
  const carrying = (
    point: shading.Point,
    toLight: d.v3f,
    distance: number,
    range: number,
    slot: number,
  ) => {
    'use gpu';
    if (slot === BEAM_SLOT) {
      const spread = 1 / (1 + distance / BEAM_REACH);
      const end = std.saturate(1 - distance / range);
      return shading.beamOf(toLight, slot) * spread * end;
    }
    return shading.reaching(point, toLight, distance, range, slot);
  };

  const light = lighting.create(root, {
    shading: { attenuation: carrying },
    settings: {
      // The moon: cold, weak, casting nothing. It only keeps the water out of
      // black between passes of the beam.
      sunDirection: [-0.35, 0.78, -0.52],
      sunColor: [MOON[0] * 9, MOON[1] * 9, MOON[2] * 9],
      sunIntensity: 0.35,
      // The water mirrors the sky it sits under, which at this grazing angle
      // is most of what shows the shape of a wave
      skyTop: [SKY[0] * 9, SKY[1] * 9, SKY[2] * 9],
      skyBottom: [GLOW[0] * 3, GLOW[1] * 3, GLOW[2] * 3],
      skyReflection: 1.3,
      fogColor: [...HORIZON],
      fogDensity: FOG.density,
      fogFalloff: FOG.falloff,
      fogStart: FOG.start,
    },
    points: { table: options.lamps },
  });

  const screen = targets.create(root, surface, {
    hdr: { format: 'rgba16float', sampled: true },
    depth: { format: 'depth24plus', sampled: true },
  });
  const aa = taa.create(root, {
    source: screen.hdr,
    depth: screen.depth,
    camera: view,
    sharpen: 0.25,
    settings: { blend: BLEND },
  });
  const scene = passes
    .create(root, {
      color: screen.hdr,
      depth: screen.depth,
      camera: view,
      jitter: aa.jitter,
    })
    .beneath(light.inject());

  /** Changes the grain every frame, so it reads as film and not as dirt on the lens. */
  const roll = root.createUniform(d.f32);

  /** Cools the dark water, leaves what the beam reaches alone, and lays grain over both. */
  const graded = (color: d.v3f, uv: d.v2f) => {
    'use gpu';
    const level = std.saturate(tone.luminance(color) * 2.4);
    const split = color * std.mix(COLD, PALE, level);
    randf.seed2(uv * 1024 + d.vec2f(roll.$, roll.$ * 1.7));
    const weight = 4 * level * (1 - level);
    const grain = (randf.sample() - 0.5) * GRAIN * weight;
    return std.max(split + grain, d.vec3f(0));
  };

  const glow = bloom.create(root, { source: aa, settings: { threshold: THRESHOLD } });
  const final = finish.create(root, {
    format: surface.format,
    source: aa,
    glow,
    tone: tone.aces,
    grade: graded,
    settings: LOOK,
  });

  return {
    light,
    /** The scene pass. Add each drawing to it in the order it should be drawn. */
    scene,

    initAsync: () => pipelines.compile([light, scene, aa, glow, final]),

    /** Records every pass of the frame, in order, ending on the frame target. */
    record(frame: Frame, seconds: number, drawn: readonly passes.Drawn[]) {
      roll.write(seconds % 64);
      screen.fit();
      scene.record(frame, drawn);
      aa.record(frame);
      glow.record(frame);
      final.record(frame, surface.view(frame));
    },

    destroy() {
      for (const made of [scene, light, glow, aa, screen]) made.destroy();
    },
  };
}
