/**
 * A scene on a React Native canvas.
 *
 * The scene files this hosts are the ones the web build uses, unchanged. The
 * whole React Native side of them is this screen and the worklets in
 * `hosts.ts`.
 */
import { useScene } from '@typegpu/kit/native/react';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { Canvas, type CanvasStats } from 'react-native-webgpu';
import { pinch, turn, type scenes } from './hosts.ts';

/**
 * Where the scene runs.
 *
 * `worker` keeps the scene off the JS thread and paces it at display vsync.
 * `js` runs at most 60 Hz, needs no worklet and shows up in the debugger, so
 * it is the honest first step when something stops working.
 */
const RUNTIME = 'worker' as const;

/** How often the readout refreshes, in milliseconds. */
const READ_EVERY = 1000;

interface SceneScreenProps {
  /** The scene worklet to host, from `hosts.ts`. */
  readonly create: (typeof scenes)[string];
  /** Whether to show the frame readout over the picture. */
  readonly showReadout?: boolean;
}

export function SceneScreen({ create, showReadout = true }: SceneScreenProps) {
  const { canvas, scene, error } = useScene(create, {}, { on: RUNTIME });
  const readout = useCanvasReadout(canvas.ref);
  const send = scene?.send;

  // Both gestures run on the UI runtime and post straight to the scene's own
  // runtime, so a finger never waits for the JS thread.
  const drag = usePanGesture({
    onUpdate: (event) => {
      'worklet';
      send?.(turn, event.changeX, event.changeY);
    },
  });
  const spread = usePinchGesture({
    onUpdate: (event) => {
      'worklet';
      send?.(pinch, event.scaleChange);
    },
  });
  const both = useSimultaneousGestures(drag, spread);

  return (
    <View style={styles.screen}>
      <GestureDetector gesture={both}>
        <Canvas {...canvas} style={styles.canvas} />
      </GestureDetector>
      {showReadout && readout ? (
        <View style={styles.hud} pointerEvents="none">
          <Text style={styles.line}>
            {RUNTIME} · {readout.fps.toFixed(0)} fps · {readout.size}
          </Text>
          {readout.failures > 0 ? (
            <Text style={styles.failed}>dropped: {readout.failures}</Text>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <View style={styles.hud} pointerEvents="none">
          <Text style={styles.failed}>{error.message}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** What the canvas reports about itself. */
interface Readout {
  readonly fps: number;
  readonly failures: number;
  readonly size: string;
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
        failures: (stats.frames?.presentFailures ?? 0) + (stats.frames?.acquireFailures ?? 0),
        size: stats.surface ? `${stats.surface.pixelWidth}x${stats.surface.pixelHeight}` : 'no buffer',
      });
      before = { at, presented };
    }, READ_EVERY);
    return () => clearInterval(timer);
  }, [ref]);

  return readout;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07080f' },
  canvas: { flex: 1 },
  hud: { position: 'absolute', left: 16, bottom: 16 },
  line: { color: '#8a8070', fontSize: 11, fontVariant: ['tabular-nums'] },
  failed: { color: '#ff9a7a', fontSize: 12 },
});
