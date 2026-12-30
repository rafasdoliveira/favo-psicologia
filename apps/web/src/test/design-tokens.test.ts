import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')
const tokens = new Map([...css.matchAll(/--([a-z-]+): (\d+) (\d+) (\d+);/g)].map(([, name, ...rgb]) => [name, rgb.map(Number)]))

/** Relative luminance of WCAG 2. */
function luminance(name: string) {
  const rgb = tokens.get(name)
  if (!rgb) throw new Error(`No --${name} in index.css`)
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(one: string, other: string) {
  const [light, dark] = [luminance(one), luminance(other)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

describe('design tokens', () => {
  it('SPEC-020 AC-1 · are the ones of the design system, without the honey of before', () => {
    // Act
    const hex = Object.fromEntries([...tokens].map(([name, rgb]) => [name, `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`.toUpperCase()]))

    // Assert
    expect(hex).toEqual({
      brand: '#4A1D3F', 'on-brand': '#FFFFFF', primary: '#C2375F', 'primary-strong': '#9C2448', 'primary-soft': '#F7E3EA',
      link: '#7A2E62', scheduled: '#F3CFDB', canvas: '#FBF3F6', surface: '#FFFFFF', subtle: '#F4EAF0', ink: '#2E1428',
      body: '#4A3044', muted: '#6A4A62', line: '#EFDCE5', field: '#96788C', danger: '#B42318', 'danger-strong': '#8F1B12',
      'danger-soft': '#FEF3F2', warning: '#7A4B0A', 'warning-soft': '#FCEFD2',
    })
  })

  it('SPEC-020 AC-1 · the font is Instrument Sans, served by the app', () => {
    // Act
    const main = readFileSync(resolve(__dirname, '../main.tsx'), 'utf8')
    const config = readFileSync(resolve(__dirname, '../../tailwind.config.js'), 'utf8')

    // Assert
    expect(main).toContain("import '@fontsource-variable/instrument-sans'")
    expect(config).toContain('"Instrument Sans Variable"')
    expect(css).not.toMatch(/https?:/)
  })

  it.each([
    // "surface" is also the white text of the buttons
    ['surface', 'primary'],
    ['surface', 'primary-strong'],
    ['surface', 'danger'],
    ['surface', 'danger-strong'],
    ...['ink', 'body', 'muted', 'link', 'primary-strong', 'danger'].flatMap((text) => ['surface', 'canvas', 'subtle'].map((background) => [text, background])),
    // The open item of the menu of the phone; over "subtle" it is below 4.5:1, so a link there uses "link"
    ['primary', 'surface'],
    ['primary', 'canvas'],
    // The side menu, its open item and what stands out in it
    ['on-brand', 'brand'],
    ['scheduled', 'brand'],
    ['brand', 'surface'],
    ['brand', 'scheduled'],
    ['link', 'primary-soft'],
    ['body', 'primary-soft'],
    ['ink', 'primary-soft'],
    ['muted', 'primary-soft'],
    ['primary-strong', 'primary-soft'],
    ['danger', 'danger-soft'],
    // The highlight and the figures of the start page (SPEC-021)
    ['link', 'scheduled'],
    ['ink', 'scheduled'],
    ['body', 'scheduled'],
    ['ink', 'warning-soft'],
    ['body', 'warning-soft'],
    ['muted', 'warning-soft'],
    ['warning', 'warning-soft'],
    // The icon of a warning toast
    ['warning', 'surface'],
  ])('SPEC-020 AC-2 · %s on %s is readable (4.5:1)', (text, background) => {
    // Act
    const ratio = contrast(text, background)

    // Assert
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['surface', 'canvas'])('SPEC-020 AC-2 · the border of a field is visible on %s (3:1)', (background) => {
    // Act
    const ratio = contrast('field', background)

    // Assert
    expect(ratio).toBeGreaterThanOrEqual(3)
  })
})
