/** @type {import('tailwindcss').Config} */
const colorKeys = [
  'crust',
  'mantle',
  'base',
  'surface0',
  'surface1',
  'overlay',
  'text',
  'subtext',
  'accent',
  'accent2',
  'red',
  'green',
  'yellow',
  'blue',
  'magenta',
  'cyan',
  'orange',
];

const thColors = Object.fromEntries(
  colorKeys.map((k) => [k, `rgb(var(--c-${k}) / <alpha-value>)`])
);

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        th: thColors,
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
        sans: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        blink: {
          '0%, 49%': { opacity: '1' },
          '50%, 100%': { opacity: '0' },
        },
        flicker: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.97' },
        },
      },
      animation: {
        'fade-up': 'fadeUp .28s ease-out both',
        cursor: 'blink 1s steps(1) infinite',
        flicker: 'flicker 4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
