// pnpm bench [--compare <ref>] [--only A,B] [--scenario mount,collection] [--sizes 1000,5000]
//            [--runs N] [--warmup N] [--no-build] [--lib dir] [--threshold 0.03] [--floor 0.2]
//            [--keep-base] [--gate] [--gate-load L] [--gate-wait M] [--out file] [--summary file]
//
// Without --compare: builds packages/core, measures every family, prints a table.
// With --compare <ref>: also checks <ref> out in a temporary git worktree, installs and
// builds it there, then measures both builds interleaved and compares them per family.
// Every run gets its own base worktree and page output directory, so concurrent runs
// (several agents or checkouts comparing against the same ref) never share one.
// Exits 1 when any family's retained heap per instance regresses beyond the threshold; when
// its DOM nodes, components or listeners per instance grow; when its component updates per
// action grow; or when its update time is over 2x base, more than 5 ms slower, and every head
// sample is above every base sample. The collection scenario is opt-in and informational.
/* eslint-disable no-console */
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as sleep } from 'node:timers/promises'
import { parseArgs } from 'node:util'
import { COLLECTION_SIZES, COLLECTIONS } from '../src/collection.js'
import { FAMILIES } from '../src/families.js'
import { BENCH_ROOT, buildPage } from './build.mjs'
import { collectionTable, collectionUpdatesTable, compare, compareTable, COUNT_GATE, singleTable, summarize, summarizeCollection, UPDATE_GATE, UPDATES_GATE } from './report.mjs'
import { loadGate, makeJobs, runBench } from './run.mjs'

const { values: opts } = parseArgs({
  options: {
    'compare': { type: 'string' },
    'only': { type: 'string' },
    'family': { type: 'string' }, // the old `pnpm bench:core` name for --only; drop after one release
    'scenario': { type: 'string', default: 'mount' },
    'sizes': { type: 'string', default: COLLECTION_SIZES.join(',') },
    'lib': { type: 'string' },
    'runs': { type: 'string', default: '3' },
    'warmup': { type: 'string', default: '0' },
    'concurrency': { type: 'string', default: '1' },
    'no-build': { type: 'boolean', default: false },
    'threshold': { type: 'string', default: '0.03' },
    'floor': { type: 'string', default: '0.2' },
    'keep-base': { type: 'boolean', default: false },
    'gate': { type: 'boolean', default: false },
    'gate-load': { type: 'string' },
    'gate-wait': { type: 'string', default: '30' },
    'no-caffeinate': { type: 'boolean', default: false },
    'unlock': { type: 'boolean', default: false },
    'out': { type: 'string' },
    'summary': { type: 'string', default: process.env.GITHUB_STEP_SUMMARY },
    'help': { type: 'boolean', short: 'h' },
  },
})
if (opts.help) {
  console.log(`Usage: pnpm bench [options]

  --compare <ref>   also build <ref> in a temporary worktree and compare (base → this checkout)
  --only A,B        families to run (default: all ${Object.keys(FAMILIES).length}; --family is an alias)
  --scenario a,b    mount (every family: heap, mount, update time, counts, updates and
                    querySelectorAll calls per action; the default, and what CI gates) and/or
                    collection (one instance with --sizes items: ${Object.keys(COLLECTIONS).join(', ')};
                    informational, never gates)
  --sizes a,b       collection sizes (default ${COLLECTION_SIZES.join(',')})
  --runs N          measured samples per family and build (default 3; bench:full uses 10)
  --warmup N        discarded page-level samples per family and build (default 0)
  --concurrency N   families measured in parallel (default 1; heap is unaffected, timings get noisier)
  --no-build        use the existing packages/core/dist instead of rebuilding it
  --lib dir         measure this packages/core directory (its dist/ must be built) instead of
                    this checkout's; implies --no-build
  --threshold X     heap regression ratio that fails the run (default 0.03 = +3%)
  --floor KB        ... and only if heap grew by more than this many KB/inst (default 0.2)
  --keep-base       leave the base worktree in place after the run (its path is printed)
  --gate            wait for a quiet machine: start once the 1-min load average is below ncpu/2,
                    and wait again before each family while it is at or above that
  --gate-load L     like --gate, with your own limit: start below L, then below L + 3 before each
                    family (the run itself adds to the load)
  --gate-wait M     total minutes the gate may wait (default 30); then the run goes on and its
                    timings are marked suspect
  --no-caffeinate   macOS: don't hold a caffeinate assertion for the run (held by default, because
                    timings taken while the machine naps read several times too slow)
  --unlock          remove a head-build lock left by a killed run, then exit (only when no other
                    bench run is in progress in this checkout)
  --out file        raw samples + summary JSON (default packages/bench/dist/results.json);
                    <file>.done is written last, once the run has finished
  --summary file    append the markdown report here (default $GITHUB_STEP_SUMMARY)`)
  process.exit(0)
}

