import {
  cameras,
  clock,
  instances,
  lighting,
  meshPool,
  table,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { meshes } from '@typegpu/kit/geometry';
import type { TgpuRoot } from 'typegpu';
import { holdWidth } from '../../framing.ts';
import { CANDLE_LIGHT, candleParts, flameAt, flickerAt, FLAME_POSITION } from './candle.ts';
import { createDust } from './dust.ts';
import { createFlame } from './flame.ts';
import { createLook } from './look.ts';
import { nook } from './nook.ts';
import { FILL } from './palette.ts';
import { Book } from './spines.ts';
import { Timber } from './timber.ts';

/** How many rows the woodwork and the books may each use. */
const CAPACITY = { wood: 64, books: 1024 };
/** How strong the cold fill is against the candle, a few percent of it. */
const FILL_LEVEL = 0.05;
/** How far an occluder counts: the width of a few book spines. */
const CREASE = 0.11;
/** How far the camera travels along the shelves, and how long one pass takes. */
const DRIFT = { reach: 0.32, seconds: 72 };
/**
 * How wide the view is across the frame, as half the horizontal angle in
 * radians, and the limits the vertical angle may take to hold it.
 *
 * The candle sits in the right third. Crop the sides and the composition is
 * gone, so `holdWidth` keeps this width on every screen.
 */
const WIDTH = { half: 0.658, lowest: 1, highest: 1.65 };
/** How far the camera sits in the shot as composed, in metres. */
const DISTANCE = 5;
/** How far a pinch may take the camera, as a multiple of that distance. */
const ZOOM = { closest: 0.6, furthest: 1.8 };

/**
 * A corner of a library at night, lit by one candle.
 *
 * The scene draws into its own targets and only the final pass touches the
 * frame target, which it reads with `surface.view(frame)`. That is the
 * contract both the web host and the React Native host satisfy, so the same
 * file runs on both.
 */
export async function createScene(root: TgpuRoot, surface: Surface) {
  const view = cameras.orbit(root, {
    size: surface,
    target: [-0.9, 0.98, -0.14],
    distance: DISTANCE,
    yaw: -1.227,
    pitch: 0.0205,
    fov: WIDTH.lowest,
    near: 0.05,
    far: 60,
  });

  /** What the viewer has pinched to, as a multiple of the fitted distance. */
  let zoom = 1;
  /** Holds the frame's width at this shape of screen, at the viewer's zoom. */
  const fitWidth = () => holdWidth(view, WIDTH, DISTANCE, zoom);

  const lamps = table.create(root, lighting.PointLight, {
    capacity: 1,
    defaults: { ...lighting.WHITE },
  });
  const look = createLook(root, surface, view, {
    lamps,
    fill: fill(1),
    crease: CREASE,
  });
  const flame = lamps.add({ position: [...FLAME_POSITION], ...CANDLE_LIGHT });
  look.light.pointShadow.cast([flame]);

  const pool = meshPool.create(root, { capacity: 4 });
  const shapes = {
    box: pool.add(meshes.box()),
    cylinder: pool.add(meshes.cylinder({ radius: 0.5, height: 1, radialSegments: 20 })),
  };
  // The books shade as bound spines, the woodwork as what it is, so each
  // kind takes a set of its own. Both draw from the same pool.
  const wood = instances.create(root, pool, { kind: Timber, capacity: CAPACITY.wood });
  const books = instances.create(root, pool, { kind: Book, capacity: CAPACITY.books });
  for (const part of [...nook(), ...candleParts()]) {
    const values = {
      position: part.position,
      scale: part.scale,
      color: part.color,
      roughness: part.roughness,
      ...(part.rotation ? { rotation: part.rotation } : {}),
      ...(part.emission ? { emission: part.emission } : {}),
    };
    if (part.binding) books.add(shapes[part.shape], { ...values, ...part.binding });
    else wood.add(shapes[part.shape], { ...values, grain: part.grain ?? 0 });
  }
  const renderers = [wood.renderer({ cull: true }), books.renderer({ cull: true })];
  for (const renderer of renderers) look.addSolid(renderer);

  const sim = clock.fixedStep({ step: 1 / 60 });
  const flameSprite = createFlame(root, { step: sim.step, at: FLAME_POSITION });
  const dust = createDust(root, {
    step: sim.step,
    at: FLAME_POSITION,
    middle: [FLAME_POSITION[0] + 0.5, FLAME_POSITION[1] + 0.25, FLAME_POSITION[2] - 0.35],
  });
  // The dust and the flame blend over what the nook already drew
  look.addOver(dust.drawing);
  look.addOver(flameSprite.drawing);

  await Promise.all([look.initAsync(), dust.initAsync(), flameSprite.initAsync()]);

  const intensity = lamps.fields.intensity;
  const position = lamps.fields.position;
  /** Where the camera looks when it is not drifting, so a drag still wins. */
  const held = [...view.goal.target] as [number, number, number];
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
      view.update(frame.dt);

      // The light moves a few millimetres and dims by up to 15%, which is
      // what sets every shadow in the room crawling.
      const at = flameAt(seconds);
      position.set(flame, at[0], at[1], at[2]);
      intensity.set(flame, CANDLE_LIGHT.intensity * flickerAt(seconds));

      // A slow pass along the shelves. The camera eases towards its goal, so
      // a drag still moves the view and this only carries it along the row.
      const along = Math.sin((seconds / DRIFT.seconds) * Math.PI * 2);
      view.goal.target[0] = held[0] + along * DRIFT.reach;
      fitWidth();
      dust.follow(at);
      // The candle stays sharp while the camera travels, so the focus
      // follows it rather than sitting at a fixed distance
      look.focusAt(aheadOf(view, at));

      wood.flush();
      books.flush();
      lamps.flush();

      const steps = sim.update(frame.dt);
      const compute = frame.encoder.beginComputePass();
      for (const renderer of renderers) renderer.cull(compute);
      flameSprite.spawn(compute, frame);
      dust.spawn(compute, frame);
      for (let step = 0; step < steps; step++) {
        flameSprite.step(compute);
        dust.step(compute);
      }
      flameSprite.compact(compute, sim.ahead);
      dust.compact(compute, sim.ahead);
      compute.end();

      look.record(frame, seconds);
    },
    destroy() {
      for (const made of [lamps, wood, books, pool, dust, flameSprite, look]) made.destroy();
    },
  };
}

/**
 * Returns how far `point` lies in front of the eye, along the view direction.
 *
 * @param view - The camera, read at its eased pose rather than its goal.
 * @param point - A point in world space.
 * @returns The distance in metres, which the lens takes as its focus.
 */
function aheadOf(view: cameras.OrbitCamera, point: readonly [number, number, number]) {
  const { yaw, pitch, distance, target } = view.pose;
  // The unit vector from the target towards the eye, which the view looks back along
  const back = [
    Math.cos(pitch) * Math.sin(yaw),
    Math.sin(pitch),
    Math.cos(pitch) * Math.cos(yaw),
  ];
  let ahead = 0;
  for (let axis = 0; axis < 3; axis++) {
    ahead -= (point[axis] - ((target[axis] as number) + distance * (back[axis] as number))) * (back[axis] as number);
  }
  return Math.max(ahead, 0.2);
}

/** Scales the cold fill colour, which stands in for light bouncing in the room. */
function fill(level: number): [number, number, number] {
  const scale = level * FILL_LEVEL * CANDLE_LIGHT.intensity;
  return [FILL[0] * scale, FILL[1] * scale, FILL[2] * scale];
}
