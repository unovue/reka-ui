// In-page driver. The page is loaded as /<label>/?f=<Family>[&n=<instances>] (scenario
// `mount`) or /<label>/?f=<Family>&s=collection&items=<items>; the Playwright runner
// (scripts/run.mjs) calls window.__bench.run() and gets the metrics back.
//
// Scenario `mount` (every family): an untimed warm-up (min(n, 50) instances + 2 updates, then
// unmount), then the measured pass:
//   heap per instance: GC'd JS heap after mount minus before mount, divided by n
//   mountSync:         app.mount() alone, per instance
//   mount:             app.mount() + nextTick + double rAF (to paint), per instance
//   DOM nodes / components / listeners per instance
//   update:            one representative action on K instances spread over the list,
//                      timed until the expected DOM state + double rAF (median of K)
// then an untimed counted pass (families with an action): mount min(n, COUNTED_N) instances
// with the counters installed and run the action on COUNTED_ACTS of them:
//   updates / mounts / querySelectorAll calls per action
//
// Scenario `collection` (families in ./collection.js): see collectionScenario().
import { missingExports } from 'virtual:bench-imports'
import { createApp, h, nextTick, version } from 'vue'
import { COLLECTIONS, layout, task, until } from './collection.js'
import { $, $$, doubleRaf, FAMILIES, key, waitFor } from './families.js'

const fixtures = import.meta.glob('./fixtures/*.vue', { eager: true })
// Loaded only by the collection scenario, so the mount scenario's page is unchanged.
const collectionFixtures = import.meta.glob('./collection/*.vue')
const COUNTED_ACTS = 5
// Instances mounted in the counted pass. Enough that an action re-rendering every sibling
// shows (+49 updates), few enough that the pass stays a small part of the run.
const COUNTED_N = 50
const heap = (withCode = false) => (window.__heap ? window.__heap(withCode) : Promise.resolve(null))
const NO_CODE = new URLSearchParams(location.search).get('heap') === 'nocode'
const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]

// Vue component instances in the vnode tree under `vnode`.
function countComponents(vnode) {
  let n = 0
  const stack = [vnode]
  while (stack.length) {
    const v = stack.pop()
    if (!v || typeof v !== 'object')
      continue
    if (v.component) {
      n++
      stack.push(v.component.subTree)
    }
    else if (v.suspense) {
      stack.push(v.suspense.activeBranch)
    }
    if (Array.isArray(v.children))
      stack.push(...v.children)
    else if (Array.isArray(v.dynamicChildren) && !v.component && !v.children)
      stack.push(...v.dynamicChildren)
  }
  return n
}
function countNodes(root) {
  let all = 0
  let el = 0
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ALL)
  while (w.nextNode()) {
    all++
    if (w.currentNode.nodeType === 1)
      el++
  }
  return { all, el }
}
function changed(inst) {
  const before = inst.innerHTML
  return () => inst.innerHTML !== before
}

async function pass(family, n, m) {
  const spec = FAMILIES[family]
  const Comp = fixtures[`./fixtures/${family}.vue`].default
  const host = $('#app')
  const nodesBefore = countNodes(document.body)
  const heapBefore = await heap(!!m && NO_CODE)
  const app = createApp({ render: () => h(Comp, { n }) })
  const t0 = performance.now()
  app.mount(host)
  const t1 = performance.now()
  await nextTick()
  await doubleRaf()
  const t2 = performance.now()
  const heapAfter = await heap(!!m && NO_CODE)
  const nodesAfter = countNodes(document.body)
  const insts = $$('.ci', host)
  if (insts.length !== n)
    throw new Error(`expected ${n} instances, found ${insts.length}`)
  if (m) {
    m.n = n
    m.mountSyncUs = (t1 - t0) * 1000 / n
    m.mountUs = (t2 - t0) * 1000 / n
    if (heapBefore && heapAfter) {
      // With heap=nocode, compiled code is left out: warm-up code that V8 frees, or new code it
      // compiles, inside the measured window is a fixed per-page cost, not a per-instance one.
      const code = NO_CODE ? heapAfter.code - heapBefore.code : 0
      m.heapPerInstKB = (heapAfter.jsHeapUsed - heapBefore.jsHeapUsed - code) / n / 1024
      m.listenersPerInst = (heapAfter.listeners - heapBefore.listeners) / n
    }
    // all nodes added under <body> (incl. teleports), minus the .ci wrapper element
    m.nodesPerInst = (nodesAfter.all - nodesBefore.all) / n - 1
    m.elementsPerInst = (nodesAfter.el - nodesBefore.el) / n - 1
    m.componentsPerInst = (countComponents(app._container._vnode) - 1) / n
  }
  if (spec.act) {
    const K = m ? 10 : 2
    const sync = []
    const full = []
    for (let k = 0; k < K; k++) {
      const inst = insts[Math.floor((k + 0.5) * insts.length / K)]
      const done = spec.done ? () => spec.done(inst) : changed(inst)
      const a = performance.now()
      await spec.act(inst)
      await nextTick()
      const b = performance.now()
      await waitFor(done, `${family} update #${k}`)
      await doubleRaf()
      const d = performance.now()
      sync.push(b - a)
      full.push(d - a)
      if (spec.reset)
        await spec.reset(inst)
      await doubleRaf()
    }
    if (m) {
      m.updSyncMs = median(sync)
      m.updMs = median(full)
    }
  }
  app.unmount()
  await nextTick()
  await doubleRaf()
}

