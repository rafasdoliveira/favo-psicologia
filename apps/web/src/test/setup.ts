import '@testing-library/jest-dom'
import { configure } from '@testing-library/react'

// The first render of a test file loads its modules; with the whole suite running in parallel it may take over the default 1 s
configure({ asyncUtilTimeout: 3000 })

// jsdom has no ResizeObserver, which Radix components (Checkbox) use to measure themselves
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
