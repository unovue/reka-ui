import { isClient } from '@vueuse/shared'
import { shallowReactive, toRaw } from 'vue'

/**
 * Centralized DismissableLayer stack manager (transport only).
 *
 * Two separate registries model two populations with different lifetimes:
 * - `layers` — the ordered participation stack, driven by each layer's
 *   presence-based membership watch. Sole source for Escape routing, indexing,
 *   and pointer-events accounting.
 * - `outsideSubscribers` — pointer/focus dispatch targets, driven by each
 *   composable's `watchEffect(enabled)` (setup lifetime for DismissableLayer,
 *   `isEditing` lifetime for Editable). Never affect Escape/index accounting.
 *
 * The manager owns exactly one shared listener of each kind (installed lazily,
 * torn down when its driving registry empties), the per-event layer snapshot,
 * arming, and the touch-click deferral. It does NOT re-implement dismissal
 * logic — each composable ports its `handlePointerDown`/`handleFocus` body into
 * a subscriber closure invoked here with a `DispatchContext`.
 */

export interface StackLayer {
  element: () => HTMLElement | null | undefined
  isPresent: () => boolean
  disableOutsidePointerEvents: () => boolean
  onEscapeKeyDown?: (event: KeyboardEvent) => void
}

export interface DispatchContext {
  /** The document the event was dispatched in. Subscribers of another document ignore it. */
  document: Document
  /** Composed (shadow-safe) event target, captured synchronously before any await. */
  target: EventTarget | null
  /** One hoisted `layerElements()` snapshot per event ([0] = bottom, last = top). */
  nodeList: Element[]
  /** O(1) stack index of a layer element within `nodeList` (-1 if absent). */
  layerIndex: (el: Element) => number
  branches: HTMLElement[]
  /** Touch: defer this subscriber's dispatch to the next `click` (replaces = re-arm). */
  deferTouch: (sub: OutsideSubscriber, dispatch: () => void) => void
  /** Touch: cancel a pending deferred dispatch for this subscriber. */
  cancelTouch: (sub: OutsideSubscriber) => void
}

export interface OutsideSubscriber {
  /**
   * false until a macrotask after registration (mount-via-pointerdown guard).
   * POINTER PATH ONLY — the focus path has no arming today (`utils.ts` attaches
   * `focusin` synchronously at L182), so `handleFocus` must NOT check `armed`.
   */
  armed: boolean
  isPointerInside: boolean
  handlePointerDown?: (event: PointerEvent, ctx: DispatchContext) => void
  handleFocus?: (event: FocusEvent, ctx: DispatchContext) => void
}

/** Ordered: [0] = bottom, last = top. `shallowReactive` so consumer computeds track membership. */
export const layers = shallowReactive<StackLayer[]>([])
export const outsideSubscribers = shallowReactive<OutsideSubscriber[]>([])
export const branches = shallowReactive<HTMLElement[]>([])

// --- shared listener bookkeeping ---
let outsideListenersInstalled = false
let keydownListenerInstalled = false
let touchClickInstalled = false
/** The deferred touch presses, with the document each one started in. */
const pendingTouch = new Map<OutsideSubscriber, { document: Document, dispatch: () => void }>()
const armingTimers = new Set<number>()
/** Documents other than the top-level one (iframes), with their attach count. */
const foreignDocuments = new Map<Document, number>()

/**
 * The layers that took outside pointer events when each `pointerdown` started
 * (in the capture phase): the top layer that disables them and every layer
 * above it, or all of them when none does. Recorded before a handler on the
 * target could open another layer (#2741), and by identity, so a touch press
 * handled on its later `click` keeps the eligibility it had at `pointerdown`
 * even if a layer below leaves the stack in between.
 */
const eligibleLayersAtPointerDown = new WeakMap<Event, ReadonlySet<StackLayer>>()
function handlePointerDownCapture(event: Event) {
  const eventDocument = event.currentTarget as Document
  eligibleLayersAtPointerDown.set(event, new Set(layers.slice(Math.max(highestDisabledIndex(eventDocument), 0))))
}
/**
 * Whether `layer` took outside pointer events when `event` started; the live
 * stack's answer for an event that started before any layer listened. @internal
 */
export function isPointerEventsEnabledAt(layer: StackLayer, event: Event): boolean {
  const eligible = eligibleLayersAtPointerDown.get(event)
  if (eligible)
    return eligible.has(layer)
  return layers.indexOf(layer) >= highestDisabledIndex(layerDocument(layer))
}

