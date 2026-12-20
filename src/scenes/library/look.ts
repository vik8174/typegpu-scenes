import {
  ao,
  bloom,
  cameras,
  dof,
  finish,
  instances,
  lighting,
  particles,
  passes,
  pipelines,
  shading,
  targets,
  taa,
  tone,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { randf } from '@typegpu/noise';
import { d, std, type TgpuRoot } from 'typegpu';

/**
 * Everything between the geometry and the canvas.
 *
 * Lit boxes on their own read as lit boxes: every crease takes as much light
 * as the open face beside it, every edge steps, and the picture ends at the
 * tone curve. Four stages carry it the rest of the way.
 *
 * - A depth prepass, which the occlusion reads.
 * - Ambient occlusion, which darkens the gaps between books and the places
 *   where a book meets the board it stands on. A shadow map cannot reach that
 *   scale across a room this size.
 * - Temporal antialiasing, which gathers a different subpixel each frame.
 * - Bloom, a tone curve, a split tone and film grain in the final pass.
 *
 * The scene file keeps the camera, the geometry and the candle. This file
 * keeps the passes, so the second scene can take the same chain with its own
 * numbers.
 */

/** How much the tone splits: the shadows this way, the lit parts that way. */
const COOL = d.vec3f(0.84, 0.91, 1.1);
const WARM = d.vec3f(1.05, 0.99, 0.93);
/** How much grain the picture carries, in display range. */
const GRAIN = 0.016;
/** Above this, light blooms. A lit page must stay below it; only the flame goes past. */
const THRESHOLD = 3;
/** How the picture is finished. */
const LOOK = { exposure: 0.88, vignette: 0.45, glowIntensity: 0.12 };
/** How much of the current frame TAA keeps. Higher holds the flicker, lower holds still. */
const BLEND = 0.22;
/** How much of the occlusion comes off the candle as well as off the sky. */
const CONTACT = 0.45;
/**
 * The lens: how wide it opens, in metres, and the widest blur it may make, as
 * a share of the picture's height.
 *
 * A candle gives little light, so a photograph of one is taken wide open and
 * almost nothing is in focus. Opening the lens here does the same: it puts
 * the far end of the shelves and the nearest spines out of focus and leaves
 * the candle sharp, which is what tells the eye this is a photograph of a
 * room rather than a drawing of one.
 */
const LENS = { aperture: 0.03, limit: 0.012 };

export interface LookOptions {
  /** The lights the scene moves, which the lighting reads. */
  readonly lamps: lighting.LightTable;
  /** The cold fill colour, linear, which stands in for light bounced round the room. */
  readonly fill: readonly [number, number, number];
  /** How far an occluder counts, in metres: near the size of the gaps to darken. */
  readonly crease: number;
}

export function createLook(
  root: TgpuRoot,
  surface: Surface,
  view: cameras.OrbitCamera,
  options: LookOptions,
) {
  const { fill } = options;

  // Depth of the solid parts, drawn before anything shades. Half each side
  // costs a quarter of the tracing, and the gaps it has to find are wider
  // than two pixels even there.
  const early = targets.create(root, surface, {
    depth: { format: 'depth32float', scale: 0.5, sampled: true },
  });
  const prepass = passes.create(root, { depth: early.depth, camera: view });
  const occlusion = ao.create(root, {
    camera: view,
    depth: early.depth,
    region: early.depth.region,
    // Turns its directions each frame, for TAA to average
    temporal: true,
    settings: { radius: options.crease, power: 1.8 },
  });

  /** Sky light, dimmed where a nearby surface hides the sky. */
  const occludedSky = (material: shading.Material, point: shading.Point) => {
    'use gpu';
    return shading.hemisphere(material, point) * ao.at(point.position);
  };

  /**
   * The candle, dimmed in the creases it cannot reach into.
   *
   * Occlusion is a sky term, so taking it off a lamp is a liberty. Without it
   * the gap between two books is as bright as their faces: the shadow map
   * would need millimetres of detail across seven metres of room to say
   * otherwise. Less than half the effect is enough to read as contact and
   * little enough to leave the shelf its light.
   */
  const creased = (
    point: shading.Point,
    toLight: d.v3f,
    distance: number,
    range: number,
    slot: number,
  ) => {
    'use gpu';
    const open = ao.at(point.position);
    return shading.reaching(point, toLight, distance, range, slot) * std.mix(1, open, CONTACT);
  };

  const light = lighting.create(root, {
    shading: { ambient: occludedSky, attenuation: creased },
    settings: {
      sunIntensity: 0,
      skyTop: [fill[0], fill[1], fill[2]],
      skyBottom: [fill[0] * 0.25, fill[1] * 0.25, fill[2] * 0.25],
    },
    points: { table: options.lamps },
    pointShadow: { count: 1, filter: 9, size: 1024 },
  });

  const screen = targets.create(root, surface, {
    hdr: { format: 'rgba16float', sampled: true },
    depth: { format: 'depth24plus', sampled: true },
  });
  const aa = taa.create(root, {
    source: screen.hdr,
    depth: screen.depth,
    camera: view,
    sharpen: 0.2,
    settings: { blend: BLEND },
  });
  const scene = passes
    .create(root, {
      color: screen.hdr,
      depth: screen.depth,
      camera: view,
      jitter: aa.jitter,
      shared: [occlusion],
    })
    .beneath(light.inject());

  /** Changes the grain every frame, so it reads as film and not as dirt on the lens. */
  const roll = root.createUniform(d.f32);

  /** Cools the shadows, warms what the candle reaches, and lays grain over both. */
  const graded = (color: d.v3f, uv: d.v2f) => {
    'use gpu';
    const level = std.saturate(tone.luminance(color) * 2.2);
    const split = color * std.mix(COOL, WARM, level);
    randf.seed2(uv * 1024 + d.vec2f(roll.$, roll.$ * 1.7));
    // Strongest in the midtones, as film is: the darks stay clean and the
    // lit page does not crawl.
    const weight = 4 * level * (1 - level);
    const grain = (randf.sample() - 0.5) * GRAIN * weight;
    return std.max(split + grain, d.vec3f(0));
  };

  const glow = bloom.create(root, { source: aa, settings: { threshold: THRESHOLD } });
  // Prepared in four passes and composited inside the final pass, so the
  // blur costs no pass of its own
  const blur = dof.gather(root, {
    source: aa,
    camera: view,
    depth: screen.depth,
    settings: { focus: 2, ...LENS },
  });
  const final = finish.create(root, {
    format: surface.format,
    source: aa,
    glow,
    tone: tone.aces,
    grade: graded,
    shared: [blur],
    beforeTone: blur.composite,
    settings: LOOK,
  });

  const solid: passes.Drawn[] = [];
  const casters: passes.Drawn[] = [];
  const drawn: passes.Drawn[] = [];

  return {
    light,
    scene,

    /** Adds a solid drawing: it shows in the prepass, casts the candle's shadow and shades. */
    addSolid(renderer: instances.Renderer) {
      solid.push(prepass.add(renderer));
      casters.push(light.pointShadow.add(renderer));
      drawn.push(scene.add(renderer));
    },

    /** Adds a drawing that only blends over the shaded picture, such as the flame. */
    addOver(drawing: particles.Particles['drawing']) {
      drawn.push(scene.add(drawing));
    },

    /** Puts the plane of focus this far from the eye, along the view. */
    focusAt(distance: number) {
      blur.settings.patch({ focus: distance });
    },

    initAsync: () =>
      pipelines.compile([prepass, occlusion, light, scene, aa, blur, glow, final]),

    /** Records every pass of the frame, in order, ending on the frame target. */
    record(frame: Frame, seconds: number) {
      roll.write(seconds % 64);
      early.fit();
      screen.fit();
      light.pointShadow.record(frame, casters);
      prepass.record(frame, solid);
      occlusion.record(frame);
      scene.record(frame, drawn);
      aa.record(frame);
      blur.record(frame);
      glow.record(frame);
      final.record(frame, surface.view(frame));
    },

    destroy() {
      for (const made of [scene, prepass, light, blur, glow, aa, occlusion, screen, early])
        made.destroy();
    },
  };
}
