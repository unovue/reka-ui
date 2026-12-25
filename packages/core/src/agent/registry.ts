// The components the bridge knows: reka-ui roots that registered through the
// shared hook while a bridge exists, and the native fields and buttons it finds
// on the page. Each has a ref that stays while it's on the page and comes back
// when the same component returns, like a closed tab's fields.
import type { Adapter, Part, Source } from './adapters'
import type { AgentComponent, ChangeSource, ObservedChange } from './types'
import { effectScope, getCurrentInstance, onBeforeUnmount, unref, watch } from 'vue'
import { agentRegistrar } from '@/shared/useAgentRegistration'
import { adapters, contentMarks, native, withoutHidden } from './adapters'
import { isOffLimits, isSecret, isShown, nameOf, noteAuthorHidden, onConceal, portals, rowOf, sectionsOf, textOf } from './dom'

export interface Entry {
  ref: string
  id: string
  source: Source
  adapter: Adapter
  /** What named it when last seen, `component|label|row|sections`, so a component that comes back keeps its ref. */
  key?: string
  label?: string
  row?: string
  sections?: string[]
  /** Whether an agent has had it on the page. */
  shown?: boolean
  /** Its state the last time an agent could see it, for one that leaves while it can't be checked. */
  seen?: Record<string, unknown>
  secret?: boolean
  offLimits?: boolean
  alive: boolean
  stop?: () => void
}

type Listener = (change: ObservedChange) => void
const listeners = new Set<Listener>()
let acting = 0
let lastInput: { source: ChangeSource, at: number } | undefined
let stopInput: (() => void) | undefined

export const entries = new Map<string, Entry>()
const bySource = new WeakMap<object, Entry>()
const sources = new WeakMap<object, Source>()
const itemSets = new WeakMap<object, Source['items']>()
const radioGroups = new Map<string, Entry>()
let count = 0
let ids = 0

// Refs of components that left, by key, for the same components when they come back.
const retired = new Map<string, string[]>()
/** What components showed when they left, so an agent can check a closed tab without opening it. */
export const offPage = new Map<string, AgentComponent>()
/** The regions each of those was in. */
export const placeOf = new WeakMap<AgentComponent, string[]>()

// Roots another reka-ui component renders for itself, like a combobox's listbox or an accordion item's
// collapsible: they belong to that component, and aren't components of the page.
const HOSTED: Record<string, RegExp> = {
  listbox: /^(?:Combobox|Autocomplete|ColorSwatchPicker)Root$/,
  collapsible: /^AccordionItem$/,
}

function add(source: Source, adapter: Adapter, key: object) {
  const entry: Entry = { ref: `c${++count}`, id: `agent-${++ids}`, source, adapter, alive: true, secret: adapter.secret }
  entries.set(entry.ref, entry)
  bySource.set(key, entry)
  if (listeners.size)
    observe(entry)
  return entry
}

/** A state value as an agent may hear it: a list's value leaves out the chosen items it mustn't see. */
export function scrub(entry: Entry, key: string, value: unknown) {
  return key === 'value' ? withoutHidden(entry.source, value) : value
}

export function stateKeys(entry: Entry, state: Record<string, unknown>) {
  return entry.adapter.keys.filter(key => key in state)
}

