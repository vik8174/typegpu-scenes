import {
  bloom,
  cameras,
  clock,
  finish,
  instances,
  lighting,
  meshPool,
  passes,
  pipelines,
  table,
  targets,
  tone,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { meshes } from '@typegpu/kit/geometry';
import type { TgpuRoot } from 'typegpu';
import { CANDLE_LIGHT, candleParts, flameAt, flickerAt, FLAME_POSITION } from './candle.ts';
import { createDust } from './dust.ts';
import { createFlame } from './flame.ts';
import { nook } from './nook.ts';
import { FILL } from './palette.ts';

/** How many instance rows the nook may use. */
const CAPACITY = 1024;
/** How strong the cold fill is against the candle, a few percent of it. */
const FILL_LEVEL = 0.05;
/** How the picture is finished: dark, with the flame allowed to glow. */
const LOOK = { exposure: 0.7, vignette: 0.45, glowIntensity: 0.12 };
/** How far the camera travels along the shelves, and how long one pass takes. */
const DRIFT = { reach: 0.45, seconds: 72 };
/**
 * How wide the view is across the frame, as half the horizontal angle in
 * radians, and the limits the vertical angle may take to hold it.
 *
 * The frame is held across, not down. A phone held upright is a tall, narrow
 * surface: with a fixed vertical angle it would crop the candle out of the
 * right of the picture, which is the whole composition. Holding the width and
 * letting the height follow keeps the same shot on every screen.
 */
const WIDTH = { half: 0.658, lowest: 1, highest: 1.65 };

/**
 * A corner of a library at night, lit by one candle.
 *
 * The scene draws into a multisampled HDR target, resolves it into a sampled
 * one, and only the final pass touches the frame target, which it reads with
 * `surface.view(frame)`. That is the contract both the web host and the React
 * Native host satisfy, so the same file runs on both.
 */
export async function createScene(root: TgpuRoot, surface: Surface) {
  const view = cameras.orbit(root, {
    size: surface,
    target: [-0.9, 0.98, -0.14],
    distance: 5,
    yaw: -1.227,
    pitch: 0.0205,
    fov: WIDTH.lowest,
    near: 0.05,
    far: 60,
  });

  /** Sets the vertical angle that holds the frame's width at this shape of screen. */
  const fitWidth = () => {
    const wanted = 2 * Math.atan(Math.tan(WIDTH.half) / Math.max(view.aspect, 0.25));
    view.goal.fov = Math.min(WIDTH.highest, Math.max(WIDTH.lowest, wanted));
  };

  // The candle is the only real light. The sky stands in for the cold fill
  // the spec asks for: it reaches every surface, casts nothing, and keeps the
  // far end of the shelves out of pure black.
  const lamps = table.create(root, lighting.PointLight, {
    capacity: 1,
    defaults: { ...lighting.WHITE },
  });
  const light = lighting.create(root, {
    settings: {
      sunIntensity: 0,
      skyTop: fill(0.6),
      skyBottom: fill(0.15),
    },
    points: { table: lamps },
    pointShadow: { count: 1, filter: 9, size: 1024 },
  });
  const flame = lamps.add({ position: [...FLAME_POSITION], ...CANDLE_LIGHT });
  light.pointShadow.cast([flame]);

  const pool = meshPool.create(root, { capacity: 4 });
  const shapes = {
    box: pool.add(meshes.box()),
    cylinder: pool.add(meshes.cylinder({ radius: 0.5, height: 1, radialSegments: 20 })),
  };
  const things = instances.create(root, pool, { capacity: CAPACITY });
  for (const part of [...nook(), ...candleParts()]) {
    things.add(shapes[part.shape], {
      position: part.position,
      scale: part.scale,
      color: part.color,
      roughness: part.roughness,
      ...(part.rotation ? { rotation: part.rotation } : {}),
      ...(part.emission ? { emission: part.emission } : {}),
    });
  }
  const renderer = things.renderer({ cull: true });

  const sim = clock.fixedStep({ step: 1 / 60 });
  const flameSprite = createFlame(root, { step: sim.step, at: FLAME_POSITION });
  const dust = createDust(root, {
    step: sim.step,
    at: FLAME_POSITION,
    middle: [FLAME_POSITION[0] + 0.5, FLAME_POSITION[1] + 0.25, FLAME_POSITION[2] - 0.35],
  });

  const screen = targets.create(root, surface, {
    color: { format: 'rgba16float', samples: 4 },
    depth: { format: 'depth24plus', samples: 4 },
    hdr: targets.HDR,
  });
  const scene = passes
    .create(root, {
      color: screen.color,
      resolve: screen.hdr,
      depth: screen.depth,
      camera: view,
    })
    .beneath(light.inject());
  // The dust and the flame blend over what the nook already drew
  const shown = [scene.add(renderer), scene.add(dust.drawing), scene.add(flameSprite.drawing)];
  const cast = light.pointShadow.add(renderer);

  const glow = bloom.create(root, { source: screen.hdr, settings: { threshold: 3 } });
  const final = finish.create(root, {
    format: surface.format,
    source: screen.hdr,
    glow,
    tone: tone.aces,
    settings: LOOK,
  });

  await pipelines.compile([light, scene, dust, flameSprite, glow, final]);

  const intensity = lamps.fields.intensity;
  const position = lamps.fields.position;
  /** Where the camera looks when it is not drifting, so a drag still wins. */
  const held = [...view.goal.target] as [number, number, number];
  let seconds = 0;
  fitWidth();
  view.jump();

  return {
    view,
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

      screen.fit();
      things.flush();
      lamps.flush();

      dust.follow(at);

      const steps = sim.update(frame.dt);
      const compute = frame.encoder.beginComputePass();
      renderer.cull(compute);
      flameSprite.spawn(compute, frame);
      dust.spawn(compute, frame);
      for (let step = 0; step < steps; step++) {
        flameSprite.step(compute);
        dust.step(compute);
      }
      flameSprite.compact(compute, sim.ahead);
      dust.compact(compute, sim.ahead);
      compute.end();

      light.pointShadow.record(frame, cast);
      scene.record(frame, shown);
      glow.record(frame);
      final.record(frame, surface.view(frame));
    },
    destroy() {
      for (const made of [lamps, light, things, pool, screen, dust, flameSprite, glow])
        made.destroy();
    },
  };
}

/** Scales the cold fill colour, which stands in for light bouncing in the room. */
function fill(level: number): [number, number, number] {
  const scale = level * FILL_LEVEL * CANDLE_LIGHT.intensity;
  return [FILL[0] * scale, FILL[1] * scale, FILL[2] * scale];
}
