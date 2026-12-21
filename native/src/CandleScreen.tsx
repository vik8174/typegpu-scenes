/**
 * The library nook on a React Native canvas.
 *
 * The scene file this imports is the one the web build uses, unchanged. The
 * whole React Native side of it is this screen and the worklet in `hosts.ts`.
 */
import { useScene } from '@typegpu/kit/native/react';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Canvas } from 'react-native-webgpu';
import { library } from './hosts.ts';

/**
 * Where the scene runs.
 *
 * `worker` keeps the scene off the JS thread and paces it at display vsync.
 * `js` runs at most 60 Hz, needs no worklet and shows up in the debugger, so it
 * is the honest first step: a failure there is the scene's, not the runtime's.
 */
const RUNTIME = 'worker' as const;

/** How often the readout refreshes, in milliseconds. */
const READ_EVERY = 1000;

/** What the canvas reports about itself. */
interface Readout {
  readonly fps: number;
  readonly presented: number;
  readonly failures: number;
  readonly size: string;
  readonly firstFrame: number | null;
}

export function CandleScreen() {
  const { canvas, scene, error } = useScene(library, {}, { on: RUNTIME });
  const readout = useCanvasReadout(canvas.ref);

  return (
    <View style={styles.screen}>
      <Canvas {...canvas} style={styles.canvas} />
      <View style={styles.hud}>
        <Text style={styles.line}>runtime: {RUNTIME}</Text>
        <Text style={styles.line}>scene: {scene ? 'running' : 'starting'}</Text>
        {readout ? (
          <>
            <Text style={styles.line}>fps: {readout.fps.toFixed(1)}</Text>
            <Text style={styles.line}>presented: {readout.presented}</Text>
            <Text style={styles.line}>failures: {readout.failures}</Text>
            <Text style={styles.line}>buffer: {readout.size}</Text>
            <Text style={styles.line}>
              first frame: {readout.firstFrame === null ? 'none' : `${readout.firstFrame} ms`}
            </Text>
          </>
        ) : (
          <Text style={styles.line}>canvas: no stats yet</Text>
        )}
        {error ? <Text style={styles.failed}>error: {error.message}</Text> : null}
      </View>
    </View>
  );
}

/**
 * Reads the canvas's own counters once a second.
 *
 * The frame rate comes from the native present count, not from a JavaScript
 * counter, so it reports what reached the window rather than what the loop
 * believes it drew.
 *
 * @param ref - The canvas ref that `useScene` provides.
 * @returns The latest readout, or undefined before the first pair of reads.
 */
function useCanvasReadout(ref: React.RefObject<{ getStats(): CanvasStats } | null>) {
  const [readout, setReadout] = useState<Readout>();

  useEffect(() => {
    let before: { at: number; presented: number } | undefined;
    const timer = setInterval(() => {
      const stats = ref.current?.getStats();
      if (!stats) return;
      const at = Date.now();
      const presented = stats.frames?.presented ?? 0;
      const seconds = before ? (at - before.at) / 1000 : 0;
      setReadout({
        fps: before && seconds > 0 ? (presented - before.presented) / seconds : 0,
        presented,
        failures: (stats.frames?.presentFailures ?? 0) + (stats.frames?.acquireFailures ?? 0),
        size: stats.surface
          ? `${stats.surface.pixelWidth} x ${stats.surface.pixelHeight} ${stats.surface.format}`
          : 'none',
        firstFrame: stats.frames?.timeToFirstFrame ?? null,
      });
      before = { at, presented };
    }, READ_EVERY);
    return () => clearInterval(timer);
  }, [ref]);

  return readout;
}

type CanvasStats = import('react-native-webgpu').CanvasStats;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07080f' },
  canvas: { flex: 1 },
  hud: { position: 'absolute', left: 16, bottom: 44 },
  line: { color: '#e8d9b5', fontSize: 13, fontVariant: ['tabular-nums'] },
  failed: { color: '#ff9a7a', fontSize: 13, marginTop: 6 },
});
