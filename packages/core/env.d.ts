/// <reference types="vite/client" />
/// <reference types="vitest/globals" />
/// <reference types="vitest/jsdom" />
/// <reference types="@testing-library/jest-dom/vitest" />
/// <reference types="@vitest/browser-playwright" />
/// <reference types="../../.histoire/node_modules/@histoire/plugin-vue/components" />

import type { AxeMatchers } from 'vitest-axe/matchers'
import 'vitest'

declare global {
  /** Exact package version, injected at build time. */
  const __REKA_UI_VERSION__: string | undefined
  /**
   * `true` only in the `reka-ui/vapor` build, `false` in the main build, absent when `src` is
   * compiled without the define. Read it through a module-local `IS_VAPOR` (see vapor/README.md).
   */
  const __VAPOR__: boolean | undefined
}

declare module 'vitest' {
  export interface Assertion extends AxeMatchers {}
  export interface AsymmetricMatchersContaining extends AxeMatchers {}
}

// Custom browser commands, defined in `vitest.browser.commands.ts`.
declare module 'vitest/browser' {
  interface BrowserCommands {
    wheelAt: (x: number, y: number, deltaY: number) => Promise<void>
    mouseDrag: (fromX: number, fromY: number, toX: number, toY: number, steps?: number, holdMs?: number) => Promise<void>
    setReducedMotion: (value: 'reduce' | 'no-preference') => Promise<void>
    requestGC: () => Promise<void>
    mouseDown: (x: number, y: number) => Promise<void>
    mouseUp: (x: number, y: number, steps?: number) => Promise<void>
  }
}
