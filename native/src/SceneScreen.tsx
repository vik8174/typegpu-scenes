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
import { Canvas, useMainDevice } from 'react-native-webgpu';
import { pinch, turn, type scenes } from './hosts.ts';
import { Readout } from './Readout.tsx';
import { useCanvasReadout } from './useCanvasReadout.ts';

/**
 * Where the scene runs.
 *
 * `worker` keeps the scene off the JS thread and paces it at display vsync.
 * `js` runs at most 60 Hz, needs no worklet and shows up in the debugger, so
 * it is the honest first step when something stops working.
 */
const RUNTIME = 'worker' as const;

/** The drawing density a scene starts at, in buffer pixels per point. */
const RATIO = 2;

interface SceneScreenProps {
  /** The scene worklet to host, from `hosts.ts`. */
  readonly create: (typeof scenes)[string];
  /** Whether to show the readout over the picture. */
  readonly showReadout?: boolean;
}

export function SceneScreen({ create, showReadout = true }: SceneScreenProps) {
  const { device } = useMainDevice();
  const [ratio, setRatio] = useState<number>(RATIO);
  const { canvas, scene, error } = useScene(create, {}, { on: RUNTIME, maxPixelRatio: RATIO });
  const reading = useCanvasReadout(canvas.ref, device);
  const send = scene?.send;

  // Raising the density while the scene runs is the measurement: the rate that
  // holds at more pixels is the headroom a 60 Hz panel will not show.
  useEffect(() => {
    scene?.setMaxPixelRatio(ratio);
  }, [scene, ratio]);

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
      {showReadout ? (
        <Readout reading={reading} ratio={ratio} onRatio={setRatio} runtime={RUNTIME} />
      ) : null}
      {error ? (
        <View style={styles.failed} pointerEvents="none">
          <Text style={styles.failedText}>{error.message}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07080f' },
  canvas: { flex: 1 },
  failed: { position: 'absolute', left: 16, right: 16, top: 140 },
  failedText: { color: '#ff9a7a', fontSize: 12 },
});