const log = msg => console.log(`[bench] ${msg}`)
const REPO = resolve(BENCH_ROOT, '../..')
const CORE = opts.lib ? resolve(opts.lib) : resolve(REPO, 'packages/core')
if (opts.lib)
  opts['no-build'] = true
// Short temp root, whatever $TMPDIR is: the base worktree lives there, and the builds run with
// TMPDIR pointing at it, because tsx (packages/core postbuild) puts its IPC socket under TMPDIR
// and a Unix socket path over ~104 chars (macOS) fails with EINVAL.
const SHORT_TMP = process.platform === 'win32' ? tmpdir() : '/tmp'
const env = { ...process.env, TMPDIR: SHORT_TMP }
const sh = (cmd, args, cwd, quiet = false) => execFileSync(cmd, args, { cwd, env, stdio: quiet ? ['ignore', 'pipe', 'inherit'] : 'inherit', encoding: 'utf8' })
const git = (...args) => sh('git', args, REPO, true).trim()

opts.only ??= opts.family
const families = opts.only ? opts.only.split(',').map(s => s.trim()) : Object.keys(FAMILIES)
const unknown = families.filter(f => !FAMILIES[f])
if (unknown.length)
  throw new Error(`unknown families: ${unknown.join(', ')} (see src/families.js)`)
const scenarios = opts.scenario.split(',').map(s => s.trim())
const badScenario = scenarios.filter(s => s !== 'mount' && s !== 'collection')
if (badScenario.length)
  throw new Error(`unknown scenario: ${badScenario.join(', ')} (mount, collection)`)
const jobs = makeJobs({ families, scenarios, sizes: opts.sizes.split(',').map(Number), collections: COLLECTIONS })
if (!jobs.length)
  throw new Error(`nothing to run: no family in --only has a ${scenarios.join('/')} scenario`)
const runs = Number(opts.runs)
const warmup = Number(opts.warmup)
const threshold = Number(opts.threshold)
const floor = Number(opts.floor)
const t0 = Date.now()