export function retire(entry: Entry) {
  if (!entry.alive)
    return
  entry.alive = false
  entry.stop?.()
  if (entries.get(entry.ref) === entry)
    entries.delete(entry.ref)
  // A field that changed type is still on the page. Its new state does not belong to an off-page control.
  const { native, radios, kind } = entry.source
  if ((native?.isConnected && nativeKind(native) !== kind) || radios?.some(radio => radio.isConnected && radio.type !== 'radio'))
    return
  // Marks the app wrote since the last scan count too, so nothing private is kept.
  const elements = markedBy(entry)
  const connected = partsOf(entry).length > 0
  if (isOffLimits(elements))
    entry.offLimits = true
  entry.secret ||= privateBy(entry, elements)
  if (!entry.key || !entry.shown || entry.secret || entry.offLimits)
    return
  // Only what an agent could see as it left is kept: shown then, or, for one already gone from the page
  // whose marks can't be read any more, what it held the last time an agent saw it.
  if (connected ? !elements.some(el => isShown(el as HTMLElement)) : !entry.seen)
    return
  const queue = retired.get(entry.key) ?? []
  queue.push(entry.ref)
  retired.delete(entry.key)
  retired.set(entry.key, queue)
  if (retired.size > 500)
    retired.delete(retired.keys().next().value!)
  // Values and checks are worth keeping. A closed menu's `open: false` isn't.
  let state: Record<string, unknown>
  try {
    state = connected ? entry.adapter.state(entry.source) : entry.seen!
  }
  catch {
    return
  }
  const keys = stateKeys(entry, state).filter(key => key !== 'open')
  if (!keys.length)
    return
  const last: AgentComponent = { ref: entry.ref, component: entry.adapter.component(entry.source), offPage: true, actions: [] }
  if (entry.label)
    last.label = entry.label
  if (entry.row)
    last.row = entry.row
  for (const key of keys)
    last[key] = scrub(entry, key, state[key]) ?? null
  if (entry.sections?.length)
    placeOf.set(last, entry.sections)
  offPage.delete(entry.ref)
  offPage.set(entry.ref, last)
  if (offPage.size > 50)
    offPage.delete(offPage.keys().next().value!)
}

/** The component's parts on the page now. */
export function partsOf(entry: Entry): Part[] {
  try {
    return entry.adapter.parts(entry.source).filter(part => part.el.isConnected)
  }
  catch {
    return []
  }
}

export function anchorOf(parts: Part[]) {
  return (parts.find(part => part.slot === 'trigger' || part.slot === 'root' || part.slot === 'control' || part.slot === 'input' || part.slot === 'list') ?? parts[0])?.el
}

/** The elements of the items registered against the component, for the marks on them. */
function itemElements(entry: Entry): Element[] {
  const { source } = entry
  // A native select's options and a native group's radios are its items too.
  const natives: Element[] = source.native?.localName === 'select' ? [...(source.native as HTMLSelectElement).options] : source.radios ?? []
  const all = [...source.items, ...(source.inner?.items ?? [])]
  return [...natives, ...all.flatMap(({ element }) => {
    const value = unref(element) as { $el?: unknown } | Element | null | undefined
    const node = value instanceof Element ? value : value?.$el
    return node instanceof Element ? [node] : []
  })]
}

/** Private by its own marks, its items' marks, or the marks on its list content. */
function privateBy(entry: Entry, elements: Element[]) {
  return isSecret([...elements, ...itemElements(entry)]) || !!contentMarks(entry.source).secret
}

// A select shows its chosen item's label on its trigger. While that item is hidden or private, or the select is,
// the label is no text to read: not as a neighbour's row, a query's text or a popup's buttons.
onConceal(() => [...entries.values()].flatMap((entry) => {
  const { source } = entry
  if (!entry.alive || source.kind !== 'select' || source.native)
    return []
  try {
    const value = entry.adapter.state(source).value
    if (!entry.secret && !privateBy(entry, []) && JSON.stringify(withoutHidden(source, value)) === JSON.stringify(value))
      return []
  }
  catch {
    return []
  }
  const ctx = source.ctx as { valueElement?: unknown, triggerElement?: unknown }
  const shown = unref(ctx.valueElement) ?? unref(ctx.triggerElement)
  return shown instanceof Element ? [shown] : []
}))

/** An accessible name for the component, from its label, its own element, a title or its trigger. */
export function labelOf(entry: Entry, parts: Part[]) {
  const find = (slot: string) => parts.find(part => part.slot === slot)?.el
  // A private component is named only by what names it, never by what it shows, like a select's chosen item,
  // and neither is a list whose chosen item is one an agent mustn't see.
  let shows = !entry.secret
  try {
    const value = entry.adapter.state(entry.source).value
    if (shows && value !== undefined && JSON.stringify(withoutHidden(entry.source, value)) !== JSON.stringify(value))
      shows = false
  }
  catch {}
  const name = (el: Element | undefined) => (el ? nameOf(el, { content: shows }).slice(0, 80) : '')
  const kind = entry.source.kind
  if (entry.source.radios)
    return name(entry.source.radios[0]?.closest('fieldset, [role=radiogroup]') ?? undefined) || undefined
  if (kind === 'dialog')
    return (entry.secret ? '' : textOf(find('title')).slice(0, 80)) || name(find('trigger')) || name(find('content')) || undefined
  if (kind === 'menu' || kind === 'popover')
    return name(find('trigger')) || name(find('content')) || undefined
  return name(find('input')) || name(find('control')) || name(find('root')) || name(find('list')) || name(find('trigger')) || undefined
}

