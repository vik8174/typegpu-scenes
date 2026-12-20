import { cameras, passes } from '@typegpu/kit';
import type { Inject } from '@typegpu/kit/inject';
import { d, type TgpuUniform } from 'typegpu';
import { skyAt, starsAt } from './night.ts';

/**
 * The night sky behind everything.
 *
 * One triangle covering the frame. Each pixel asks the camera which way it
 * looks and reads the sky in that direction, so the stars hold their places
 * in the world while the boat rocks under them, which they would not do if
 * the sky were painted in screen space.
 *
 * It is drawn first and tests depth as `always`, so it paints the frame and
 * everything after it draws over what it covers.
 */

const Corner = d.struct({ position: d.vec4f, ndc: d.vec2f });
const Seen = d.struct({ color: d.vec4f });

export interface SkyOptions {
  /** Seconds since the scene started, which the stars twinkle on. */
  readonly time: TgpuUniform<d.F32>;
  /** Cached noise gradients, which the galaxy's clouds sample. */
  readonly noise: { inject(): Inject };
}

export function createSky(options: SkyOptions) {
  const { time, noise } = options;

  const sky: passes.Drawing<typeof Corner, d.Infer<typeof Seen>> = {
    label: 'sky',
    Vertex: Corner,
    depthStencil: { depthWriteEnabled: false, depthCompare: 'always' },

    at: (vertexIndex: number) => {
      'use gpu';
      const corner = d.u32(vertexIndex);
      const uv = d.vec2f(d.f32((corner & 1) * 2), d.f32((corner >>> 1) * 2));
      const ndc = uv * 2 - 1;
      return Corner({ position: d.vec4f(ndc, 0, 1), ndc });
    },

    pixelOf: (corner) => {
      'use gpu';
      const ray = cameras.rayOf(cameras.current.$, corner.ndc);
      const dir = ray.direction;
      return Seen({ color: d.vec4f(skyAt(dir) + starsAt(dir, time.$), 1) });
    },

    color: passes.shaded,
    inject: () => noise.inject(),
    draw(pass) {
      pass.draw(3);
    },
  };

  return sky;
}
