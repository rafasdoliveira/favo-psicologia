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
  it.each([
    // "surface" is also the white text of the buttons
    ['surface', 'primary'],
    ['surface', 'primary-strong'],
    ['surface', 'danger'],
    ['surface', 'danger-strong'],
    ...['ink', 'body', 'muted', 'primary', 'danger'].flatMap((text) => ['surface', 'canvas', 'subtle'].map((background) => [text, background])),
    ['body', 'primary-soft'],
    ['muted', 'primary-soft'],
    ['primary-strong', 'primary-soft'],
    ['danger', 'danger-soft'],
    ['warning', 'warning-soft'],
    // The icon of a warning toast
    ['warning', 'surface'],
  ])('%s on %s is readable (4.5:1)', (text, background) => {
    // Act
    const ratio = contrast(text, background)

    // Assert
    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['surface', 'canvas'])('the border of a field is visible on %s (3:1)', (background) => {
    // Act
    const ratio = contrast('field', background)

    // Assert
    expect(ratio).toBeGreaterThanOrEqual(3)
  })
})