let baseDir = null
let baseSha = null
let caffeinate = null
// Runs in this checkout share packages/core/dist: building it and bundling the head page from
// it happen under a lock. Once bundled, the page no longer reads packages/core.
//
// The lock is a file holding "<pid> <random token>", created exclusively (written to a temp
// file, then link()ed into place: atomic, fails if the lock exists, never seen half-written).
// While its holder is alive, other runs wait. A lock whose holder died is never reclaimed
// automatically; the run stops and says how to remove it (`pnpm bench --unlock`), which the
// user does deliberately when no other bench is running.
mkdirSync(join(BENCH_ROOT, 'dist'), { recursive: true })
const HEAD_LOCK = join(BENCH_ROOT, 'dist', '.head-build.lock')
if (opts.unlock) {
  rmSync(HEAD_LOCK, { force: true })
  log(`removed ${HEAD_LOCK}`)
  process.exit(0)
}
const myToken = `${process.pid} ${randomBytes(6).toString('hex')}`
let holdsLock = false
function readLock() {
  try {
    return readFileSync(HEAD_LOCK, 'utf8')
  }
  catch (e) {
    if (e.code === 'ENOENT')
      return null
    throw e
  }
}
function isAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  }
  catch (e) {
    return e.code === 'EPERM'
  }
}
function tryLock() {
  const tmp = `${HEAD_LOCK}.${process.pid}.tmp`
  writeFileSync(tmp, myToken)
  try {
    linkSync(tmp, HEAD_LOCK)
    return true
  }
  catch (e) {
    if (e.code !== 'EEXIST')
      throw e
    return false
  }
  finally {
    rmSync(tmp, { force: true })
  }
}
async function lockHeadBuild() {
  let waiting = false
  while (!tryLock()) {
    const token = readLock()
    if (token === null)
      continue // released between our attempt and the read
    const pid = Number(token.split(' ')[0])
    if (!isAlive(pid)) {
      throw new Error([
        `${HEAD_LOCK} is held by pid ${pid}, which is no longer running (a bench run was killed).`,
        'If no other bench run is in progress in this checkout, remove it and retry:',
        '  pnpm bench --unlock',
      ].join('\n'))
    }
    if (!waiting)
      log(`waiting for another bench run (pid ${pid}) to finish building packages/core`)
    waiting = true
    await sleep(1000)
  }
  holdsLock = true
}
function unlockHeadBuild() {
  if (holdsLock && readLock() === myToken)
    rmSync(HEAD_LOCK, { force: true })
  holdsLock = false
}

// This run's page builds; dist/ is shared by every run in this checkout.
const pageRoot = mkdtempSync(join(BENCH_ROOT, 'dist', 'run-'))

let cleaned = false
function cleanup() {
  if (cleaned)
    return
  cleaned = true
  caffeinate?.kill()
  unlockHeadBuild()
  rmSync(pageRoot, { recursive: true, force: true })
  if (!baseDir)
    return
  if (opts['keep-base']) {
    log(`kept base worktree ${baseDir} (remove with: git worktree remove --force ${baseDir})`)
    return
  }
  // Only this run's directory: other runs have their own.
  try {
    git('worktree', 'remove', '--force', baseDir)
  }
  catch {}
  rmSync(baseDir, { recursive: true, force: true })
  try {
    git('worktree', 'prune')
  }
  catch {}
  log('removed base worktree')
}
for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  process.on(sig, () => {
    cleanup()
    process.exit(code)
  })
}
process.on('exit', cleanup)

if (opts.compare) {
  baseSha = git('rev-parse', '--verify', `${opts.compare}^{commit}`)
  // Drop registrations of worktrees whose directories are gone (e.g. a killed run, a cleaned
  // /tmp). Worktrees still being created are locked by git, and live ones still exist, so
  // a concurrent run is never touched.
  git('worktree', 'prune')
  baseDir = mkdtempSync(join(SHORT_TMP, `rkb-${baseSha.slice(0, 7)}-`))
  log(`base ${opts.compare} = ${baseSha.slice(0, 12)}: worktree at ${baseDir}`)
  git('worktree', 'add', '--detach', baseDir, baseSha)
  // --ignore-scripts: the root `prepare` hook installs git hooks, which a worktree doesn't need
  sh('pnpm', ['install', '--frozen-lockfile', '--prefer-offline', '--ignore-scripts'], baseDir)
  sh('pnpm', ['--filter', 'reka-ui', 'build-only'], baseDir)
}

// Timings taken while a Mac sleeps or naps (DarkWake) read several times too slow.
if (process.platform === 'darwin' && !opts['no-caffeinate']) {
  caffeinate = spawn('caffeinate', ['-dimsu', '-w', String(process.pid)], { stdio: 'ignore' })
  caffeinate.on('error', () => (caffeinate = null))
}
// A non-numeric limit would compare false and silently never wait.
function nonNegative(name) {
  const v = Number(opts[name])
  if (!Number.isFinite(v) || v < 0)
    throw new Error(`--${name} must be a non-negative number, got ${JSON.stringify(opts[name])}`)
  return v
}
const gateLoad = opts['gate-load'] != null ? nonNegative('gate-load') : null
const gateWait = nonNegative('gate-wait')
const gate = gateLoad != null || opts.gate
  ? loadGate({ limit: gateLoad ?? cpus().length / 2, busy: gateLoad != null ? gateLoad + 3 : cpus().length / 2, waitMin: gateWait, log })
  : null
