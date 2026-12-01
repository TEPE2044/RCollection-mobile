/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // 主色：设计稿紫色系（dark 模式提亮）
        grape: '#6C4BE8',
        grapedark: '#A78BFA',
        // 背景：页面底色（dark 深底）
        mist: '#F7F6FC',
        night: '#151718',
        nightsoft: '#17141F',
        // 面板：dark 模式卡片/chip/徽标底
        panel: '#1E1B2E',
        panelhi: '#2A2540',
        // 文字与静音色
        ink: '#1A1530',
        snow: '#ECEDEE',
        paper: '#FFFFFF',
        lilac: '#F0EDFA',
        lilacdeep: '#E4E1F0',
        muted: '#9A94B8',
        muteddark: '#9BA1A6',
        ghost: '#8A85A0',
        ghostdark: '#8F8AA8',
        danger: '#d9534f',
        own: '#18a058',
      },
    },
  },
  plugins: [],
};