function installOutsideListeners() {
  if (outsideListenersInstalled || !isClient)
    return
  outsideListenersInstalled = true
  document.addEventListener('pointerdown', handlePointerDownCapture, true)
  document.addEventListener('pointerdown', handlePointerDown)
  document.addEventListener('focusin', handleFocusIn)
}
function teardownOutsideListeners() {
  if (!outsideListenersInstalled)
    return
  outsideListenersInstalled = false
  document.removeEventListener('pointerdown', handlePointerDownCapture, true)
  document.removeEventListener('pointerdown', handlePointerDown)
  document.removeEventListener('focusin', handleFocusIn)
  removeTouchClick()
}
function installKeydownListener() {
  if (keydownListenerInstalled || !isClient)
    return
  keydownListenerInstalled = true
  window.addEventListener('keydown', handleKeyDown)
}
function teardownKeydownListener() {
  if (!keydownListenerInstalled)
    return
  keydownListenerInstalled = false
  window.removeEventListener('keydown', handleKeyDown)
}

// --- touch-click deferral (one shared listener while the map is non-empty) ---
function ensureTouchClick() {
  if (touchClickInstalled || !isClient)
    return
  touchClickInstalled = true
  document.addEventListener('click', handleTouchClick)
  for (const doc of foreignDocuments.keys())
    doc.addEventListener('click', handleTouchClick)
}
function removeTouchClick() {
  if (!touchClickInstalled)
    return
  touchClickInstalled = false
  document.removeEventListener('click', handleTouchClick)
  for (const doc of foreignDocuments.keys())
    doc.removeEventListener('click', handleTouchClick)
}
function handleTouchClick(event: Event) {
  // A click in one document doesn't complete a press that started in another.
  const entries = [...pendingTouch].filter(([, pending]) => pending.document === event.currentTarget)
  for (const [sub] of entries)
    cancelTouch(sub)
  for (const [sub, { dispatch }] of entries) {
    if (!outsideSubscribers.includes(sub))
      continue
    dispatch()
  }
}
function deferTouch(sub: OutsideSubscriber, eventDocument: Document, dispatch: () => void) {
  pendingTouch.set(sub, { document: eventDocument, dispatch }) // replace = re-arm
  ensureTouchClick()
}
function cancelTouch(sub: OutsideSubscriber) {
  pendingTouch.delete(sub)
  if (pendingTouch.size === 0)
    removeTouchClick()
}

// --- dispatch ---
function buildContext(event: Event): DispatchContext {
  const eventDocument = event.currentTarget as Document
  const target = (event.composedPath?.()[0] ?? event.target) as EventTarget | null
  const nodeList = layerElements()
  const indexMap = new Map<Element, number>()
  nodeList.forEach((el, i) => indexMap.set(el, i))
  return {
    document: eventDocument,
    target,
    nodeList,
    layerIndex: el => indexMap.get(el) ?? -1,
    branches,
    deferTouch: (sub, dispatch) => deferTouch(sub, eventDocument, dispatch),
    cancelTouch,
  }
}

function handlePointerDown(event: PointerEvent) {
  const ctx = buildContext(event)
  // Snapshot: a dispatch may unregister subscribers mid-iteration. The liveness
  // guard skips a subscriber synchronously unregistered by an earlier dispatch
  // (matches the DOM `removed` semantics).
  for (const sub of [...outsideSubscribers]) {
    if (!outsideSubscribers.includes(sub))
      continue
    sub.handlePointerDown?.(event, ctx)
  }
}

function handleFocusIn(event: FocusEvent) {
  const ctx = buildContext(event)
  for (const sub of [...outsideSubscribers]) {
    if (!outsideSubscribers.includes(sub))
      continue
    sub.handleFocus?.(event, ctx)
  }
}

function handleKeyDown(event: KeyboardEvent) {
  if (event.key !== 'Escape')
    return
  // Top present layer of the window that received the key: Escape never crosses a
  // frame boundary, so a layer in another document is neither closed nor in the way.
  const eventDocument = (event.currentTarget as Window).document
  const top = [...layers].reverse().find(layer => layer.isPresent() && layerDocument(layer) === eventDocument)
  top?.onEscapeKeyDown?.(event)
}

// --- registration ---
// An unmounting layer unregisters inside its parent's render. A reactive read
// there would make that render depend on the list it is about to change, and so
// run a second time, which cuts off the parent's list moves (#613).
function removeFrom<T>(list: T[], item: T): boolean {
  const i = toRaw(list).indexOf(item)
  if (i !== -1)
    list.splice(i, 1)
  return toRaw(list).length === 0
}

export function registerStackLayer(layer: StackLayer): () => void {
  layers.push(layer)
  installKeydownListener()
  return () => {
    if (removeFrom(layers, layer))
      teardownKeydownListener()
  }
}