/** Keeps the component's names current, and the first time it's named gives it the ref it had before it left. */
export function remember(entry: Entry, parts: Part[]) {
  const first = !entry.key
  const elements = parts.map(part => part.el)
  entry.offLimits = isOffLimits(elements)
  // A list whose items sit inside `data-agent-secret` is private too, whatever is around its trigger.
  entry.secret ||= privateBy(entry, elements)
  // Nothing off-limits is named, so a step that names it reads the same as a name that isn't on the page.
  entry.label = entry.offLimits ? undefined : labelOf(entry, parts)
  const anchor = anchorOf(parts)
  entry.row = entry.offLimits ? undefined : rowOf(anchor, elements)
  entry.sections = entry.offLimits ? [] : sectionsOf(anchor, elements)
  entry.key = `${entry.adapter.component(entry.source)}|${entry.label}|${entry.row}|${entry.sections.join('>')}`
  if (!first)
    return
  const queue = retired.get(entry.key)
  if (!queue?.length)
    return
  retired.delete(entry.key)
  // Two that left with the same name can't be told apart when one comes back, so neither ref is reused.
  if (queue.length > 1) {
    queue.forEach(ref => offPage.delete(ref))
    return
  }
  const ref = queue[0]!
  offPage.delete(ref)
  if (entries.has(ref))
    return
  entries.delete(entry.ref)
  entry.ref = ref
  entries.set(ref, entry)
}

const nameOfType = (type: unknown) => (type as { __name?: string, name?: string } | undefined)?.__name ?? (type as { name?: string } | undefined)?.name

// The component being set up, if it's a VDOM one. A Vapor component has none to read, so the bridge
// doesn't see components from \`reka-ui/vapor\` yet, and their calls do nothing.
function vdomInstance() {
  const instance = getCurrentInstance()
  // A Vapor build may stand in an object with only a vnode for it; a VDOM instance has its number and subtree.
  return instance && !(instance as { vapor?: boolean }).vapor && typeof instance.uid === 'number' && 'subTree' in instance ? instance : null
}

function onRoot(kind: string, ctx: unknown, props: unknown, element?: unknown, extra?: unknown) {
  const adapter = adapters[kind]
  const instance = vdomInstance()
  if (kind === 'portal' && instance) {
    // A portal's content is read as inside the place the portal sits, for the marks around it.
    portals.add(instance as never)
    onBeforeUnmount(() => portals.delete(instance as never))
    return
  }
  if (!adapter || !instance || typeof document === 'undefined' || !ctx)
    return
  const parent = instance.parent
  const parentName = nameOfType(parent?.type)
  const source: Source = { kind, ctx, props, element, extra, items: new Set(), parentName, instance }
  itemSets.set(ctx as object, source.items)
  // A root another component renders, a few components up, like a combobox's listbox inside its popper root.
  const hosted = HOSTED[kind]
  if (hosted) {
    for (let up = parent, depth = 0; up && depth < 4; up = up.parent, depth++) {
      if (hosted.test(nameOfType(up.type) ?? '')) {
        const host = sources.get(up)
        if (host)
          host.inner = source
        return
      }
    }
  }
  sources.set(instance, source)
  const entry = add(source, adapter, ctx as object)
  adapter.prepare?.(source)
  onBeforeUnmount(() => retire(entry))
}

function onItem(rootContext: unknown, props: unknown, element: unknown, part?: string) {
  const set = rootContext ? itemSets.get(rootContext as object) : undefined
  const instance = vdomInstance()
  if (!set || !instance)
    return
  // The instance stands in for a part whose element ref isn't bound, by the element it rendered.
  const item = { props, element, part, instance }
  set.add(item)
  onBeforeUnmount(() => set.delete(item))
}

let installs = 0

/** The shadow roots the bridge's components live in, searched for native fields too. */
const shadows = new Set<ShadowRoot>()
let shadowAdded: ((root: ShadowRoot) => void) | undefined

