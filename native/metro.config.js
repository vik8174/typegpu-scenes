const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { getBundleModeMetroConfig } = require('react-native-worklets/bundleMode');

const config = getDefaultConfig(__dirname);

// The scenes live above this app, in the repository's own `src/`. Metro only
// reads what it watches, and the workspace default stops at `native/`. This is
// the line that lets the app import the very same scene files the web uses.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '..', 'src')];

// Bundle Mode: the scene's runtime loads the worklet's named imports itself.
module.exports = getBundleModeMetroConfig(config);
