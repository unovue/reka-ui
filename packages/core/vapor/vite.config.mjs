// Builds the experimental `reka-ui/vapor` entry into `dist/vapor/` (run by `pnpm build-only`, after
// tsdown, so the main entries are untouched). ESM only, plus the declaration and CJS stub below.
import { readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { compiler, core, isExternal, rekaVaporPlugins, transformExpectations } from './plugins.mjs'

const { version } = JSON.parse(readFileSync(resolve(core, 'package.json'), 'utf8'))
const DOCS = 'https://reka-ui.com/docs/guides/vapor'
const EXPORT_LIST = /export\s*\{([^}]*)\}/g

/**
 * The components are the v2 SFCs compiled a second time, so their public types are the main entry's.
 * Each runtime export is re-declared from `../index` with an `@experimental` tag; every other type is
 * re-exported type-only, so importing a family the Vapor build lacks fails type-checking.
 */
function declarations() {
  const source = readFileSync(resolve(core, 'vapor/src/index.ts'), 'utf8')
  const names = [...source.matchAll(EXPORT_LIST)].flatMap(m => m[1].split(',').map(s => s.trim()).filter(Boolean))
  const lines = [
    '/**',
    ' * Native Vue Vapor build of reka-ui.',
    ' *',
    ' * @experimental Needs vue >=3.6.0-rc.16 (tested with 3.6.0-rc.16), client-side only (no SSR), and',
    ` * covers a subset of the families. It relies on Vue internals and may break in any Vue 3.6 release. See ${DOCS}`,
    ' * @module',
    ' */',
    `export type * from '../index.js'`,
    '',
    ...names.flatMap(name => [
      `/** @experimental Vapor build of \`${name}\`, see ${DOCS} */`,
      `export declare const ${name}: typeof import('../index.js').${name}`,
    ]),
    '',
  ]
  return { names, code: lines.join('\n') }
}

// As the main build's `pureAnnotationPlugin` (tsdown.config.ts), plus the calls Vapor compiles to at
// module level (`template()` per static template, `defineVaporComponent()` per component), so a
// consumer's bundler drops the families an app doesn't import.
const PURE_PATTERN = /(?<!function\s)(?<=^|[^.\w$])(defineVaporComponent|defineVaporAsyncComponent|template|defineComponent|createContext|createRekaContext|reactive)(\$\d+)?\s*\(/g
const ALREADY_PURE = /\/\*\s*[#@]__PURE__\s*\*\/\s*$/

function pureAnnotations() {
  return {
    name: 'reka-vapor-pure-annotations',
    renderChunk(code, chunk) {
      const s = new compiler.MagicString(code)
      for (const m of code.matchAll(PURE_PATTERN)) {
        if (!ALREADY_PURE.test(code.slice(Math.max(0, m.index - 30), m.index)))
          s.appendLeft(m.index, '/*#__PURE__*/ ')
      }
      // A source map for the inserted text, so the columns after it still map back to the source
      return s.hasChanged() ? { code: s.toString(), map: s.generateMap({ hires: 'boundary', source: chunk.fileName, includeContent: false }) } : null
    },
  }
}

function vaporEntryFiles() {
  return {
    name: 'reka-vapor-entry-files',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'index.d.ts', source: declarations().code })
      // Vapor output is ESM; a `require()` gets a clear error instead of a missing-export one
      this.emitFile({ type: 'asset', fileName: 'index.cjs', source: `throw new Error('reka-ui/vapor is ESM-only: import it instead of require(). See ${DOCS}')\n` })
      // Node (the `node` export condition: SSR, scripts) gets this instead of the build, which would
      // otherwise fail on Vue's server build lacking the Vapor exports before the runtime guard can run
      this.emitFile({ type: 'asset', fileName: 'ssr.cjs', source: `throw new Error('reka-ui/vapor does not support server-side rendering (it needs a DOM). Render it client-only, or import from "reka-ui" for SSR. See ${DOCS}')\n` })
    },
  }
}

// VDOM-only `vue` exports. A Vapor module importing one means a transform missed it (or a module
// needs a Vapor version in MODULE_OVERRIDES): the build fails rather than ship a VDOM path.
const VDOM_ONLY = new Set([
  'h',
  'cloneVNode',
  'createVNode',
  'createElementVNode',
  'createBlock',
  'createElementBlock',
  'openBlock',
  'renderSlot',
  'withCtx',
  'resolveComponent',
  'resolveDynamicComponent',
  'defineAsyncComponent',
  'defineComponent',
  'getCurrentInstance',
  'isVNode',
  'Fragment',
  'Comment',
  'Text',
])

/** Names a module imports (or re-exports) from 'vue', from its AST. */
function vueImports(code) {
  const names = []
  for (const node of compiler.babelParse(code, { sourceType: 'module' }).program.body) {
    if ((node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') && node.source?.value === 'vue') {
      if (node.type === 'ExportAllDeclaration')
        names.push('*')
      for (const s of node.specifiers ?? [])
        names.push(s.type === 'ImportSpecifier' ? (s.imported.name ?? s.imported.value) : s.type === 'ExportSpecifier' ? (s.local.name ?? s.local.value) : '*')
    }
  }
  return names
}

function noVdomImports() {
  return {
    name: 'reka-vapor-no-vdom-imports',
    generateBundle(_, bundle) {
      const found = []
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk')
          continue
        const bad = vueImports(chunk.code).filter(name => VDOM_ONLY.has(name))
        if (bad.length)
          found.push(`  ${chunk.fileName} (from ${chunk.facadeModuleId ? relative(core, chunk.facadeModuleId) : '?'}): ${bad.join(', ')}`)
      }
      if (found.length) {
        this.error([
          '[reka-vapor] dist/vapor would import VDOM-only Vue APIs:',
          ...found,
          'A transform in vapor/plugins.mjs no longer rewrites the source, or the module needs a Vapor version in MODULE_OVERRIDES. See packages/core/vapor/README.md.',
        ].join('\n'))
      }
    },
  }
}

export default {
  root: core,
  configFile: false,
  logLevel: 'warn',
  resolve: { alias: { '@': resolve(core, 'src') } },
  plugins: [...rekaVaporPlugins(), transformExpectations(), noVdomImports(), vaporEntryFiles(), pureAnnotations()],
  // Its own context keys: a page mixing the VDOM and Vapor builds keeps their contexts apart
  // `__VAPOR__` keeps the Vapor-only branches in `src` (see vapor/README.md)
  define: { __REKA_UI_VERSION__: JSON.stringify(`${version}+vapor`), __VAPOR__: 'true' },
  build: {
    outDir: resolve(core, 'dist/vapor'),
    emptyOutDir: true,
    minify: false,
    sourcemap: true,
    lib: { entry: resolve(core, 'vapor/src/index.ts'), formats: ['es'], fileName: () => 'index.js' },
    rollupOptions: {
      external: isExternal,
      // One file per module, as the main build, so `sideEffects: false` lets a bundler drop whole
      // families; a single bundle keeps far more (module-level destructuring, shared composables).
      output: {
        preserveModules: true,
        preserveModulesRoot: core,
        entryFileNames: chunk => chunk.facadeModuleId === resolve(core, 'vapor/src/index.ts') ? 'index.js' : '[name].js',
      },
    },
  },
}
