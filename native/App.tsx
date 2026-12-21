/**
 * The app shell: one scene at a time, with a switch between them.
 *
 * The list of scenes comes from the repository's own registry, the same one
 * the web switch reads, so a third scene is a line there and a line in
 * `hosts.ts`. `ProbeScreen` in this folder answers the plainer question,
 * whether WebGPU comes up at all, and is the first thing to render on a device
 * that shows nothing.
 */
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { GPUDeviceProvider } from 'react-native-webgpu';
import { SCENES, sceneOf } from '../src/scenes/index.ts';
import { scenes } from './src/hosts.ts';
import { SceneScreen } from './src/SceneScreen.tsx';

export default function App() {
  const [key, setKey] = useState(SCENES[0]?.key ?? 'library');
  const entry = sceneOf(key);
  const create = scenes[key];

  // A phone can turn its screen, so it turns it to the shape the composition
  // was built for: the nook upright, the horizon across.
  useEffect(() => {
    ScreenOrientation.lockAsync(
      entry.orientation === 'landscape'
        ? ScreenOrientation.OrientationLock.LANDSCAPE
        : ScreenOrientation.OrientationLock.PORTRAIT_UP,
    ).catch((error: unknown) => {
      // A device that refuses to turn still shows the scene, so this is a
      // report, not a failure.
      console.warn('could not turn the screen', error);
    });
  }, [entry.orientation]);

  return (
    // The provider owns the device on the JS thread, so the readout can ask it
    // how much memory the GPU holds; the scenes borrow the same one.
    <GPUDeviceProvider>
      <GestureHandlerRootView style={styles.root}>
        {/* A new key tears the old scene down and starts the new one: a scene
            is chosen when its host is created, not while it runs. */}
        {create ? <SceneScreen key={key} create={create} /> : null}
        {SCENES.length > 1 ? (
          <View style={styles.switcher}>
            {SCENES.map((scene) => (
              <Pressable
                key={scene.key}
                onPress={() => setKey(scene.key)}
                style={[styles.button, scene.key === key && styles.on]}
              >
                <Text style={[styles.label, scene.key === key && styles.labelOn]}>
                  {scene.title}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </GestureHandlerRootView>
    </GPUDeviceProvider>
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