// Counters for the untimed passes. Component updates and mounts come from a global mixin (it
// changes mount cost, so it is never installed in a timed pass); querySelectorAll calls from
// a patched prototype (the driver's own queries use the originals, see $$ in families.js).
function installCounters(app) {
  const c = { updates: {}, mounts: 0, qsa: 0 }
  app.mixin({
    beforeMount() {
      c.mounts++
    },
    beforeUpdate() {
      const name = this.$options.__name ?? this.$options.name ?? 'Anonymous'
      c.updates[name] = (c.updates[name] ?? 0) + 1
    },
  })
  const restore = [Element.prototype, Document.prototype].map((proto) => {
    const original = proto.querySelectorAll
    proto.querySelectorAll = function (...args) {
      c.qsa++
      return original.apply(this, args)
    }
    return () => (proto.querySelectorAll = original)
  })
  return {
    // counts since the last call, divided by `per`
    take(per = 1) {
      const updates = Object.values(c.updates).reduce((a, b) => a + b, 0)
      const top = Object.fromEntries(Object.entries(c.updates).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [k, v / per]))
      const out = { updates: updates / per, mounts: c.mounts / per, qsa: c.qsa / per, top }
      c.updates = {}
      c.mounts = 0
      c.qsa = 0
      return out
    },
    restore: () => restore.forEach(fn => fn()),
  }
}

// The untimed counted pass of the mount scenario: what one action costs in component updates,
// component mounts and querySelectorAll calls. Counted from the action until its end state
// plus a double rAF (so updates scheduled for the next frames are in); the reset is not counted.
async function countPass(family, n, m) {
  const spec = FAMILIES[family]
  const Comp = fixtures[`./fixtures/${family}.vue`].default
  const app = createApp({ render: () => h(Comp, { n }) })
  const counters = installCounters(app)
  try {
    app.mount($('#app'))
    await nextTick()
    await doubleRaf()
    const insts = $$('.ci', $('#app'))
    const sum = { updates: 0, mounts: 0, qsa: 0 }
    for (let k = 0; k < COUNTED_ACTS; k++) {
      const inst = insts[Math.floor((k + 0.5) * insts.length / COUNTED_ACTS)]
      const done = spec.done ? () => spec.done(inst) : changed(inst)
      counters.take()
      await spec.act(inst)
      await waitFor(done, `${family} counted update #${k}`)
      await doubleRaf()
      const c = counters.take()
      for (const key of Object.keys(sum)) sum[key] += c[key]
      if (spec.reset)
        await spec.reset(inst)
      await doubleRaf()
    }
    m.updatesPerAct = sum.updates / COUNTED_ACTS
    m.mountsPerAct = sum.mounts / COUNTED_ACTS
    m.qsaPerAct = sum.qsa / COUNTED_ACTS
  }
  finally {
    counters.restore()
    app.unmount()
    await nextTick()
    await doubleRaf()
  }
}

// --- scenario: collection -------------------------------------------------------------------

const BUDGET_MS = 3000
const MIN_SAMPLES = 3
const TYPEAHEAD_RESET_MS = 1100