/** Starts hearing components as they're made. */
export function install() {
  if (typeof document === 'undefined')
    return
  installs++
  agentRegistrar.root = onRoot
  agentRegistrar.item = onItem
  agentRegistrar.hiding = noteHidden
  noteHidden()
}

// What the app hid from screen readers itself, on the page and in the shadow roots its components live in.
function noteHidden() {
  noteAuthorHidden(document)
  shadows.forEach(root => noteAuthorHidden(root))
}

/** Stops hearing components once every bridge is gone, and forgets them. */
export function uninstall() {
  if (installs === 0 || --installs > 0)
    return
  agentRegistrar.root = undefined
  agentRegistrar.item = undefined
  agentRegistrar.hiding = undefined
  // Portals stay known: each leaves the set when it unmounts, and a bridge made later still places their content.
  // A component still on the page retires into nothing once the bridge is gone.
  for (const entry of [...entries.values()]) {
    entry.alive = false
    entry.stop?.()
  }
  entries.clear()
  radioGroups.clear()
  shadows.clear()
  retired.clear()
  offPage.clear()
  listeners.clear()
  stopInput?.()
}

// Native fields and buttons on the page that no registered component owns.
const NATIVE = 'input, textarea, select, button'

function nativeKind(el: HTMLElement) {
  if (el.localName === 'button')
    return 'button'
  if (el.localName === 'select')
    return 'select'
  if (el.localName === 'textarea')
    return 'input'
  const type = (el as HTMLInputElement).type
  if (type === 'hidden' || type === 'file' || type === 'image')
    return undefined
  if (type === 'checkbox')
    return 'checkbox'
  if (type === 'radio')
    return 'radio'
  if (type === 'submit' || type === 'button' || type === 'reset')
    return 'button'
  return 'input'
}

// Native radio groups share a tree, form owner and nonempty name.
const radioNodeIds = new WeakMap<Node, number>()
let radioNodeCount = 0
function radioNodeId(node: Node) {
  let id = radioNodeIds.get(node)
  if (id === undefined)
    radioNodeIds.set(node, id = ++radioNodeCount)
  return id
}

function radioKey(radio: HTMLInputElement) {
  if (!radio.name)
    return `radio:${radioNodeId(radio)}`
  const formId = radio.form ? radioNodeId(radio.form) : ''
  return `${radioNodeId(radio.getRootNode())}|${formId}|${radio.name}`
}

/** Brings the native entries up to date with the page and retires the ones that left. */
export function scanNative(live: Entry[]) {
  const owned: HTMLElement[] = []
  const popups: HTMLElement[] = []
  for (const entry of live) {
    if (entry.source.native || entry.source.radios)
      continue
    try {
      owned.push(...entry.adapter.owns(entry.source))
      const content = entry.adapter.content?.(entry.source)
      if (content)
        popups.push(content)
    }
    catch {}
  }
  const found = new Set<Entry>()
  const groups = new Map<string, HTMLInputElement[]>()
  // An app mounted in a shadow root keeps its fields there, out of the document's reach.
  for (const el of [...owned, ...popups]) {
    const root = el.getRootNode()
    if (root !== document && 'host' in root && !shadows.has(root as ShadowRoot)) {
      shadows.add(root as ShadowRoot)
      shadowAdded?.(root as ShadowRoot)
    }
  }
  const fields = [document, ...[...shadows].filter(root => root.host.isConnected)].flatMap(root => [...root.querySelectorAll<HTMLElement>(NATIVE)])
  for (const el of fields) {
    // A widget role says it's a component's part, like a switch or a tab, which no native action drives.
    const role = el.getAttribute('role')
    if (el.getAttribute('aria-hidden') === 'true' || (role && role !== 'button') || owned.some(own => own.contains(el)))
      continue
    const kind = nativeKind(el)
    if (!kind || (kind === 'button' && popups.some(popup => popup.contains(el))))
      continue
    if (kind === 'radio') {
      const radio = el as HTMLInputElement
      const name = radioKey(radio)
      groups.set(name, [...(groups.get(name) ?? []), radio])
      continue
    }
    let entry = bySource.get(el)
    if (!entry?.alive || entry.source.native !== el) {
      entry = add({ kind, ctx: el, props: {}, items: new Set(), native: el }, native[kind]!, el)
    }
    else if (entry.source.kind !== kind) {
      entry.source.kind = kind
      entry.adapter = native[kind]!
      entry.seen = undefined
    }
    found.add(entry)
  }
  for (const [name, radios] of groups) {
    let entry = radioGroups.get(name)
    if (!entry || !entry.alive) {
      entry = add({ kind: 'radio', ctx: radios[0], props: {}, items: new Set(), radios }, native.radio, radios[0])
      radioGroups.set(name, entry)
    }
    entry.source.radios = radios
    found.add(entry)
  }
  for (const entry of entries.values()) {
    if ((entry.source.native || entry.source.radios) && !found.has(entry)) {
      retire(entry)
      if (entry.source.radios)
        radioGroups.forEach((group, name) => group === entry && radioGroups.delete(name))
    }
  }
}

