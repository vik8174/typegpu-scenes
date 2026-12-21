/**
 * The app shell.
 *
 * Renders the scene screen. `ProbeScreen` in this folder answers the plainer
 * question, whether WebGPU comes up at all, and is the first thing to render on
 * a device that shows nothing.
 */
import { CandleScreen } from './src/CandleScreen.tsx';

export default function App() {
  return <CandleScreen />;
}
