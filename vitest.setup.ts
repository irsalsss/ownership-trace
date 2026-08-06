import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

/**
 * Runs for the `components` project only — see vitest.config.ts.
 *
 * Testing Library's automatic cleanup only registers itself when Vitest globals
 * are enabled. They are not (the `lib` project has no use for them), so the
 * unmount is wired by hand. Without it every test leaves its tree in the
 * document and `getByRole` starts matching the previous test's markup.
 */
afterEach(() => {
  cleanup()
})

/**
 * jsdom implements neither of these, and both are read during render by code
 * this repo does not own: Radix's Slider measures its track with
 * ResizeObserver, and shadcn's components query `prefers-reduced-motion`.
 * Stubbing them here keeps the stubs out of the individual test files.
 */
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
})
