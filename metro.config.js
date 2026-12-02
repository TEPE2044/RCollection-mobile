const { getDefaultConfig } = require('expo/metro-config');
// nativewind 4.2.x 的 metro 集成在 nativewind/metro 子包（4.0 时代的 expo-metro-config 路径已移除）
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: './global.css' });
