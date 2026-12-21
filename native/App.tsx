/**
 * The app shell.
 *
 * Renders the library nook. `ProbeScreen` in this folder answers the plainer
 * question, whether WebGPU comes up at all, and is the first thing to render
 * on a device that shows nothing.
 */
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { library } from './src/hosts.ts';
import { SceneScreen } from './src/SceneScreen.tsx';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#07080f' }}>
      <SceneScreen create={library} />
    </GestureHandlerRootView>
  );
}
