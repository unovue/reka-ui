// Medians per family and label, base → head ratios, verdicts, and the markdown table.
import { FAMILIES } from '../src/families.js'

/**
 * The update-time gate is coarse on purpose: all three must hold, so noise on a
 * shared runner cannot fail it, but an update that re-renders a whole list can.
 */
export const UPDATE_GATE = { ratio: 2, floorMs: 5 }

/**
 * DOM nodes, component instances and event listeners per instance are whole numbers and
 * the same on every run of one build, so they are gated exactly: one more of any of them
 * per instance fails. The 0.5 slack only absorbs rounding from nodes shared by every
 * instance (a teleport target, a shared listener).
 */
export const COUNT_GATE = 0.5
const COUNTS = { nodes: 'nodesPerInst', components: 'componentsPerInst', listeners: 'listenersPerInst' }

/**
 * Component updates per action come from the untimed counted pass (src/main.js) and are gated
 * like the counts: more than `UPDATES_GATE` extra updates per action fails. They are exact for
 * almost every family, but an action whose effects straddle a frame can vary by one between
 * runs, so the gate also needs every head sample above every base sample. Families whose
 * counts vary by more (`updatesVary` in src/families.js: Toast) are reported, not gated.
 */
export const UPDATES_GATE = 0.5

// Verdicts that fail the run.
const FAILING = new Set(['regressed', 'more per instance', 'more updates', 'slower update'])

const KEYS = ['heapPerInstKB', 'mountSyncUs', 'mountUs', 'updSyncMs', 'updMs', 'nodesPerInst', 'componentsPerInst', 'listenersPerInst', 'updatesPerAct', 'mountsPerAct', 'qsaPerAct', 'n']

