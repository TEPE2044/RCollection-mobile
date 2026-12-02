/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './components/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // 全部映射到 global.css 的设计令牌，明暗主题由令牌自动切换
        background: 'var(--color-background)',
        surface: 'var(--color-surface)',
        chip: 'var(--color-chip)',
        badge: 'var(--color-badge)',
        'badge-strong': 'var(--color-badge-strong)',
        tint: 'var(--color-tint)',
        ink: 'var(--color-ink)',
        muted: 'var(--color-muted)',
        code: 'var(--color-code)',
        line: 'var(--color-line)',
        danger: 'var(--color-danger)',
        'danger-bar': 'var(--color-danger-bar)',
        owned: 'var(--color-owned)',
        unowned: 'var(--color-unowned)',
      },
    },
  },
  plugins: [],
};
