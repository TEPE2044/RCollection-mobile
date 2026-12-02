const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/expo-metro-config');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
