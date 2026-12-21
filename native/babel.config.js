const worklets = {
  // A hosted scene runs on a worklet runtime, where its named imports load again.
  bundleMode: true,
  strictGlobal: true,
  importForwarding: {
    // Packages a worklet imports from, subpaths included.
    moduleNames: [
      'typegpu',
      '@typegpu/noise',
      '@typegpu/color',
      '@typegpu/kit',
    ],
    // The kit's files, and this app's file of scene worklets. A bare `src`
    // would also forward Reanimated's imports and crash its animations.
    relativePaths: ['@typegpu/kit', 'native/src/hosts.ts'],
  },
};

module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { worklets: false, reanimated: false }]],
    plugins: ['unplugin-typegpu/babel', ['react-native-worklets/plugin', worklets]],
  };
};
