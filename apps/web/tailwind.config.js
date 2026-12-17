/** A color of index.css, where the portal for parents and patients will be able to change it. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

const primary = { DEFAULT: token('primary'), strong: token('primary-strong'), soft: token('primary-soft') }

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary,
        accent: token('accent'),
        canvas: token('canvas'),
        surface: token('surface'),
        subtle: token('subtle'),
        ink: token('ink'),
        body: token('body'),
        muted: token('muted'),
        line: token('line'),
        field: token('field'),
        danger: { DEFAULT: token('danger'), strong: token('danger-strong'), soft: token('danger-soft') },
        warning: { DEFAULT: token('warning'), soft: token('warning-soft') },
        // Old names, used only by the prototype's admin screens; they leave with them (#78)
        verde: { DEFAULT: primary.DEFAULT, escuro: primary.strong, claro: primary.soft, texto: primary.strong },
      },
      fontFamily: {
        sans: ['"Figtree Variable"', 'system-ui', 'sans-serif'],
      },
      keyframes: {
        'collapsible-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-collapsible-content-height)' },
        },
        'collapsible-up': {
          from: { height: 'var(--radix-collapsible-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'collapsible-down': 'collapsible-down 0.2s ease-out',
        'collapsible-up': 'collapsible-up 0.2s ease-out',
      },
    },
  },
  plugins: [],
}
