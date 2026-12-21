/**
 * A scene on a React Native canvas.
 *
 * The scene files this hosts are the ones the web build uses, unchanged. The
 * whole React Native side of them is this screen and the worklets in
 * `hosts.ts`.
 */
import { useScene } from '@typegpu/kit/native/react';
import { useState } from 'react';
import { type LayoutChangeEvent, PixelRatio, StyleSheet, Text, View } from 'react-native';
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

/**
 * The density the surface really gets.
 *
 * The cap only lowers the screen's own density and never raises it, so this is
 * what a scene draws at before any scale is asked for.
 */
const DENSITY = Math.min(PixelRatio.get(), RATIO);

interface SceneScreenProps {
  /** The scene worklet to host, from `hosts.ts`. */
  readonly create: (typeof scenes)[string];
  /** Whether to show the readout over the picture. */
  readonly showReadout?: boolean;
}

export function SceneScreen({ create, showReadout = true }: SceneScreenProps) {
  const { device } = useMainDevice();
  const [scale, setScale] = useState(1);
  const [points, setPoints] = useState<{ width: number; height: number }>();

  // Drawing more pixels than the screen has is the measurement: the rate that
  // survives is the headroom a 60 Hz panel will not show by itself.
  //
  // The buffer is a multiple of the layout, never of the readout. The readout
  // samples the very figure this sets, once a second, so reading it back would
  // make each step compound on the last one.
  //
  // `pixelRatio` climbs with the scale so the scene keeps the point size it had
  // at one. Each step then draws the same scene at more pixels, rather than a
  // larger scene at the same density.
  const size =
    scale === 1 || !points
      ? undefined
      : {
          width: Math.round(points.width * DENSITY * scale),
          height: Math.round(points.height * DENSITY * scale),
          pixelRatio: DENSITY * scale,
        };

  const { canvas, scene, error } = useScene(create, {}, { on: RUNTIME, maxPixelRatio: RATIO, size });
  const reading = useCanvasReadout(canvas.ref, device);
  const send = scene?.send;

  // The kit measures the canvas through this handler too, so it keeps its own
  // layout and the scale only ever follows a size the scene already has.
  const onLayout = (event: LayoutChangeEvent) => {
    canvas.onLayout(event);
    const { width, height } = event.nativeEvent.layout;
    setPoints((was) =>
      was && was.width === width && was.height === height ? was : { width, height },
    );
  };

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
        <Canvas {...canvas} onLayout={onLayout} style={styles.canvas} />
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
