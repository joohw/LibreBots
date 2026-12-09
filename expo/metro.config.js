const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Share only platform-neutral source. Keep Expo's React 19 and native modules
// isolated from the Web workspace's React 18 dependency tree.
config.watchFolders = [path.resolve(__dirname, '../packages/shared/src')];
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