export { isShown }

// Changes, for `subscribe`: watchers on each registered component's state,
// made only while something listens.

/** Runs `call` as the agent, so the changes it makes report the source `"agent"`. */
export function asAgent<T>(call: () => T): T {
  acting++
  try {
    return call()
  }
  finally {
    acting--
  }
}

/** Marks the time while an agent's step waits on what it changed, so a parent's late update is still the agent's. */
export const agentWindow = { open: false, action: '' }

function sourceNow(): { source: ChangeSource, reason: string } {
  if (acting > 0 || agentWindow.open)
    return { source: 'agent', reason: agentWindow.action || 'agent' }
  if (lastInput && performance.now() - lastInput.at < 1000)
    return { source: lastInput.source, reason: 'interaction' }
  return { source: 'programmatic', reason: 'programmatic' }
}

/** The component's elements now, and the element around it, for the marks that decide what an agent may hear. */
function markedBy(entry: Entry) {
  const elements: Element[] = partsOf(entry).map(part => part.el)
  const anchor = entry.source.instance?.vnode.el as Node | null | undefined
  const around = anchor && (anchor.nodeType === 1 ? anchor as Element : anchor.parentElement)
  if (around)
    elements.push(around)
  return elements
}

/**
 * The one test of whether an agent may hear of a component, on every path: alive, nothing of it inside
 * `data-agent-hidden` or in content no portal claims, and some of it showing on the page.
 */
export function reachable(entry: Entry, elements: Element[]) {
  return entry.alive && elements.length > 0 && !isOffLimits(elements) && elements.some(el => isShown(el as HTMLElement))
}

function emit(entry: Entry, key: string, value: unknown, previous: unknown) {
  // Marks are read as the change happens: a component can change before any snapshot has named it.
  const elements = markedBy(entry)
  if (!reachable(entry, elements))
    return
  const secret = (entry.secret ||= privateBy(entry, elements))
  const { source, reason } = sourceNow()
  const change: ObservedChange = {
    ref: entry.ref,
    component: entry.adapter.component(entry.source),
    id: entry.id,
    key,
    value: secret ? '[redacted]' : scrub(entry, key, value),
    previous: secret ? '[redacted]' : scrub(entry, key, previous),
    reason,
    source,
  }
  if (entry.label)
    change.label = entry.label
  if (entry.row)
    change.row = entry.row
  listeners.forEach(listener => listener(change))
}

function observe(entry: Entry) {
  if (entry.stop || entry.source.native || entry.source.radios)
    return
  const scope = effectScope(true)
  scope.run(() => {
    for (const key of entry.adapter.keys) {
      watch(() => {
        try {
          return entry.adapter.state(entry.source)[key]
        }
        catch {
          return undefined
        }
      }, (value, previous) => emit(entry, key, value, previous), { flush: 'sync', deep: true })
    }
  })
  entry.stop = () => scope.stop()
}

// What each native field held before its next change, so the first change it reports has its `previous`.
const baselines = new WeakMap<Element, { kind: string, value: unknown }>()

function baseline(el: Element) {
  const kind = nativeKind(el as HTMLElement)
  if (!kind || kind === 'button')
    return
  if (kind === 'radio') {
    baselines.set(el, { kind, value: (el as HTMLInputElement).checked })
    return
  }
  try {
    const adapter = native[kind]!
    const value = adapter.state({ kind, ctx: el, props: {}, items: new Set(), native: el as HTMLElement })[adapter.keys[0]!]
    baselines.set(el, { kind, value })
  }
  catch {}
}

