/**
 * Does WebGPU come up at all on this device?
 *
 * No kit and no scene here on purpose. The screen asks the platform three
 * questions and prints the answers, so a failure points at react-native-webgpu
 * alone. It clears the canvas to a known colour to prove a frame reaches the
 * screen.
 */
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Canvas, type CanvasRef } from 'react-native-webgpu';

const CLEAR = { r: 0.04, g: 0.05, b: 0.09, a: 1 };

export function ProbeScreen() {
  const [lines, setLines] = useState<string[]>(['waiting for the canvas']);

  const onCanvas = useCallback((canvas: CanvasRef | null) => {
    if (!canvas) return;
    probe(canvas).then(setLines, (error: unknown) =>
      setLines([`failed: ${error instanceof Error ? error.message : String(error)}`]),
    );
  }, []);

  return (
    <View style={styles.screen}>
      <Canvas ref={onCanvas} style={styles.canvas} />
      <View style={styles.report}>
        {lines.map((line) => (
          <Text key={line} style={styles.line}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Asks for an adapter and a device, then clears the canvas once. */
async function probe(canvas: CanvasRef): Promise<string[]> {
  const said: string[] = [];
  said.push(`navigator.gpu: ${navigator.gpu ? 'present' : 'missing'}`);
  if (!navigator.gpu) return said;

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return [...said, 'adapter: none'];
  const info = adapter.info;
  said.push(`adapter: ${info.vendor || '?'} / ${info.architecture || '?'}`);
  said.push(`backend: ${info.backend ?? '?'} ${info.device || ''}`.trim());

  const device = await adapter.requestDevice();
  said.push(`features: ${device.features.size}`);
  said.push(`sync: ${device.features.has('implicit-device-synchronization') ? 'implicit' : 'none'}`);

  const context = canvas.getContext('webgpu');
  if (!context) return [...said, 'context: none'];
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  said.push(`format: ${format}`);
  const stats = canvas.getStats();
  said.push(
    stats.surface
      ? `buffer: ${stats.surface.pixelWidth} x ${stats.surface.pixelHeight}`
      : 'buffer: none',
  );

  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({
    colorAttachments: [
      {
        view: context.getCurrentTexture().createView(),
        clearValue: CLEAR,
        loadOp: 'clear',
        storeOp: 'store',
      },
    ],
  });
  pass.end();
  device.queue.submit([encoder.finish()]);
  context.present();
  said.push('cleared: one frame submitted');
  return said;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#07080f' },
  canvas: { flex: 1 },
  report: { position: 'absolute', left: 16, right: 16, bottom: 48 },
  line: { color: '#e8d9b5', fontSize: 13, fontVariant: ['tabular-nums'] },
});