// One instance with `items` items:
//   mountMs, heapKB (per item, after mount), heapOpenKB (per item, once open), openMs /
//   openPaintMs (popups), keyMs (each of up to `presses` presses of the navigation key),
//   typeMs (one typeahead / filter character), selectMs
// With `count`, the counters are installed instead (untimed, no heap) and the result is the
// component updates, mounts and querySelectorAll calls per key press, typed character and selection.
async function flow(family, items, { presses, types, count = false }) {
  const spec = COLLECTIONS[family]
  const Comp = (await collectionFixtures[`./collection/${family}.vue`]()).default
  const host = $('#app')
  const h0 = count ? null : await heap()
  const m = { app: createApp({ render: () => h(Comp, { items }) }) }
  const counters = count ? installCounters(m.app) : null
  const out = { keyMs: [], typeMs: [] }
  const counts = {}
  try {
    const t0 = performance.now()
    m.app.mount(host)
    await nextTick()
    layout()
    out.mountMs = performance.now() - t0
    await doubleRaf()
    const root = $('.ci', host)
    if (h0)
      out.heapKB = ((await heap()).jsHeapUsed - h0.jsHeapUsed) / items / 1024
    counters?.take()

    if (spec.open) {
      const a = performance.now()
      await spec.open(root)
      await until(() => spec.opened(root), `${family} open`)
      layout()
      out.openMs = performance.now() - a
      await doubleRaf()
      out.openPaintMs = performance.now() - a
      if (h0)
        out.heapOpenKB = ((await heap()).jsHeapUsed - h0.jsHeapUsed) / items / 1024
    }
    // let focus management that runs after open settle
    await doubleRaf()
    await task()
    await spec.focus(root)
    await doubleRaf()
    counters?.take()

    // `presses` key presses, cut short (never below MIN_SAMPLES) once they have taken BUDGET_MS:
    // a list that needs 300 ms per key has made its point after a few.
    // never past the last item: lists that don't loop stop moving there
    const navStart = performance.now()
    for (let p = 0; p < Math.min(presses, items - 1) && (p < MIN_SAMPLES || performance.now() - navStart < BUDGET_MS); p++) {
      const before = spec.marker(root)
      const a = performance.now()
      key(document.activeElement ?? document.body, spec.navKey)
      await until(() => spec.marker(root) !== before, `${family} ${spec.navKey} #${p}`)
      layout()
      out.keyMs.push(performance.now() - a)
    }
    if (counters)
      counts.key = counters.take(out.keyMs.length)

    if (spec.type) {
      // typeahead buffers reset after a second without a key: start from an empty one
      await new Promise(r => setTimeout(r, TYPEAHEAD_RESET_MS))
      const typeStart = performance.now()
      for (let t = 0; t < types && (t < 1 || performance.now() - typeStart < BUDGET_MS); t++) {
        const before = { marker: spec.marker(root), options: $$('[role="option"]').length }
        const a = performance.now()
        await spec.type(root, 'k')
        await until(() => (spec.typed ? spec.typed(root, 'k', before) : spec.marker(root) !== before.marker), `${family} type #${t}`)
        layout()
        out.typeMs.push(performance.now() - a)
        if (counters && t === 0)
          counts.type = counters.take()
        if (spec.untype) {
          await spec.untype(root)
          await until(() => $$('[role="option"]').length === before.options, `${family} untype`)
        }
      }
      counters?.take()
    }

    // an item away from the current highlight, so the selection also moves it
    const k = Math.floor(items / 2) + 1
    const a = performance.now()
    await spec.select(root, k)
    await until(() => spec.selected(root, k), `${family} select`)
    layout()
    out.selectMs = performance.now() - a
    if (counters)
      counts.select = counters.take()
    await doubleRaf()
  }
  finally {
    counters?.restore()
    m.app.unmount()
    m.app = null
    await nextTick()
    await doubleRaf()
  }
  return count ? counts : out
}

// Warm-up at 30 items, the timed flow, then the counted flow (untimed, its own mount).
async function collectionScenario(family, items) {
  await flow(family, 30, { presses: 3, types: 1 })
  const out = await flow(family, items, { presses: 50, types: 5 })
  out.counts = await flow(family, items, { presses: MIN_SAMPLES, types: 1, count: true })
  return out
}

async function run() {
  const params = new URLSearchParams(location.search)
  const family = params.get('f')
  if (params.get('s') === 'collection') {
    if (!COLLECTIONS[family] || !collectionFixtures[`./collection/${family}.vue`])
      throw new Error(`no collection scenario for ${family}`)
    if (missingExports[`collection/${family}`]?.length)
      return { missing: missingExports[`collection/${family}`] }
    return { metrics: await collectionScenario(family, Number(params.get('items'))) }
  }
  if (!FAMILIES[family] || !fixtures[`./fixtures/${family}.vue`])
    throw new Error(`unknown family ${family}`)
  // A fixture that uses an export this build of reka-ui doesn't have (e.g. a family added
  // by the PR, measured against the base) is reported as missing instead of mounting garbage.
  if (missingExports[family]?.length)
    return { missing: missingExports[family] }
  const n = Number(params.get('n') ?? FAMILIES[family].n)
  await pass(family, Math.min(n, 50), null)
  const metrics = {}
  await pass(family, n, metrics)
  // Untimed, after every timed measurement: the counters' mixin changes mount cost.
  if (FAMILIES[family].act)
    await countPass(family, Math.min(n, COUNTED_N), metrics)
  return { metrics }
}

window.__bench = { run, families: Object.keys(FAMILIES), vue: version }
window.__ready = true
