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
        brand: { DEFAULT: token('brand'), on: token('on-brand') },
        link: token('link'),
        scheduled: token('scheduled'),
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
      },
      fontFamily: {
        sans: ['"Instrument Sans Variable"', 'system-ui', 'sans-serif'],
      },
      // Small, buttons and fields, and surfaces
      borderRadius: { md: '10px', lg: '12px', xl: '16px' },
    },
  },
  plugins: [],
}
