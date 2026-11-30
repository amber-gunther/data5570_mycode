// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */

const config = getDefaultConfig(__dirname);

// Let Metro follow package.json "exports" so @supabase/* dist files resolve.
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
