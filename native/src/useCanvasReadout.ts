import { useEffect, useState } from 'react';
import type { CanvasRef } from 'react-native-webgpu';

/** How often the readout refreshes, in milliseconds. */
const READ_EVERY = 1000;

/** What the canvas and the device report about themselves. */
export interface Readout {
  /** Frames the window actually showed, per second. */
  readonly fps: number;
  /** Frames the renderer failed to present or to acquire. */
  readonly failures: number;
  /** The drawing buffer, in pixels. */
  readonly width: number;
  readonly height: number;
  /** Bytes the GPU holds for this device, or undefined where it cannot be read. */
  readonly gpuBytes?: number;
}

/**
 * Reads the canvas's own counters, and the device's memory, once a second.
 *
 * The frame rate comes from the native present count, not from a JavaScript
 * counter, so it reports what reached the window rather than what the loop
 * believes it drew. A rate needs two counts, so nothing is reported until the
 * second read: a rate of zero would otherwise show for a second and read as a
 * stalled scene.
 *
 * @param ref - The canvas ref that `useScene` provides.
 * @param device - The device the scene draws with, for its memory.
 * @returns The latest readout, or undefined before the first pair of reads.
 */
export function useCanvasReadout(
  ref: React.RefObject<CanvasRef | null>,
  device: GPUDevice | null,
) {
  const [readout, setReadout] = useState<Readout>();

  useEffect(() => {
    let before: { at: number; presented: number } | undefined;
    const timer = setInterval(() => {
      const stats = ref.current?.getStats();
      if (!stats) return;
      const at = Date.now();
      const presented = stats.frames?.presented ?? 0;
      const last = before;
      before = { at, presented };
      const seconds = last ? (at - last.at) / 1000 : 0;
      if (!last || seconds <= 0) return;
      setReadout({
        fps: (presented - last.presented) / seconds,
        failures: (stats.frames?.presentFailures ?? 0) + (stats.frames?.acquireFailures ?? 0),
        width: stats.surface?.pixelWidth ?? 0,
        height: stats.surface?.pixelHeight ?? 0,
        gpuBytes: gpuBytesOf(device),
      });
    }, READ_EVERY);
    return () => clearInterval(timer);
  }, [ref, device]);

  return readout;
}

/**
 * Returns the bytes the GPU holds for `device`.
 *
 * @param device - The device, or null before it is ready.
 * @returns The bytes in use, or undefined on a platform that cannot report it.
 */
function gpuBytesOf(device: GPUDevice | null) {
  if (!device || typeof RNWebGPU === 'undefined') return undefined;
  try {
    return RNWebGPU.getGpuMemory(device).used;
  } catch (error) {
    // A device that will not report its memory is not a broken scene, so the
    // readout simply leaves the figure out.
    console.warn('could not read GPU memory', error);
    return undefined;
  }
}
