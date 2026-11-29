import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#533afd',
        'primary-deep': '#4434d4',
        'primary-press': '#2e2b8c',
        'primary-soft': '#665efd',
        'primary-subdued': '#b9b9f9',
        'brand-dark': '#1c1e54',
        ink: {
          950: '#0d253d',
          900: '#1c1e54',
          800: '#273951',
          700: '#64748d',
          600: '#61718a',
        },
        canvas: '#ffffff',
        'canvas-soft': '#f6f9fc',
        'canvas-cream': '#f5e9d4',
        hairline: '#e3e8ee',
        'hairline-input': '#a8c3de',
        'on-primary': '#ffffff',
        ruby: '#ea2261',
        magenta: '#f96bee',
        lemon: '#9b6829',
        'shadow-blue': '#003770',
        // 金融语义与品牌色分离: 中文红涨绿跌, 英文绿涨红跌
        up: '#0d253d',
        gain: '#d42b3a',
        profit: '#d42b3a',
        loss: '#0e9f76',
        'loss-strong': '#0b7a5c',
        dca: '#0e9f76',
      },
      fontFamily: {
        sans: [
          'var(--font-inter)',
          'SF Pro Display',
          'PingFang SC',
          'Microsoft YaHei',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SFMono-Regular',
          'Consolas',
          'Liberation Mono',
          'monospace',
        ],
      },
      borderRadius: {
        xs: '4px',
        sm: '6px',
        md: '8px',
        lg: '12px',
        xl: '16px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,55,112,0.08)',
        float: '0 8px 24px rgba(0,55,112,0.08), 0 2px 6px rgba(0,55,112,0.04)',
      },
    },
  },
  plugins: [],
} satisfies Config;
