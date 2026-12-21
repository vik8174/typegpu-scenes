import {
  cameras,
  lighting,
  meshPool,
  table,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { perlin2d } from '@typegpu/noise';
import { d, type TgpuRoot } from 'typegpu';
import { holdWidth } from '../../framing.ts';
import { CONE, createBeam, TURN_SECONDS } from './beam.ts';
import { createIsland, LANTERN_AT } from './island.ts';
import { createLook } from './look.ts';
import { createSea } from './sea.ts';
import { createSky } from './sky.ts';

/** How wide the view is across the frame, and the limits the vertical angle may take. */
const WIDTH = { half: 0.62, lowest: 0.78, highest: 1.6 };
/** How far a pinch may take the camera, as a multiple of the shot's distance. */
const ZOOM = { closest: 0.6, furthest: 1.8 };
/**
 * Where the camera sits: low over the water, as if from a boat.
 *
 * The pitch is slightly up, which puts the horizon a little below the middle
 * of the frame, where the reference has it.
 */
const EYE = { target: [0, 5.9, -39.85] as [number, number, number], distance: 40, pitch: -0.087 };
/** How far the swell rocks the camera. Small: a boat, not a storm. */
const SWAY = { turn: 0.013, tip: 0.009, lift: 0.3 };

/**
 * How bright the beam is where it leaves the lantern, and how far it carries.
 *
 * The number is large because the beam's own falloff is nearly flat over the
 * water it crosses. What it has to light is two hundred metres out, at a
 * grazing angle, through haze.
 */
const BEAM_LAMP = { intensity: 120, range: 400 };
/**
 * The lantern's own spill.
 *
 * It keeps the top of the tower from reading as a black post, and reaches
 * far enough down to pick out the tops of the rocks it stands on.
 */
const LANTERN_LAMP = { intensity: 5, range: 42 };

/**
 * A lighthouse on its rocks, a night sea, and the beam turning over both.
 *
 * The scene draws into its own targets and only the final pass touches the
 * frame target, which it reads with `surface.view(frame)`. That is the
 * contract both the web host and the React Native host satisfy, so the same
 * file runs on both.
 */
export async function createScene(root: TgpuRoot, surface: Surface) {
  const view = cameras.orbit(root, {
    size: surface,
    target: [...EYE.target],
    distance: EYE.distance,
    yaw: 0,
    pitch: EYE.pitch,
    fov: WIDTH.lowest,
    near: 0.1,
    far: 600,
  });

  /** What the viewer has pinched to, as a multiple of the fitted distance. */
  let zoom = 1;
  /** Holds the frame's width at this shape of screen, at the viewer's zoom. */
  const fitWidth = () => holdWidth(view, WIDTH, EYE.distance, zoom);

  const time = root.createUniform(d.f32);
  const noise = perlin2d.staticCache({ root, size: d.vec2u(128, 128) });

  // The beam takes the first slot, which its own falloff reads
  const lamps = table.create(root, lighting.SpotLight, {
    capacity: 2,
    defaults: { ...lighting.WHITE_SPOT },
  });
  const beam = createBeam(root, { at: LANTERN_AT, time, noise });
  const turning = lamps.add({
    position: [...LANTERN_AT],
    aim: [1, 0, 0],
    cone: lighting.cone(CONE.inner, CONE.outer),
    color: [1, 0.92, 0.77],
    ...BEAM_LAMP,
  });
  lamps.add({
    position: [...LANTERN_AT],
    color: [1, 0.88, 0.68],
    ...LANTERN_LAMP,
  });

  const look = createLook(root, surface, view, { lamps });
  const pool = meshPool.create(root, { capacity: 8 });
  const island = createIsland(root, pool);
  const sea = createSea({ time, beam: beam.uniform, noise });
  const sky = createSky({ time, noise });

  // The sky paints the frame, then the solid parts, then the beam over both
  const drawn = [
    look.scene.add(sky),
    look.scene.add(island.renderer),
    look.scene.add(sea.drawing),
    look.scene.add(beam.drawing),
  ];

  await look.initAsync();

  const aim = lamps.fields.aim;
  let seconds = 0;
  fitWidth();
  view.jump();

  return {
    view,
    zoomBy(factor: number) {
      zoom = Math.min(ZOOM.furthest, Math.max(ZOOM.closest, zoom * factor));
    },
    frame(frame: Frame) {
      seconds += frame.dt;
      time.write(seconds);

      // One turn in nine seconds. Faster reads as a warning light once the
      // cone itself is visible.
      const pointing = beam.turn(seconds);
      aim.set(turning, pointing[0], pointing[1], pointing[2]);

      // The boat rocks with the swell, which also moves what the water shows
      view.goal.yaw = Math.sin(seconds * 0.37) * SWAY.turn + Math.sin(seconds * 0.83) * SWAY.turn * 0.5;
      view.goal.pitch = EYE.pitch + Math.sin(seconds * 0.51 + 1.3) * SWAY.tip;
      view.goal.target[1] = EYE.target[1] + Math.sin(seconds * 0.61) * SWAY.lift;
      fitWidth();
      view.update(frame.dt);

      island.flush();
      lamps.flush();
      look.record(frame, seconds, drawn);
    },
    destroy() {
      for (const made of [lamps, island, pool, noise, look]) made.destroy();
    },
  };
}
