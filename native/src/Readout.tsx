/**
 * What the scene costs, on screen.
 *
 * The frame rate alone says nothing on a phone: every panel in reach runs at
 * 60 Hz, so a scene with three times the headroom still reads 60. The buttons
 * raise the drawing buffer above what the screen has, while the scene runs.
 * The rate that survives at more pixels is the headroom, in a unit anybody
 * can compare.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Readout as Reading } from './useCanvasReadout.ts';

/** How much wider and taller than the screen to draw. */
export const SCALES = [1, 1.5, 2] as const;

interface ReadoutProps {
  readonly reading: Reading | undefined;
  /** The linear scale now drawn at, where 1 is the screen's own pixels. */
  readonly scale: number;
  readonly onScale: (scale: number) => void;
  readonly runtime: string;
}

export function Readout({ reading, scale, onScale, runtime }: ReadoutProps) {
  return (
    <View style={styles.box}>
      <View style={styles.buttons}>
        {SCALES.map((option) => (
          <Pressable
            key={option}
            onPress={() => onScale(option)}
            style={[styles.button, option === scale && styles.on]}
          >
            <Text style={[styles.label, option === scale && styles.labelOn]}>
              ×{option} ({(option * option).toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}× px)
            </Text>
          </Pressable>
        ))}
      </View>
      {reading ? (
        <>
          <Text style={styles.line}>
            {runtime} · {reading.fps.toFixed(0)} fps · {reading.width}×{reading.height} (
            {((reading.width * reading.height) / 1e6).toFixed(1)} Mpx)
          </Text>
          <Text style={styles.line}>
            gpu {reading.gpuBytes ? `${(reading.gpuBytes / 1e6).toFixed(0)} MB` : 'not reported'}
            {reading.failures > 0 ? ` · dropped ${reading.failures}` : ''}
          </Text>
        </>
      ) : (
        <Text style={styles.line}>reading the canvas…</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 16, bottom: 16 },
  buttons: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  button: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2a2621',
    backgroundColor: '#0d0f16cc',
  },
  on: { borderColor: '#a8936a', backgroundColor: '#1a1710cc' },
  label: { color: '#8a8070', fontSize: 11 },
  labelOn: { color: '#e8d9b5' },
  line: { color: '#8a8070', fontSize: 11, fontVariant: ['tabular-nums'] },
});
