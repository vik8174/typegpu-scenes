/**
 * What the scene costs, on screen.
 *
 * The frame rate alone says little on a phone: every panel here runs at 60 Hz,
 * so a scene that could do three times the work still reads 60. The pixel
 * buttons are the measurement that matters. They raise the drawing buffer
 * while the scene runs, so the rate that holds at a higher density is the
 * headroom, in the one unit that is easy to compare.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Readout as Reading } from './useCanvasReadout.ts';

/** The densities the buttons offer, in drawing-buffer pixels per point. */
const RATIOS = [1, 2, 3] as const;

interface ReadoutProps {
  readonly reading: Reading | undefined;
  /** The density now asked for, which the surface caps at the screen's own. */
  readonly ratio: number;
  readonly onRatio: (ratio: number) => void;
  readonly runtime: string;
}

export function Readout({ reading, ratio, onRatio, runtime }: ReadoutProps) {
  return (
    <View style={styles.box}>
      <View style={styles.buttons}>
        {RATIOS.map((option) => (
          <Pressable
            key={option}
            onPress={() => onRatio(option)}
            style={[styles.button, option === ratio && styles.on]}
          >
            <Text style={[styles.label, option === ratio && styles.labelOn]}>×{option}</Text>
          </Pressable>
        ))}
      </View>
      {reading ? (
        <>
          <Text style={styles.line}>
            {runtime} · {reading.fps.toFixed(0)} fps · {reading.width}×{reading.height}
            {` (${(megapixels(reading)).toFixed(1)} Mpx)`}
          </Text>
          <Text style={styles.line}>
            gpu {reading.gpuBytes === undefined ? 'n/a' : `${(reading.gpuBytes / 1e6).toFixed(0)} MB`}
            {reading.failures > 0 ? ` · dropped ${reading.failures}` : ''}
          </Text>
        </>
      ) : (
        <Text style={styles.line}>reading the canvas…</Text>
      )}
    </View>
  );
}

/** Returns the drawing buffer in millions of pixels, the figure to compare. */
const megapixels = (reading: Reading) => (reading.width * reading.height) / 1e6;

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
