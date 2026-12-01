import { resolve } from 'node:path'
import process from 'node:process'
import vue from '@vitejs/plugin-vue'
import { playwright } from '@vitest/browser-playwright'
import { configDefaults, defineConfig } from 'vitest/config'
import { mouseDown, mouseDrag, mouseUp, requestGC, setReducedMotion, wheelAt } from './vitest.browser.commands'

// Runs `*.browser.test.ts` in a real browser, for behaviour jsdom cannot
// represent: trusted key events, native focus order, form submission and layout.
// Kept apart from `vite.config.ts` so the jsdom suite needs no browser installed.

/** Custom elements used from React: once with React 19, once with React 18. */
const REACT_TESTS = './src/**/*.react.browser.test.ts'
const REACT_DEPS = ['react', 'react-dom', 'react-dom/client', 'react-dom/server.browser']

/**
 * Engines to run in, from `BROWSER_ENGINES` (comma-separated). Chromium alone by
 * default, so the everyday local run stays fast; `test:browser:all` and CI run
 * Firefox and WebKit too, which differ in ways Chromium cannot show (focus events
 * on removal, key defaults, layout).
 */
const ENGINES = ['chromium', 'firefox', 'webkit'] as const
type Engine = typeof ENGINES[number]
const engines = (process.env.BROWSER_ENGINES || 'chromium')
  .split(',')
  .map(name => name.trim())
  .filter(Boolean)
for (const name of engines) {
  if (!ENGINES.includes(name as Engine))
    throw new Error(`BROWSER_ENGINES: unknown engine "${name}", expected one of ${ENGINES.join(', ')}`)
}

export default defineConfig({
  plugins: [vue()],
  define: {
    __VAPOR__: 'false',
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },

  test: {
    globals: true,
    setupFiles: './vitest.browser.setup.ts',
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      // Firefox focuses one frame at a time, so test files running side by side
      // take focus from each other: a window `blur` pauses a toast, and focus
      // can't move into an iframe. Its files run one after another.
      instances: (engines as Engine[]).map(browser => browser === 'firefox' ? { browser, fileParallelism: false } : { browser }),
      screenshotFailures: false,
      commands: { mouseDown, mouseDrag, mouseUp, requestGC, setReducedMotion, wheelAt },
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['./**/*.browser.test.{ts,js}'],
          // The Vapor build has its own suite and config (`vitest.vapor.config.ts`).
          exclude: [...configDefaults.exclude, REACT_TESTS, './vapor/**'],
        },
      },
      {
        extends: true,
        optimizeDeps: { include: REACT_DEPS },
        test: { name: 'react19', include: [REACT_TESTS] },
      },
      {
        extends: true,
        // `react18` / `react-dom18` are npm aliases of React 18. pnpm satisfies
        // `react-dom18`'s `react` peer with the package's own `react` devDependency,
        // which is React 19, so on disk React DOM 18 is linked to React 19. These
        // aliases apply to every import Vite resolves, the ones inside
        // `react-dom18` (and its pre-bundle) included, so its `react` becomes
        // `react18` too and both halves are React 18.
        resolve: {
          alias: [
            { find: /^react$/, replacement: 'react18' },
            { find: /^react-dom(\/.*)?$/, replacement: 'react-dom18$1' },
          ],
        },
        optimizeDeps: { include: REACT_DEPS },
        test: { name: 'react18', include: [REACT_TESTS] },
      },
    ],
  },
})
