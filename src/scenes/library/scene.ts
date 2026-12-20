import {
  bloom,
  cameras,
  finish,
  instances,
  lighting,
  meshPool,
  passes,
  pipelines,
  targets,
  tone,
  type Frame,
  type Surface,
} from '@typegpu/kit';
import { meshes } from '@typegpu/kit/geometry';
import type { TgpuRoot } from 'typegpu';
import { nook } from './nook.ts';
import { FILL } from './palette.ts';

/** How many instance rows the nook may use. */
const CAPACITY = 1600;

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
    target: [-0.9, 1.05, -0.14],
    distance: 5,
    yaw: -1.227,
    pitch: 0.0205,
    fov: 1.05,
    near: 0.05,
    far: 60,
  });

  // No sun indoors. The sky is the cold fill that keeps the far shelves out of
  // pure black, at a few percent of the candle.
  const light = lighting.create(root, {
    settings: {
      sunIntensity: 0,
      skyTop: [FILL[0] * 0.5, FILL[1] * 0.5, FILL[2] * 0.5],
      skyBottom: [FILL[0] * 0.12, FILL[1] * 0.12, FILL[2] * 0.12],
      skyIntensity: 1,
    },
  });

  const pool = meshPool.create(root, { capacity: 4 });
  const shapes = {
    box: pool.add(meshes.box()),
    cylinder: pool.add(meshes.cylinder({ radius: 0.5, height: 1, radialSegments: 16 })),
  };
  const things = instances.create(root, pool, { capacity: CAPACITY });
  for (const part of nook()) {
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
  const shown = scene.add(renderer);

  const glow = bloom.create(root, { source: screen.hdr, settings: { threshold: 1.1 } });
  const final = finish.create(root, {
    format: surface.format,
    source: screen.hdr,
    glow,
    tone: tone.aces,
    settings: { exposure: 1.2, vignette: 0.45, glowIntensity: 0.22 },
  });

  await pipelines.compile([light, scene, glow, final]);

  return {
    view,
    frame(frame: Frame) {
      view.update(frame.dt);
      screen.fit();
      things.flush();

      const culling = frame.encoder.beginComputePass();
      renderer.cull(culling);
      culling.end();

      scene.record(frame, shown);
      glow.record(frame);
      final.record(frame, surface.view(frame));
    },
    destroy() {
      for (const made of [light, things, pool, screen, glow]) made.destroy();
    },
  };
}
