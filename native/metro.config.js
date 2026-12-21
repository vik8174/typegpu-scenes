const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The scenes live above this app, in the repository's own `src/`. Metro only
// reads what it watches, and the workspace default stops at `native/`. This is
// the line that lets the app import the very same scene files the web uses.
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '..', 'src')];

module.exports = config;
