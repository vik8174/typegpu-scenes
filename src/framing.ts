import type { cameras } from '@typegpu/kit';

/**
 * How wide a shot has to be, and the vertical angles allowed to hold it.
 *
 * A frame is held across, not down. A phone held upright is a tall, narrow
 * surface: with a fixed vertical angle it crops the sides, which is where
 * these compositions put their subject.
 */
export interface FrameWidth {
  /** Half the horizontal angle the composition needs, in radians. */
  readonly half: number;
  /** The narrowest vertical angle to use. */
  readonly lowest: number;
  /** The widest vertical angle to use before stepping back instead. */
  readonly highest: number;
}

/** The narrowest screen shape to fit for, past which the frame stops widening. */
const NARROWEST = 0.25;
/**
 * How much of the width the angle cannot hold is taken back by stepping away.
 *
 * Not all of it. Holding the whole width on a phone pushes the camera so far
 * that the subject turns small and the frame fills with black above and below
 * it, because a tall frame that is wide enough across is very tall indeed.
 * Taking back about half keeps the subject whole with a margin, which is what
 * the crop was costing.
 */
const RECOVER = 0.45;
/** How far back the camera may step, as a multiple of the shot's own distance. */
const FURTHEST = 1.35;

/**
 * Holds the width of the shot on this shape of screen.
 *
 * Widening the angle alone cannot do it. A phone upright asks for about 119
 * degrees down the frame, and past roughly 95 the picture bends at the edges
 * and reads as a fisheye. So the angle opens as far as the shot allows, and
 * the camera steps back for whatever is left, which keeps the same picture
 * rather than a distorted one.
 *
 * On a screen wider than tall nothing steps back: the angle alone already
 * holds the width, so a desktop frame is exactly what it was.
 *
 * @param view - The orbit camera to set, through its goal rather than its pose.
 * @param width - The angles this shot may use.
 * @param distance - How far the camera sits in the shot as composed.
 * @param zoom - What the viewer has pinched to, as a multiple. Default 1.
 */
export function holdWidth(
  view: cameras.OrbitCamera,
  width: FrameWidth,
  distance: number,
  zoom = 1,
) {
  const shape = Math.max(view.aspect, NARROWEST);
  const wanted = 2 * Math.atan(Math.tan(width.half) / shape);
  const fov = Math.min(width.highest, Math.max(width.lowest, wanted));
  view.goal.fov = fov;

  const missing = Math.tan(width.half) / (Math.tan(fov / 2) * shape);
  const back = Math.min(FURTHEST, 1 + Math.max(0, missing - 1) * RECOVER);
  view.goal.distance = distance * back * zoom;
}
