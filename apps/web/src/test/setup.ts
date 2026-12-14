import '@testing-library/jest-dom'

// jsdom has no ResizeObserver, which Radix components (Checkbox) use to measure themselves
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
