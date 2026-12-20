import { passes } from '@typegpu/kit';
import { d, std } from 'typegpu';
import { HORIZON, SKY, vec } from './palette.ts';

/**
 * The night sky behind everything.
 *
 * One triangle covering the frame, dark overhead and a little warmer towards
 * the horizon, which is what keeps the top of the frame from reading as a
 * black rectangle. The specification trades the reference's painted haze for
 * this plus a plain fade to the same colour, which the fog does.
 *
 * It is drawn first and tests depth as `always`, so it paints the frame and
 * everything after it draws over what it covers.
 */

/** Where the glow sits and how far up it reaches, as a share of the frame's height. */
const BAND = { from: 0.3, to: 0.95 };

/** The two ends of the gradient, as the shader reads them. */
const LOW = vec(HORIZON);
const HIGH = vec(SKY);

const Corner = d.struct({ position: d.vec4f, uv: d.vec2f });
const Seen = d.struct({ color: d.vec4f });

export const sky: passes.Drawing<typeof Corner, d.Infer<typeof Seen>> = {
  label: 'sky',
  Vertex: Corner,
  depthStencil: { depthWriteEnabled: false, depthCompare: 'always' },

  at: (vertexIndex: number) => {
    'use gpu';
    const corner = d.u32(vertexIndex);
    const uv = d.vec2f(d.f32((corner & 1) * 2), d.f32((corner >>> 1) * 2));
    return Corner({ position: d.vec4f(uv * 2 - 1, 0, 1), uv });
  },

  pixelOf: (corner) => {
    'use gpu';
    const up = std.smoothstep(BAND.from, BAND.to, corner.uv.y);
    return Seen({ color: d.vec4f(std.mix(LOW, HIGH, up), 1) });
  },

  color: passes.shaded,
  draw(pass) {
    pass.draw(3);
  },
};
