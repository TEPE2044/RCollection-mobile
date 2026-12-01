module.exports = function (api) {
  api.cache(true);
  return {
    // NativeWind 4：JSX 由 nativewind 编译（className -> style），babel-preset-expo 自带 reanimated 插件
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
