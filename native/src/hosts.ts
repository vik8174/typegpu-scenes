/**
 * Scene worklets, and the worklets that steer them.
 *
 * The host runs a scene on its own runtime, so the function it is given has to
 * be a worklet. The `'worklet'` line goes here, on one-line wrappers, and not
 * inside `createScene`: a wrapper calls `createScene` through a named import,
 * which makes the runtime load the scene file, its shaders and its modules
 * itself. A `'worklet'` inside `createScene` would copy its captured shaders
 * instead, which is slower and loses the module state.
 *
 * The steering worklets run on that same runtime, sent there by a gesture, so
 * a finger never touches the scene from the JS thread.
 *
 * Every file this app adds for React Native is in this folder. The scenes are
 * imported, never copied.
 */
import type { Stage } from '@typegpu/kit/native/react';
import type { Scene } from '../../src/scenes/index.ts';
import { createScene as libraryScene } from '../../src/scenes/library/scene.ts';
import { createScene as lighthouseScene } from '../../src/scenes/lighthouse/scene.ts';

/** How far a finger turns the view, in radians per point of travel. */
const TURN = 0.005;
/** How far the view may tip up or down from level, in radians. */
const TIP = { lowest: -0.45, highest: 0.7 };

/** The library nook, on the scene's own runtime. */
export const library: typeof libraryScene = (root, surface) => {
  'worklet';
  return libraryScene(root, surface);
};

/** The lighthouse, on the scene's own runtime. */
export const lighthouse: typeof lighthouseScene = (root, surface) => {
  'worklet';
  return lighthouseScene(root, surface);
};

/** The scene worklets, by the key the registry gives each scene. */
export const scenes: Record<string, typeof libraryScene> = { library, lighthouse };

/**
 * Turns the view by a finger's travel.
 *
 * @param dx - How far the finger moved across, in points.
 * @param dy - How far it moved down, in points.
 */
export function turn({ scene }: Stage<Scene>, dx: number, dy: number) {
  'worklet';
  const goal = scene.view.goal;
  goal.yaw -= dx * TURN;
  goal.pitch = Math.min(TIP.highest, Math.max(TIP.lowest, goal.pitch - dy * TURN));
}

/**
 * Steps the camera in or back.
 *
 * @param spread - How much the two fingers spread since the last report.
 *   Above 1 they moved apart, which brings the camera in.
 */
export function pinch({ scene }: Stage<Scene>, spread: number) {
  'worklet';
  if (spread > 0) scene.zoomBy(1 / spread);
}

/**
 * Fixes the drawing buffer, so the scene draws more pixels than the screen has.
 *
 * This is the measurement a 60 Hz panel cannot give by itself. `maxPixelRatio`
 * only caps the density and never raises it above the screen's own, so on a
 * two-times screen asking for three changes nothing. Setting the buffer
 * directly does raise it, and the rate that survives is the headroom.
 *
 * @param width - Buffer width in pixels, or 0 to follow the layout again.
 * @param height - Buffer height in pixels.
 */
export function resize({ surface }: Stage<Scene>, width: number, height: number) {
  'worklet';
  surface.setSize(width > 0 && height > 0 ? { width, height } : undefined);
}
