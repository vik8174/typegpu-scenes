/**
 * The app shell: one scene at a time, with a switch between them.
 *
 * The list of scenes comes from the repository's own registry, the same one
 * the web switch reads, so a third scene is a line there and a line in
 * `hosts.ts`. `ProbeScreen` in this folder answers the plainer question,
 * whether WebGPU comes up at all, and is the first thing to render on a device
 * that shows nothing.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SCENES } from '../src/scenes/index.ts';
import { scenes } from './src/hosts.ts';
import { SceneScreen } from './src/SceneScreen.tsx';

export default function App() {
  const [key, setKey] = useState(SCENES[0]?.key ?? 'library');
  const create = scenes[key];

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* A new key tears the old scene down and starts the new one: a scene
          is chosen when its host is created, not while it runs. */}
      {create ? <SceneScreen key={key} create={create} /> : null}
      {SCENES.length > 1 ? (
        <View style={styles.switcher}>
          {SCENES.map((entry) => (
            <Pressable
              key={entry.key}
              onPress={() => setKey(entry.key)}
              style={[styles.button, entry.key === key && styles.on]}
            >
              <Text style={[styles.label, entry.key === key && styles.labelOn]}>
                {entry.title}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07080f' },
  switcher: {
    position: 'absolute',
    top: 64,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2a2621',
    backgroundColor: '#0d0f16cc',
  },
  on: { borderColor: '#a8936a', backgroundColor: '#1a1710cc' },
  label: { color: '#8a8070', fontSize: 13 },
  labelOn: { color: '#e8d9b5' },
});
