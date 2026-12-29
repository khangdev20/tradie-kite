const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const path = require('path');

const reanimatedDir = path.resolve(__dirname, 'node_modules/react-native-reanimated');
const semverDir = path.dirname(
  require.resolve('semver/package.json', { paths: [reanimatedDir] }),
);

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const defaults = getDefaultConfig(__dirname);
const config = {
  transformer: { babelTransformerPath: require.resolve('./scripts/markdown-transformer.cjs') },
  watchFolders: [path.resolve(__dirname, '../packages/ui-native'), path.resolve(__dirname, '../docs/legal')],
  resolver: {
    sourceExts: [...defaults.resolver.sourceExts, 'md'],
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules')],
    disableHierarchicalLookup: true,
    extraNodeModules: {
      semver: semverDir,
    },
  },
};

module.exports = mergeConfig(defaults, config);
