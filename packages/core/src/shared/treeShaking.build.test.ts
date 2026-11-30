// @vitest-environment node
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build, parseAst } from 'vite'
import { describe, expect, it } from 'vitest'
import { FIRST_KEYS, FIRST_LAST_KEYS, LAST_KEYS, SELECTION_KEYS, SUB_OPEN_KEYS } from '@/Menu/utils'
import { ALL_SEGMENT_PARTS, DATE_SEGMENT_PARTS, EDITABLE_SEGMENT_PARTS, NON_EDITABLE_SEGMENT_PARTS, TIME_SEGMENT_PARTS } from './date/parts'

const src = fileURLToPath(new URL('..', import.meta.url))
const ENTRY = 'virtual:tree-shaking-entry'

/**
 * Bundles `imports` (one `import { … } from '…'` line) for production, with
 * every package external, and returns the top-level statements of the
 * library's own modules that nothing in the bundle uses: a bundler keeps them
 * only because it cannot tell that they have no side effects.
 */
async function unusedTopLevelCode(imports: string, names: string[]) {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    resolve: { alias: { '@': src } },
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [vue(), {
      name: 'tree-shaking-entry',
      // `lib.entry` arrives resolved against the root.
      resolveId: id => id.endsWith(ENTRY) ? ENTRY : undefined,
      load: id => id === ENTRY ? `${imports}\nglobalThis.__keep = [${names.join(', ')}]` : undefined,
    }],
    build: {
      write: false,
      minify: false,
      lib: { entry: ENTRY, formats: ['es'], fileName: 'entry' },
      rolldownOptions: {
        external: id => !id.startsWith('.') && !id.startsWith('/') && !id.startsWith('@/') && !id.endsWith(ENTRY),
        output: { comments: false },
      },
    },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const code = outputs
    .flatMap((output) => {
      if (!('output' in output))
        throw new Error('Expected a bundle output')
      return output.output
    })
    .filter(output => output.type === 'chunk')
    .map(output => output.code)
    .join('\n')

  const ast = parseAst(code)
  const uses = new Map<string, number>()
  for (const [name] of code.matchAll(/[\w$]+/g))
    uses.set(name, (uses.get(name) ?? 0) + 1)
  const declared = (statement: (typeof ast.body)[number]): string[] => {
    if (statement.type === 'VariableDeclaration')
      return statement.declarations.flatMap(d => d.id.type === 'Identifier' ? [d.id.name] : [])
    if ((statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration') && statement.id)
      return [statement.id.name]
    return []
  }
  return ast.body.flatMap((statement) => {
    const text = code.slice(statement.start, statement.end)
    if (statement.type === 'ExpressionStatement')
      return [text.split('\n')[0]]
    const names = declared(statement)
    // A name seen once in the whole bundle is only its own declaration.
    return names.length && names.every(name => uses.get(name) === 1) ? [text.split('\n')[0]] : []
  }).filter(line => !line.startsWith('globalThis.__keep'))
}

// A component that imports one helper from a shared module gets that module's
// other top-level values too, unless the bundler can see they are unused and
// free of side effects. These cases are the ones a single-component app hit.
describe('tree-shaking of shared modules', () => {
  it.each([
    ['Collection items without the frozen item attrs', `import { useCollectionItem } from '@/Collection/Collection'`, ['useCollectionItem']],
    ['Select\'s menu focus helper without the menu key tables', `import { focusFirst } from '@/Menu/utils'`, ['focusFirst']],
    ['date segment checks without the derived part lists', `import { isSegmentPart } from '@/shared/date/parts'`, ['isSegmentPart']],
    ['date conversions without the week data tables', `import { isZonedDateTime, toIsoString } from '@/date/temporal'`, ['isZonedDateTime', 'toIsoString']],
    ['hue gradients without the checkerboard layers', `import { getSliderGradientDirection } from '@/shared/color/gradient'`, ['getSliderGradientDirection']],
    // A part imported without its root (or one helper of a module) still keeps its module's
    // singletons and tables unless they are annotated or built on first use.
    ['the scroll lock attribute without the scroll locker', `import { SCROLL_LOCKED_ATTRIBUTE } from '@/shared/useBodyScrollLock'`, ['SCROLL_LOCKED_ATTRIBUTE']],
    ['calendar unit helpers without the date formatter options', `import { isCoarserUnit } from '@/date/units'`, ['isCoarserUnit']],
    ['focus scope helpers without the focus scope stack', `import { arrayRemove } from '@/FocusScope/stack'`, ['arrayRemove']],
    ['the stepper context without the stepper observer', `import { injectStepperRootContext } from '@/Stepper/StepperRoot.vue'`, ['injectStepperRootContext']],
  ])('%s', async (_, imports, names) => {
    expect(await unusedTopLevelCode(imports, names)).toEqual([])
  }, 30_000)
})

describe('lists written out for tree-shaking', () => {
  it('still hold what they were spread from', () => {
    expect(FIRST_LAST_KEYS).toEqual([...FIRST_KEYS, ...LAST_KEYS])
    expect(SUB_OPEN_KEYS).toEqual({ ltr: [...SELECTION_KEYS, 'ArrowRight'], rtl: [...SELECTION_KEYS, 'ArrowLeft'] })
    expect(EDITABLE_SEGMENT_PARTS).toEqual([...DATE_SEGMENT_PARTS, ...TIME_SEGMENT_PARTS])
    expect(ALL_SEGMENT_PARTS).toEqual([...EDITABLE_SEGMENT_PARTS, ...NON_EDITABLE_SEGMENT_PARTS])
  })
})
