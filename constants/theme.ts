import { Platform } from 'react-native';

/**
 * 原生 prop 专用色值：RefreshControl / Switch / Ionicons / placeholderTextColor /
 * tabBarStyle 等原生 prop 无法走 NativeWind className，需要真实色值。
 * 页面样式一律走 className + global.css 设计令牌，这里的色值必须与 global.css 保持同步。
 */
const tintColorLight = '#6C4BE8';
const tintColorDark = '#A78BFA';

export const Colors = {
  light: {
    text: '#1A1530',
    background: '#F7F6FC',
    surface: '#FFFFFF',
    tabBarBg: '#FFFFFF',
    tint: tintColorLight,
    icon: '#9A94B8',
    tabIconDefault: '#9A94B8',
    tabIconSelected: tintColorLight,
    owned: '#18a058',
    unowned: '#7a7a7a',
    trackOff: '#88888855',
    danger: '#d9534f',
  },
  dark: {
    text: '#ECEDEE',
    // 修复暗色色系断裂：页底从中性灰黑统一为深紫黑，与卡片、Tab 栏同色相
    background: '#17141F',
    surface: '#1E1B2E',
    tabBarBg: '#17141F',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    owned: '#18a058',
    unowned: '#7a7a7a',
    trackOff: '#88888855',
    danger: '#d9534f',
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
