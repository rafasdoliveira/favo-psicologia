import { vi } from 'vitest'

/** A screen from 1024 px: jsdom has no media queries, and the lists are then in cards, as on a phone. Undone by `vi.unstubAllGlobals()`. */
export function wideScreen() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(min-width: 1024px)',
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
