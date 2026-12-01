// Playwright runner: serves <root>/<label>/ and drives each family's page in Chromium.
// Every sample is a fresh browser context (= a fresh renderer and heap). Labels are
// interleaved within each family block, and the order alternates between runs, so slow
// drift on the machine hits every label equally.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { loadavg } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }

function serve(root) {
  const dir = resolve(root)
  const server = createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (p.endsWith('/'))
      p += 'index.html'
    const file = join(dir, p)
    if (!file.startsWith(dir) || !existsSync(file)) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file))
  })
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)))
}

/**
 * Optional load gate. `start()` waits until the 1-min load average is below `limit`; `wait()`,
 * before each job, until it is below `busy` (the run itself adds to the load, so a limit set
 * close to idle needs headroom while it runs). Waits are 30 s steps and share one budget of
 * `waitMin` minutes; once it is spent the run goes on, and `exhausted` marks its timings suspect.
 */
export function loadGate({ limit, busy = limit, waitMin = 30, log }) {
  const state = { limit, busy, waitMin, waitedMin: 0, exhausted: false, maxLoad: 0 }
  async function below(max) {
    while (loadavg()[0] >= max && state.waitedMin < waitMin) {
      log(`load ${loadavg()[0].toFixed(2)} >= ${max}: waiting (${state.waitedMin.toFixed(1)}/${waitMin} min)`)
      await new Promise(r => setTimeout(r, 30_000))
      state.waitedMin += 0.5
    }
    if (loadavg()[0] >= max)
      state.exhausted = true
    state.maxLoad = Math.max(state.maxLoad, Number(loadavg()[0].toFixed(2)))
  }
  state.start = () => below(limit)
  state.wait = () => below(busy)
  return state
}

// Bytes of compiled code (heap snapshot nodes of type `code`: InstructionStream, Code,
// TrustedByteArray, ...). A snapshot takes a few hundred ms, so it is only used to confirm a
// heap regression (`heap=nocode` jobs).
async function codeBytes(cdp) {
  const chunks = []
  const onChunk = e => chunks.push(e.chunk)
  cdp.on('HeapProfiler.addHeapSnapshotChunk', onChunk)
  try {
    await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false, captureNumericValue: false })
  }
  finally {
    cdp.off('HeapProfiler.addHeapSnapshotChunk', onChunk)
  }
  const { snapshot: { meta }, nodes } = JSON.parse(chunks.join(''))
  const width = meta.node_fields.length
  const type = meta.node_fields.indexOf('type')
  const size = meta.node_fields.indexOf('self_size')
  const code = meta.node_types[0].indexOf('code')
  let bytes = 0
  for (let i = 0; i < nodes.length; i += width) {
    if (nodes[i + type] === code)
      bytes += nodes[i + size]
  }
  return bytes
}

/**
 * Mount jobs (one per family) and, for `collection`, one job per family and size.
 * `heap: 'nocode'` measures retained heap without compiled code (slower; see codeBytes).
 */
export function makeJobs({ families, scenarios = ['mount'], sizes = [], collections = {}, heap }) {
  const jobs = []
  if (scenarios.includes('mount'))
    jobs.push(...families.map(family => ({ id: family, family, scenario: 'mount', query: `f=${family}${heap ? `&heap=${heap}` : ''}` })))
  if (scenarios.includes('collection')) {
    for (const family of families.filter(f => collections[f])) {
      for (const items of sizes)
        jobs.push({ id: `${family}@${items}`, family, scenario: 'collection', items, query: `f=${family}&s=collection&items=${items}` })
    }
  }
  return jobs
}

/**
 * @param {object} o
 * @param {string} o.root         directory holding the page builds, one per label
 * @param {string[]} o.labels    labels to compare (built with buildPage into root)
 * @param {ReturnType<typeof makeJobs>} o.jobs
 * @param {number} o.runs        measured samples per label and job
 * @param {number} o.warmup      discarded page-level samples per label and job
 * @param {number} [o.concurrency]  jobs run in parallel (1 = sequential, the quietest timings)
 * @param {ReturnType<typeof loadGate>} [o.gate]  waited on before each job
 * @param {(msg: string) => void} o.log
 */
export async function runBench({ root, labels, jobs, runs, warmup, concurrency = 1, gate, log }) {
  const server = await serve(root)
  const base = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch({
    headless: true,
    // Uncapped frames: without these every rAF wait costs ~16.7 ms and drowns the component work.
    args: ['--disable-frame-rate-limit', '--disable-gpu-vsync', '--run-all-compositor-stages-before-draw', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'],
  })

  async function once(label, job) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', (m) => {
      if (m.type() === 'error')
        errors.push(m.text())
    })
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Performance.enable')
    // `withCode`: also the compiled-code bytes. The snapshot runs a GC of its own (which can
    // flush aged code), so the heap is read after it: both figures from the same heap state.
    await page.exposeFunction('__heap', async (withCode) => {
      await cdp.send('HeapProfiler.collectGarbage')
      await cdp.send('HeapProfiler.collectGarbage')
      const code = withCode ? await codeBytes(cdp) : null
      const { metrics } = await cdp.send('Performance.getMetrics')
      const dom = await cdp.send('Memory.getDOMCounters')
      return { jsHeapUsed: metrics.find(x => x.name === 'JSHeapUsedSize')?.value, nodes: dom.nodes, listeners: dom.jsEventListeners, code }
    })
    let result
    try {
      await page.goto(`${base}/${label}/?${job.query}`)
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 })
      result = await page.evaluate(() => window.__bench.run())
    }
    catch (e) {
      result = { error: String(e).split('\n')[0] }
    }
    result.errors = errors
    await ctx.close()
    return result
  }

  const raw = { chromium: browser.version(), labels, runs: [] }
  log(`chromium ${raw.chromium}; ${jobs.length} job(s) × ${labels.length} build(s) × ${runs} run(s) (+${warmup} warm-up), ${concurrency} at a time`)
  let next = 0
  let finished = 0
  // Each worker takes whole job blocks, so both builds of a job always run back to back.
  // Heap is per page (each context is its own renderer), so concurrency only adds timing noise.
  async function worker() {
    while (next < jobs.length) {
      const job = jobs[next++]
      await gate?.wait()
      const t0 = Date.now()
      for (let i = 0; i < warmup; i++) {
        for (const l of labels)
          await once(l, job)
      }
      for (let i = 0; i < runs; i++) {
        const order = i % 2 ? [...labels].reverse() : labels
        for (const label of order) {
          const r = await once(label, job)
          raw.runs.push({ family: job.family, scenario: job.scenario, items: job.items, label, i, ...r })
          if (r.error || r.errors.length)
            log(`  ${job.id} ${label} #${i}: ${r.error ?? ''} ${r.errors.slice(0, 2).join(' | ')}`)
        }
      }
      log(`[${++finished}/${jobs.length}] ${job.id} ${((Date.now() - t0) / 1000).toFixed(1)}s`)
    }
  }
  try {
    await Promise.all(Array.from({ length: concurrency }, worker))
  }
  finally {
    await browser.close()
    server.close()
  }
  return raw
}