function median(a) {
  const s = a.filter(Number.isFinite).sort((x, y) => x - y)
  if (!s.length)
    return null
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

/** Mount scenario, per family: { [label]: { ok, errors, missing, med: {key: median}, heapSpread } } */
export function summarize(raw) {
  const out = {}
  for (const r of raw.runs.filter(r => r.scenario !== 'collection')) {
    const o = ((out[r.family] ??= {})[r.label] ??= { ok: 0, failed: 0, errors: [], missing: null, v: Object.fromEntries(KEYS.map(k => [k, []])) })
    if (r.missing) {
      o.missing = r.missing
      continue
    }
    if (r.error || !r.metrics) {
      o.failed++
      o.errors.push(r.error ?? 'no metrics')
      continue
    }
    if (r.errors?.length)
      o.errors.push(r.errors[0])
    o.ok++
    for (const k of KEYS) o.v[k].push(r.metrics[k])
  }
  for (const labels of Object.values(out)) {
    for (const o of Object.values(labels)) {
      o.med = Object.fromEntries(KEYS.map(k => [k, median(o.v[k])]))
      const h = o.v.heapPerInstKB.filter(Number.isFinite)
      o.heapMin = h.length ? Math.min(...h) : null
      o.heapMax = h.length ? Math.max(...h) : null
      o.heapSpread = h.length > 1 && o.med.heapPerInstKB ? (o.heapMax - o.heapMin) / o.med.heapPerInstKB : 0
      const u = o.v.updMs.filter(Number.isFinite)
      o.updMin = u.length ? Math.min(...u) : null
      o.updMax = u.length ? Math.max(...u) : null
      const c = o.v.updatesPerAct.filter(Number.isFinite)
      o.updatesMin = c.length ? Math.min(...c) : null
      o.updatesMax = c.length ? Math.max(...c) : null
      o.errors = [...new Set(o.errors)]
      delete o.v
    }
  }
  return out
}

/**
 * Heap is the gate: it is deterministic (run-to-run spread is well under 1%).
 * A family regresses when head/base > 1 + threshold AND head − base > floor KB/inst;
 * the floor keeps tiny families (a few KB/inst) from failing on a single extra object.
 * It must also be clear of the noise: every head sample above every base sample. A few
 * families with live timers (Toast) vary by ~1% between runs, more on a loaded machine.
 * JSHeapUsed also holds compiled code, and a page's code churn inside the measured window
 * (warm-up code freed, new code compiled) is a fixed few KB that differs between builds.
 * So a family that fails on JSHeapUsed is re-measured without compiled code (`confirm`, a
 * summary of `heap=nocode` runs of both builds), and only that delta decides: head − base
 * without code, as a ratio of the base's JSHeapUsed figure, against the same thresholds.
 * DOM nodes, components and listeners per instance are gated exactly (`COUNT_GATE`), and
 * component updates per action almost exactly (`UPDATES_GATE`).
 * Mount times are reported, never gated: shared CI runners are too noisy. Update time
 * is gated only when it clears the noise by far (`UPDATE_GATE`): head/base over the ratio,
 * head − base over the floor, and every head sample above every base sample.
 */
export function compare(summary, { base = 'base', head = 'head', threshold, floor, confirm = {} }) {
  const rows = []
  for (const family of Object.keys(FAMILIES)) {
    const s = summary[family]
    if (!s)
      continue
    const b = s[base]
    const h = s[head]
    const row = { family, ref: !!FAMILIES[family].ref, base: b, head: h }
    const bh = b?.ok ? b.med.heapPerInstKB : null
    const hh = h?.ok ? h.med.heapPerInstKB : null
    row.heapRatio = bh && hh != null ? hh / bh : null
    row.heapDeltaKB = bh != null && hh != null ? hh - bh : null
    const ratio = k => (b?.ok && h?.ok && b.med[k] ? h.med[k] / b.med[k] : null)
    row.mountSyncRatio = ratio('mountSyncUs')
    row.mountRatio = ratio('mountUs')
    row.updRatio = ratio('updMs')
    row.countDelta = Object.fromEntries(Object.entries(COUNTS).map(([name, k]) => {
      const bv = b?.ok ? b.med[k] : null
      const hv = h?.ok ? h.med[k] : null
      return [name, bv != null && hv != null ? hv - bv : null]
    }))
    // Reference rows measure wrapper layers, not a family's own parts: never count-gated.
    const grew = row.ref ? [] : Object.entries(row.countDelta).filter(([, d]) => d > COUNT_GATE)
    const bu = b?.ok ? b.med.updatesPerAct : null
    const hu = h?.ok ? h.med.updatesPerAct : null
    row.updatesDelta = bu != null && hu != null ? hu - bu : null
    // Any failed head sample (a thrown error or a timed-out end state) makes the family an error.
    if (!h?.ok || h.failed)
      row.verdict = h?.missing ? 'missing' : 'error'
    else if (!b?.ok)
      row.verdict = 'new'
    else if (heapGrew(row, b, h, confirm[family], { base, head, threshold, floor }))
      row.verdict = 'regressed'
    else if (grew.length)
      row.verdict = 'more per instance'
    else if (!FAMILIES[family].updatesVary && row.updatesDelta > UPDATES_GATE && h.updatesMin > b.updatesMax)
      row.verdict = 'more updates'
    else if (row.updRatio > UPDATE_GATE.ratio && h.med.updMs - b.med.updMs > UPDATE_GATE.floorMs && h.updMin > b.updMax)
      row.verdict = 'slower update'
    else if (row.heapRatio < 1 - threshold && -row.heapDeltaKB > floor && h.heapMax < b.heapMin)
      row.verdict = 'improved'
    else
      row.verdict = 'same'
    row.fail = FAILING.has(row.verdict) || (row.verdict === 'error' && !!b?.ok && !b.failed)
    rows.push(row)
  }
  return rows
}

// Without a confirmation, the JSHeapUsed figures decide; with one, its code-free delta does.
function heapGrew(row, b, h, c, { base, head, threshold, floor }) {
  if (!(row.heapRatio > 1 + threshold && row.heapDeltaKB > floor && h.heapMin > b.heapMax))
    return false
  const cb = c?.[base]
  const ch = c?.[head]
  // A confirmation with any failed sample can't clear the regression.
  if (!cb?.ok || !ch?.ok || cb.failed || ch.failed)
    return true
  const delta = ch.med.heapPerInstKB - cb.med.heapPerInstKB
  row.heapConfirm = { deltaKB: delta, ratio: 1 + delta / b.med.heapPerInstKB, clear: ch.heapMin > cb.heapMax }
  return row.heapConfirm.ratio > 1 + threshold && delta > floor && row.heapConfirm.clear
}

const f = (x, d = 1) => (x == null ? '–' : x.toFixed(d))
// counts: whole numbers as such, averages with one decimal
const cnt = x => (x == null ? '–' : Number.isInteger(x) ? String(x) : x.toFixed(1))
const r2 = x => (x == null ? '–' : x.toFixed(2))
const VERDICT = { 'regressed': '**regressed**', 'more per instance': '**more per instance**', 'more updates': '**more updates**', 'slower update': '**slower update**', 'improved': 'improved', 'same': '', 'new': 'new (not in base)', 'missing': '**missing export**', 'error': '**error**' }

export function compareTable(rows, { base = 'base', head = 'head' } = {}) {
  const lines = [
    `| Family | N | Heap KB/inst ${base} → ${head} | Heap ratio | Mount µs/inst ${base} → ${head} | Mount ratio | To-paint ratio | Update ms ${base} → ${head} | Update ratio | Updates/act ${base} → ${head} | qSA/act ${base} → ${head} | Verdict |`,
    '|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|---|',
  ]
  const order = [...rows].sort((a, b) => (b.fail - a.fail) || (a.ref - b.ref))
  for (const r of order) {
    const b = r.base?.med ?? {}
    const h = r.head?.med ?? {}
    const notes = [VERDICT[r.verdict]]
    if (!r.ref) {
      for (const [name, d] of Object.entries(r.countDelta ?? {})) {
        if (d > COUNT_GATE)
          notes.push(`${name} +${d.toFixed(1)}/inst`)
      }
    }
    if (r.verdict === 'more updates')
      notes.push(`updates +${r.updatesDelta.toFixed(1)}/act`)
    if (r.heapConfirm)
      notes.push(`without compiled code: ${r.heapConfirm.deltaKB >= 0 ? '+' : ''}${r.heapConfirm.deltaKB.toFixed(2)} KB/inst, ×${r.heapConfirm.ratio.toFixed(3)}`)
    for (const [lab, o] of [[base, r.base], [head, r.head]]) {
      if (o?.errors?.length)
        notes.push(`${lab}: ${o.errors[0].slice(0, 80).replaceAll('|', '\\|')}`)
      if (o?.missing)
        notes.push(`${lab} lacks ${o.missing.join(', ')}`)
    }
    lines.push(`| ${r.ref ? `_${r.family}_ (ref)` : r.family} | ${h.n ?? b.n ?? ''} | ${f(b.heapPerInstKB, 2)} → ${f(h.heapPerInstKB, 2)} | ${r2(r.heapRatio)} | ${f(b.mountSyncUs)} → ${f(h.mountSyncUs)} | ${r2(r.mountSyncRatio)} | ${r2(r.mountRatio)} | ${f(b.updMs, 2)} → ${f(h.updMs, 2)} | ${r2(r.updRatio)} | ${cnt(b.updatesPerAct)} → ${cnt(h.updatesPerAct)} | ${cnt(b.qsaPerAct)} → ${cnt(h.qsaPerAct)} | ${notes.filter(Boolean).join('; ')} |`)
  }
  return lines.join('\n')
}

export function singleTable(summary, label = 'head') {
  const lines = [
    '| Family | N | Heap KB/inst | Mount µs/inst (sync) | Mount µs/inst (to paint) | Update ms | DOM nodes/inst | Components/inst | Updates/act | Mounts/act | qSA/act | Notes |',
    '|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|---|',
  ]
  for (const family of Object.keys(FAMILIES)) {
    const o = summary[family]?.[label]
    if (!o)
      continue
    const m = o.med
    const notes = [...(o.ok ? [] : ['**failed**']), ...(o.missing ? [`missing export ${o.missing.join(', ')}`] : []), ...o.errors.map(e => e.slice(0, 80).replaceAll('|', '\\|'))]
    lines.push(`| ${FAMILIES[family].ref ? `_${family}_ (ref)` : family} | ${m.n ?? ''} | ${f(m.heapPerInstKB, 2)} | ${f(m.mountSyncUs)} | ${f(m.mountUs)} | ${f(m.updMs, 2)} | ${f(m.nodesPerInst, 0)} | ${f(m.componentsPerInst, 0)} | ${cnt(m.updatesPerAct)} | ${cnt(m.mountsPerAct)} | ${cnt(m.qsaPerAct)} | ${notes.join('; ')} |`)
  }
  return lines.join('\n')
}

// --- scenario: collection (opt-in) ------------------------------------------------------------

const CKEYS = ['mountMs', 'heapKB', 'heapOpenKB', 'openMs', 'openPaintMs', 'keyMs', 'typeMs', 'selectMs', 'keyUpdates', 'keyMounts', 'keyQsa', 'typeUpdates', 'typeQsa', 'selectUpdates', 'selectQsa']

/** Collection scenario, per `<Family>@<items>`: { family, items, [label]: { ok, errors, missing, med, top } } */
export function summarizeCollection(raw) {
  const out = {}
  for (const r of raw.runs.filter(r => r.scenario === 'collection')) {
    const id = `${r.family}@${r.items}`
    const row = (out[id] ??= { family: r.family, items: r.items })
    const o = (row[r.label] ??= { ok: 0, failed: 0, errors: [], missing: null, top: null, v: Object.fromEntries(CKEYS.map(k => [k, []])) })
    if (r.missing) {
      o.missing = r.missing
      continue
    }
    if (r.error || !r.metrics) {
      o.failed++
      o.errors.push(r.error ?? 'no metrics')
      continue
    }
    if (r.errors?.length)
      o.errors.push(r.errors[0])
    o.ok++
    const m = r.metrics
    const c = m.counts ?? {}
    const v = { ...m, keyMs: median(m.keyMs), typeMs: median(m.typeMs), keyUpdates: c.key?.updates, keyMounts: c.key?.mounts, keyQsa: c.key?.qsa, typeUpdates: c.type?.updates, typeQsa: c.type?.qsa, selectUpdates: c.select?.updates, selectQsa: c.select?.qsa }
    for (const k of CKEYS) o.v[k].push(v[k])
    o.top ??= { key: c.key?.top, type: c.type?.top, select: c.select?.top }
  }
  for (const row of Object.values(out)) {
    for (const [label, o] of Object.entries(row)) {
      if (label === 'family' || label === 'items')
        continue
      o.med = Object.fromEntries(CKEYS.map(k => [k, median(o.v[k])]))
      o.errors = [...new Set(o.errors)]
      delete o.v
    }
  }
  return out
}

const top = t => (t ? Object.entries(t).map(([k, v]) => `${k} ${cnt(v)}`).join(', ') : '–')

/**
 * One table for one build, or base → head cells when `labels` has two. Informational: the
 * collection scenario never gates (it is opt-in and doesn't run in CI).
 */
export function collectionTable(summary, labels = ['head']) {
  const cols = [['mount ms', 'mountMs', x => f(x)], ['heap KB/item', 'heapKB', x => f(x, 2)], ['open ms', 'openMs', x => f(x)], ['ms/key', 'keyMs', x => f(x, 2)], ['type ms', 'typeMs', x => f(x)], ['select ms', 'selectMs', x => f(x)], ['updates/key', 'keyUpdates', cnt], ['mounts/key', 'keyMounts', cnt], ['qSA/key', 'keyQsa', cnt], ['updates/type', 'typeUpdates', cnt], ['qSA/type', 'typeQsa', cnt], ['updates/select', 'selectUpdates', cnt], ['qSA/select', 'selectQsa', cnt]]
  const arrow = labels.length > 1 ? ` ${labels.join(' → ')}` : ''
  const lines = [
    `| Family | Items | ${cols.map(([name]) => `${name}${arrow}`).join(' | ')} | Notes |`,
    `|---|--:|${cols.map(() => '--:').join('|')}|---|`,
  ]
  for (const row of Object.values(summary)) {
    const cells = cols.map(([, k, fmt]) => labels.map(l => (row[l]?.ok ? fmt(row[l].med[k]) : '–')).join(' → '))
    const notes = labels.flatMap(l => [
      ...(row[l]?.missing ? [`${l} lacks ${row[l].missing.join(', ')}`] : []),
      ...(row[l]?.errors ?? []).map(e => `${labels.length > 1 ? `${l}: ` : ''}${e.slice(0, 80).replaceAll('|', '\\|')}`),
    ])
    lines.push(`| ${row.family} | ${row.items} | ${cells.join(' | ')} | ${notes.join('; ')} |`)
  }
  return lines.join('\n')
}

/** Which components updated (top 4 per action, first counted run of `label`). */
export function collectionUpdatesTable(summary, label = 'head') {
  const lines = ['| Family | Items | Per key press | Per typed character | Per selection |', '|---|--:|---|---|---|']
  for (const row of Object.values(summary)) {
    const t = row[label]?.top
    lines.push(`| ${row.family} | ${row.items} | ${top(t?.key)} | ${top(t?.type)} | ${top(t?.select)} |`)
  }
  return lines.join('\n')
}
