import type { cameras, Frame, Surface } from '@typegpu/kit';
import type { TgpuRoot } from 'typegpu';
import { createScene as library } from './library/scene.ts';
import { createScene as lighthouse } from './lighthouse/scene.ts';

/**
 * What every scene in this project returns to its host.
 *
 * The host knows only this much about a scene: an orbit camera it can attach
 * controls to, a frame callback and a teardown. Everything else stays inside
 * the scene file, which is what lets the same file run on the web and under
 * React Native.
 */
export interface Scene {
  readonly view: cameras.OrbitCamera;
  /**
   * Multiplies how far back the camera sits, within the scene's own limits.
   *
   * The scene owns this rather than the host, because the fitted distance is
   * recomputed every frame to hold the width of the shot; a host setting
   * `view.goal.distance` itself would be overwritten at once.
   *
   * @param factor - More than 1 steps back, less than 1 moves in.
   */
  zoomBy(factor: number): void;
  frame(frame: Frame): void;
  destroy(): void;
}

/** A scene the host can pick. */
export interface Entry {
  /** The key in the page address, such as `#library`. */
  readonly key: string;
  /** The name shown on the switch. */
  readonly title: string;
  create(root: TgpuRoot, surface: Surface): Promise<Scene>;
}

/**
 * Every scene, in the order the switch shows them.
 *
 * A second scene is a second file beside `library.ts` and one line here.
 * Nothing in the host and nothing in the first scene changes.
 */
export const SCENES: readonly Entry[] = [
  { key: 'library', title: 'Library nook', create: library },
  { key: 'lighthouse', title: 'Lighthouse', create: lighthouse },
];

/**
 * Returns the scene named by `key`.
 *
 * @param key - A key from the page address.
 * @returns The matching scene, or the first one when nothing matches.
 */
export const sceneOf = (key: string): Entry =>
  SCENES.find((entry) => entry.key === key) ?? (SCENES[0] as Entry);