export function registerOutsideSubscriber(sub: OutsideSubscriber): () => void {
  outsideSubscribers.push(sub)
  // Arm a macrotask later: the shared listener is already live, so if this layer
  // mounted *via* a pointerdown, an unarmed handle ignores that same event.
  sub.armed = false
  let timer: number | undefined
  if (isClient) {
    timer = window.setTimeout(() => {
      sub.armed = true
      if (timer !== undefined)
        armingTimers.delete(timer)
    }, 0)
    armingTimers.add(timer)
  }
  installOutsideListeners()
  return () => {
    if (timer !== undefined) {
      window.clearTimeout(timer)
      armingTimers.delete(timer)
    }
    const isEmpty = removeFrom(outsideSubscribers, sub)
    cancelTouch(sub)
    if (isEmpty)
      teardownOutsideListeners()
  }
}

export function registerBranch(el: HTMLElement): () => void {
  branches.push(el)
  return () => {
    removeFrom(branches, el)
  }
}

// --- foreign documents (iframes) ---
// The shared listeners above live on the top-level `document` / `window`. Events
// never cross a frame boundary, so a layer rendered inside an iframe attaches
// its own document here for as long as it listens. Reference-counted per
// document: one listener of each kind, however many layers share the frame.

function addForeignListeners(doc: Document) {
  doc.addEventListener('pointerdown', handlePointerDownCapture, true)
  doc.addEventListener('pointerdown', handlePointerDown)
  doc.addEventListener('focusin', handleFocusIn)
  doc.defaultView?.addEventListener('keydown', handleKeyDown)
  if (touchClickInstalled)
    doc.addEventListener('click', handleTouchClick)
}
function removeForeignListeners(doc: Document) {
  doc.removeEventListener('pointerdown', handlePointerDownCapture, true)
  doc.removeEventListener('pointerdown', handlePointerDown)
  doc.removeEventListener('focusin', handleFocusIn)
  doc.defaultView?.removeEventListener('keydown', handleKeyDown)
  doc.removeEventListener('click', handleTouchClick)
}

/** Attach the shared listeners to `doc` when it is not the top-level document; returns the detach. */
export function attachDocument(doc: Document): () => void {
  if (!isClient || doc === document)
    return () => {}
  const count = foreignDocuments.get(doc) ?? 0
  foreignDocuments.set(doc, count + 1)
  if (count === 0)
    addForeignListeners(doc)
  let detached = false
  return () => {
    if (detached)
      return
    detached = true
    const remaining = (foreignDocuments.get(doc) ?? 1) - 1
    if (remaining > 0) {
      foreignDocuments.set(doc, remaining)
      return
    }
    foreignDocuments.delete(doc)
    removeForeignListeners(doc)
  }
}

// --- queries ---
/** The document a layer is rendered in, the top-level one until its element is known. */
export function layerDocument(layer: StackLayer): Document | undefined {
  return layer.element()?.ownerDocument ?? globalThis.document
}
export function indexOfLayer(layer: StackLayer): number {
  return layers.indexOf(layer)
}
/**
 * Elements of the present layers in stack order ([0] = bottom, last = top).
 * Read from the registry rather than a document-wide
 * `querySelectorAll('[data-dismissable-layer]')`, which cannot see layers
 * rendered inside shadow roots (they would all index `-1`). Registration order
 * is stack order — the same order Escape routing and pointer-events use.
 */
export function layerElements(): HTMLElement[] {
  const elements: HTMLElement[] = []
  for (const layer of layers) {
    const element = layer.element()
    if (element)
      elements.push(element)
  }
  return elements
}
export function isTopLayer(layer: StackLayer): boolean {
  return layers.length > 0 && layers.at(-1) === layer
}
/**
 * Highest stack index among the layers of `ownerDocument` that disable outside pointer
 * events (-1 if none). A modal layer only blocks the document it is rendered in.
 */
export function highestDisabledIndex(ownerDocument: Document | undefined): number {
  let index = -1
  for (let i = 0; i < layers.length; i++) {
    if (layers[i].disableOutsidePointerEvents() && layerDocument(layers[i]) === ownerDocument)
      index = i
  }
  return index
}

/** Test-only: clear ALL manager state and shared listeners. */
export function resetLayerStack(): void {
  for (const timer of armingTimers)
    window.clearTimeout(timer)
  armingTimers.clear()
  layers.splice(0)
  outsideSubscribers.splice(0)
  branches.splice(0)
  pendingTouch.clear()
  teardownOutsideListeners() // also removes the touch-click listener
  teardownKeydownListener()
  for (const doc of foreignDocuments.keys())
    removeForeignListeners(doc)
  foreignDocuments.clear()
}
