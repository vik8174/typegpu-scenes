/**
 * Scene worklets.
 *
 * The host runs a scene on its own runtime, so the function it is given has to
 * be a worklet. The `'worklet'` line goes here, on a one-line wrapper, and not
 * inside `createScene`: a wrapper calls `createScene` through a named import,
 * which makes the runtime load the scene file, its shaders and its modules
 * itself. A `'worklet'` inside `createScene` would copy its captured shaders
 * instead, which is slower and loses the module state.
 *
 * Every file this app adds for React Native is in this folder. The scenes are
 * imported, never copied.
 */
import { createScene as libraryScene } from '../../src/scenes/library/scene.ts';

/** The library nook, on the scene's own runtime. */
export const library: typeof libraryScene = (root, surface) => {
  'worklet';
  return libraryScene(root, surface);
};
