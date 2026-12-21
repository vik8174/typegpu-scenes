/**
 * A scene on a React Native canvas.
 *
 * The scene files this hosts are the ones the web build uses, unchanged. The
 * whole React Native side of them is this screen and the worklets in
 * `hosts.ts`.
 */
import { useScene } from '@typegpu/kit/native/react';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { Canvas, useMainDevice } from 'react-native-webgpu';
import { pinch, resize, turn, type scenes } from './hosts.ts';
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
  const [scale, setScale] = useState(1);
  const { canvas, scene, error } = useScene(create, {}, { on: RUNTIME, maxPixelRatio: RATIO });
  const reading = useCanvasReadout(canvas.ref, device);
  const send = scene?.send;

  // The buffer the screen itself asks for, remembered while the scale is 1, so
  // a larger one is a multiple of it rather than of the last one set.
  const screen = useRef<{ width: number; height: number }>(undefined);
  if (scale === 1 && reading && reading.width > 0) {
    screen.current = { width: reading.width, height: reading.height };
  }

  // Drawing more pixels than the screen has is the measurement: the rate that
  // survives is the headroom a 60 Hz panel will not show by itself.
  useEffect(() => {
    const at = screen.current;
    if (!send) return;
    if (scale === 1 || !at) send(resize, 0, 0);
    else send(resize, Math.round(at.width * scale), Math.round(at.height * scale));
  }, [send, scale]);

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
        <Readout reading={reading} scale={scale} onScale={setScale} runtime={RUNTIME} />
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
