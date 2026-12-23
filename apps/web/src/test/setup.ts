import '@testing-library/jest-dom'
import { configure } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach } from 'vitest'

// The first render of a test file loads its modules; with the whole suite running in parallel it may take over the default 1 s
configure({ asyncUtilTimeout: 3000 })

// jsdom has no ResizeObserver, which Radix components (Checkbox) use to measure themselves
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom does not lay out the page, so it has nowhere to scroll to
Element.prototype.scrollIntoView ??= () => {}

// jsdom has no pointer capture, which the Radix Select uses to open
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.releasePointerCapture ??= () => {}

// Sonner keeps the toasts out of React and shows the active ones again to every Toaster that mounts: one test's
// toasts would appear in the next
afterEach(() => toast.dismiss())