const out = opts.out ?? join(BENCH_ROOT, 'dist/results.json')
const done = `${out}.done`
mkdirSync(resolve(out, '..'), { recursive: true })
rmSync(done, { force: true })

// --- this checkout (or --lib): library (build-only: tsdown without the vue-tsc type-check) + page ---
await lockHeadBuild()
if (!opts['no-build']) {
  log('building packages/core')
  sh('pnpm', ['--filter', 'reka-ui', 'build-only'], REPO)
}
if (!existsSync(join(CORE, 'dist/index.js')))
  throw new Error(`${CORE}/dist is missing; ${opts.lib ? 'build it there first' : 'drop --no-build or run `pnpm --filter reka-ui build` first'}`)
log(`building bench page against ${opts.lib ? CORE : 'this checkout'}`)
await buildPage({ lib: CORE, label: 'head', outRoot: pageRoot })
unlockHeadBuild()

const labels = []
if (baseDir) {
  log('building bench page against base')
  await buildPage({ lib: join(baseDir, 'packages/core'), label: 'base', outRoot: pageRoot })
  labels.push('base')
}
labels.push('head')
const tBuilt = Date.now()

// --- run ---
await gate?.start()
const raw = await runBench({ root: pageRoot, labels, jobs, runs, warmup, concurrency: Number(opts.concurrency), gate, log })
const summary = summarize(raw)
const collection = summarizeCollection(raw)
const hasMount = scenarios.includes('mount')
let rows
let confirmRaw = null
if (baseDir && hasMount) {
  rows = compare(summary, { threshold, floor })
  // Confirm a heap regression without compiled code (see compare() in report.mjs): slower
  // (a heap snapshot per measurement), so only for the families that failed on JSHeapUsed.
  const suspects = rows.filter(r => r.verdict === 'regressed').map(r => r.family)
  if (suspects.length) {
    log(`heap grew in ${suspects.join(', ')}: re-measuring without compiled code`)
    confirmRaw = await runBench({ root: pageRoot, labels, jobs: makeJobs({ families: suspects, heap: 'nocode' }), runs, warmup: 0, concurrency: Number(opts.concurrency), gate, log })
    rows = compare(summary, { threshold, floor, confirm: summarize(confirmRaw) })
  }
}
const tRan = Date.now()

