// Measures what each component family costs a Vite app: bundles the built
// `dist/index.js` with Vite's production build (vue external, dependencies
// bundled in), minifies, compresses with brotli (the unit `.size-limit.json`
// reports in), and checks the result against the limits in `family-size.json`.
//
// Usage: node scripts/family-size.mjs [--gzip]
//   --gzip  also print the gzip size of each family
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = resolve(root, 'dist/index.js')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const families = JSON.parse(readFileSync(resolve(root, 'family-size.json'), 'utf8'))
const showGzip = process.argv.includes('--gzip')
const ENTRY = 'virtual:family-size-entry'
const WHOLE_KB = /^(\d+)\s*kB$/i

if (!existsSync(dist)) {
  console.error(`Missing ${dist}. Run \`pnpm --filter reka-ui build\` first.`)
  process.exit(1)
}

// Users install the peer dependencies themselves; everything else ships with
// the library and counts towards its size.
const peers = Object.keys(pkg.peerDependencies ?? {})
const isExternal = id => peers.some(peer => id === peer || id.startsWith(`${peer}/`)) || id.startsWith('@vue/')

function parseLimit(limit) {
  const match = WHOLE_KB.exec(limit)
  if (!match)
    throw new Error(`Limit "${limit}" must be whole kB, e.g. "12 kB"`)
  return Number(match[1]) * 1000
}

function entryCode(imports) {
  if (imports.trim() === '*')
    return `import * as all from ${JSON.stringify(dist)}\nglobalThis.__keep = [all]`
  const names = imports.replace(/[{}]/g, '').split(',').map(name => name.trim()).filter(Boolean)
  return `import { ${names.join(', ')} } from ${JSON.stringify(dist)}\nglobalThis.__keep = [${names.join(', ')}]`
}

async function bundle(imports) {
  const result = await build({
    configFile: false,
    root,
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
    plugins: [{
      name: 'family-size-entry',
      resolveId: id => id === ENTRY ? ENTRY : undefined,
      load: id => id === ENTRY ? entryCode(imports) : undefined,
    }],
    // An app build, not library mode: library mode keeps whitespace in ES
    // output, which no app ships.
    build: {
      write: false,
      minify: true,
      modulePreload: false,
      rolldownOptions: {
        input: ENTRY,
        external: isExternal,
        output: { comments: false },
      },
    },
  })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((output) => {
    if (!('output' in output))
      throw new Error('Expected a bundle output')
    return output.output
  })
  return outputs.filter(output => output.type === 'chunk').map(output => output.code).join('\n')
}

const failures = []
const rows = []
for (const family of families) {
  const code = await bundle(family.import)
  const brotli = brotliCompressSync(code).length
  const limit = parseLimit(family.limit)
  const row = { name: family.name, brotli, limit: family.limit }
  if (showGzip)
    row.gzip = gzipSync(code, { level: 9 }).length
  rows.push(row)
  if (brotli === 0)
    failures.push(`${family.name}: measured 0 B, the imports were dropped`)
  else if (brotli > limit)
    failures.push(`${family.name}: ${brotli} B brotlied exceeds the ${family.limit} limit`)
}

const width = Math.max(...rows.map(row => row.name.length))
process.stdout.write(`${'Family'.padEnd(width)} | brotli B |  limit${showGzip ? ' | gzip B' : ''}\n`)
for (const row of rows)
  process.stdout.write(`${row.name.padEnd(width)} | ${String(row.brotli).padStart(8)} | ${row.limit.padStart(6)}${showGzip ? ` | ${String(row.gzip).padStart(6)}` : ''}\n`)

if (failures.length) {
  console.error(`\nPer-family size check failed:\n${failures.map(f => `  - ${f}`).join('\n')}`)
  console.error('Raise a limit only for intended growth: measured size rounded up to whole kB, plus 1 kB.')
  process.exit(1)
}
