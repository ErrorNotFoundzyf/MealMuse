const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tree = directory => new RegExp(`^${path.resolve(directory).split(/[\\/]/).map(escape).join('[\\\\/]')}(?:[\\\\/]|$)`);
const previous = config.resolver.blockList;
// Android builds generate/delete thousands of native files. Watching those files
// can trap Windows' fallback watcher in directory-unregister work and block HTTP.
config.resolver.blockList = [
  ...(Array.isArray(previous) ? previous : previous ? [previous] : []),
  ...['android', 'ios', '../.cache', '../outputs', '../dist', '../.git'].map(dir => tree(path.join(__dirname, dir))),
  /[\\/]node_modules[\\/].+[\\/]android[\\/](?:build|\.cxx)(?:[\\/]|$)/,
];

module.exports = config;