function baselineAll(root: Node) {
  if (root instanceof Element && root.matches(NATIVE))
    baseline(root)
  if (root instanceof Element || (typeof ShadowRoot !== 'undefined' && root instanceof ShadowRoot))
    (root as ParentNode).querySelectorAll(NATIVE).forEach(baseline)
}

function observeNative() {
  const read = (entry: Entry) => {
    const state = entry.adapter.state(entry.source)
    const key = entry.adapter.keys[0]
    return key ? { key, value: state[key] } : undefined
  }
  // A radio may have moved to a different tree or form, or changed its name, since the scan.
  const lookup = (target: HTMLElement) => {
    if ((target as HTMLInputElement).type === 'radio' && target.localName === 'input') {
      const group = radioGroups.get(radioKey(target as HTMLInputElement))
      return group?.source.radios?.includes(target as HTMLInputElement) ? group : undefined
    }
    const entry = bySource.get(target)
    return entry?.source.kind === nativeKind(target) ? entry : undefined
  }
  const onInput = (event: Event) => {
    // Inside a shadow root the event reads as its host's, so the field is the first on its path.
    const target = (event.composedPath?.()[0] ?? event.target) as HTMLElement
    let entry = lookup(target)
    // A field the bridge hasn't scanned yet is found now, so its first change is heard.
    if ((!entry || !entry.alive) && target.matches?.(NATIVE)) {
      scanNative([...entries.values()].filter(entry => entry.alive))
      entry = lookup(target)
    }
    if (!entry?.alive)
      return
    const now = read(entry)
    if (!now)
      return
    const radios = entry.source.radios
    const kind = entry.source.kind
    const previousBaseline = (el: Element) => {
      const prior = baselines.get(el)
      return prior?.kind === kind ? prior : undefined
    }
    const prior = previousBaseline(target)
    const before = radios
      ? radios.find(radio => previousBaseline(radio)?.value === true)?.value ?? null
      : prior?.value
    if (!prior || JSON.stringify(now.value) !== JSON.stringify(before)) {
      if (radios)
        radios.forEach(radio => baselines.set(radio, { kind, value: radio.checked }))
      else
        baselines.set(target, { kind, value: now.value })
      emit(entry, now.key, now.value, before ?? null)
    }
  }
  const onPointer = (event: PointerEvent) => {
    lastInput = { source: (event.pointerType || 'mouse') as ChangeSource, at: performance.now() }
  }
  const onKey = () => {
    lastInput = { source: 'keyboard', at: performance.now() }
  }
  const remembering = (event: Event) => {
    const target = (event.composedPath?.()[0] ?? event.target) as Element
    // What it holds when a person comes to it, which the app can have changed since it was first seen.
    if (target.matches?.(NATIVE))
      baseline(target)
  }
  // Fields on the page now and the ones added later start from what they hold.
  baselineAll(document.documentElement)
  const added = typeof MutationObserver === 'undefined'
    ? undefined
    : new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(baselineAll)))
  added?.observe(document.documentElement, { childList: true, subtree: true })
  shadowAdded = (root) => {
    baselineAll(root)
    added?.observe(root, { childList: true, subtree: true })
  }
  shadows.forEach(shadowAdded)
  document.addEventListener('focusin', remembering, true)
  document.addEventListener('input', onInput, true)
  document.addEventListener('change', onInput, true)
  document.addEventListener('pointerdown', onPointer, true)
  document.addEventListener('keydown', onKey, true)
  stopInput = () => {
    added?.disconnect()
    shadowAdded = undefined
    document.removeEventListener('focusin', remembering, true)
    document.removeEventListener('input', onInput, true)
    document.removeEventListener('change', onInput, true)
    document.removeEventListener('pointerdown', onPointer, true)
    document.removeEventListener('keydown', onKey, true)
    stopInput = undefined
  }
}

/** Calls `listener` with every change until the returned function runs. */
export function listen(listener: Listener) {
  listeners.add(listener)
  if (listeners.size === 1) {
    entries.forEach(observe)
    if (typeof document !== 'undefined' && !stopInput)
      observeNative()
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      entries.forEach((entry) => {
        entry.stop?.()
        entry.stop = undefined
      })
      stopInput?.()
    }
  }
}