// A --lib directory need not be a git checkout (an extracted build, for example).
function libSha() {
  try {
    return execFileSync('git', ['-C', CORE, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  }
  catch {
    return 'unknown'
  }
}
const headSha = opts.lib ? libSha() : git('rev-parse', 'HEAD')
const meta = [
  `Chromium ${raw.chromium}, Vue ${execFileSync('node', ['-p', 'require("vue/package.json").version'], { cwd: BENCH_ROOT, encoding: 'utf8' }).trim()}, production build`,
  `${runs} run(s) per family and build${warmup ? ` (+${warmup} warm-up)` : ''}, medians${opts.concurrency !== '1' ? `, ${opts.concurrency} families in parallel` : ''}`,
  `build ${((tBuilt - t0) / 1000).toFixed(0)}s, run ${((tRan - tBuilt) / 1000).toFixed(0)}s`,
  ...(gate ? [`load gate < ${gate.limit}${gate.busy !== gate.limit ? `, then < ${gate.busy}` : ''}: waited ${gate.waitedMin} min, max ${gate.maxLoad}${gate.exhausted ? ' (**gave up waiting: timings suspect**)' : ''}`] : []),
]
// What failed, and by how much: the number that tripped the gate, not just a ratio.
function why(r) {
  if (r.verdict === 'regressed' && r.heapConfirm)
    return `heap without compiled code ×${r.heapConfirm.ratio.toFixed(3)}, +${r.heapConfirm.deltaKB.toFixed(2)} KB/inst`
  if (r.verdict === 'regressed')
    return `heap ×${r.heapRatio.toFixed(3)}, +${r.heapDeltaKB.toFixed(2)} KB/inst`
  if (r.verdict === 'more per instance')
    return Object.entries(r.countDelta).filter(([, d]) => d > COUNT_GATE).map(([name, d]) => `${name} +${d.toFixed(1)}/inst`).join(', ')
  if (r.verdict === 'more updates')
    return `updates/act ${r.base.med.updatesPerAct} → ${r.head.med.updatesPerAct}`
  if (r.verdict === 'slower update')
    return `update ×${r.updRatio.toFixed(2)}, ${r.base.med.updMs.toFixed(1)} → ${r.head.med.updMs.toFixed(1)} ms`
  if (r.verdict === 'error')
    return r.head?.errors?.[0]?.slice(0, 80) ?? 'no metrics'
  return null
}
const head = opts.lib ? `${CORE} (${headSha.slice(0, 7)})` : `HEAD (${headSha.slice(0, 7)})`
const collectionMd = Object.keys(collection).length
  ? ['', '### Large collections (one instance; informational, never gates)', '', collectionTable(collection, labels), '', `Component updates by component (top 4, ${labels.at(-1)}):`, '', collectionUpdatesTable(collection, labels.at(-1))]
  : []
let md
let failed = []
if (baseDir) {
  rows ??= []
  failed = rows.filter(r => r.fail)
  // A gate that compared nothing must not pass (e.g. every page failed on both builds).
  if (hasMount && !rows.some(r => r.base?.ok && r.head?.ok))
    failed.push({ family: 'all families', verdict: 'nothing comparable' })
  const counts = Object.entries(Object.groupBy(rows, r => r.verdict)).map(([k, v]) => `${v.length} ${k}`).join(', ')
  md = [
    `## Bench: ${opts.compare} (${baseSha.slice(0, 7)}) → ${head}`,
    ...(hasMount
      ? [
          '',
          failed.length
            ? `**${failed.length} famil${failed.length === 1 ? 'y' : 'ies'} failed:** ${failed.map(r => `${r.family} (${[r.verdict, why(r)].filter(Boolean).join(': ')})`).join(', ')}`
            : `No regressions: ${counts}.`,
          '',
          `Gate: retained heap per instance, head/base > ${1 + threshold} **and** +${floor} KB/inst or more **and** every head sample above every base sample; a family that fails is re-measured without compiled code, and that delta decides. DOM nodes, components and listeners per instance: more than +${COUNT_GATE}. Component updates per action: more than +${UPDATES_GATE} **and** every head sample above every base sample. Update time, head/base > ${UPDATE_GATE.ratio} **and** +${UPDATE_GATE.floorMs} ms or more **and** every head sample above every base sample. Mount times are informational (noisy on shared runners). Ratios are head/base.`,
          '',
          compareTable(rows),
        ]
      : []),
    ...collectionMd,
    '',
    `<sub>${meta.join(' · ')}</sub>`,
  ].join('\n')
}
else {
  md = [`## Bench: ${head}`, ...(hasMount ? ['', singleTable(summary)] : []), ...collectionMd, '', `<sub>${meta.join(' · ')}</sub>`].join('\n')
}

console.log(`\n${md}\n`)
// Write then rename: concurrent runs sharing the default path never leave a half-written file
// (the last one to finish wins; pass --out to keep each run's results).
writeFileSync(`${out}.${process.pid}`, JSON.stringify({ base: baseSha, head: headSha, threshold, floor, summary, rows, collection, raw, confirmRaw }, null, 1))
renameSync(`${out}.${process.pid}`, out)
log(`results: ${out}`)
if (opts.summary)
  appendFileSync(opts.summary, `${md}\n`)

cleanup()

const headFailed = !baseDir && (Object.values(summary).some(s => !s.head?.ok || s.head.failed) || Object.values(collection).some(s => !s.head?.ok || s.head.failed))
// Written last: a results file that exists is not proof that the run finished.
writeFileSync(done, `${new Date().toISOString()} ${failed.length || headFailed ? 'failed' : 'ok'}\n`)
process.exit(failed.length || headFailed ? 1 : 0)
