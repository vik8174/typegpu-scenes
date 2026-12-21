// react-native-webgpu first: it installs navigator.gpu, which every later
// import may touch while it loads.
import 'react-native-webgpu';

import { registerRootComponent } from 'expo';

import App from './App';

registerRootComponent(App);
