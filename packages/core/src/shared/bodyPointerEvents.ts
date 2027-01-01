// `useBodyScrollLock` and every `DismissableLayer` with
// `disableOutsidePointerEvents` lock `body.style.pointerEvents` through this
// shared, ref-counted owner, in whatever order they come and go (#2784, #2867).
//
// An owner can instead ask for the outside-pointer guard (`ConfigProvider`'s
// `bodyPointerEvents: false`): capture listeners on the window that keep pointer
// events away from the page. `pointer-events` is inherited, so writing it on the
// body restyles every element of the document on each lock and release (#3734).
interface BodyPointerEventsLock {
  /** Each owner, with whether it locks through the body style (`true`) or the guard. */
  owners: Map<unknown, boolean>
  original?: { value: string, priority: string }
}

const locks = new WeakMap<Document, BodyPointerEventsLock>()

// Under `body { pointer-events: none }` pointer and touch input on the page lands on
// the root element instead. The guard sends a copy there, so listeners on the document
// (`DismissableLayer`'s outside presses, Select's drag-to-select, the iOS scroll lock)
// see what they see with the body style. A copy's `preventDefault()` carries over.
const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel']
const RETARGETED_EVENTS = new Set(['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'auxclick', 'contextmenu', ...TOUCH_EVENTS])
// Kept from the page without a copy: crossing into the root carries no meaning.
const STOPPED_EVENTS = ['pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave']
// Default actions to cancel: focusing or selecting outside, and activating links and controls.
const PREVENTED_EVENTS = new Set(['mousedown', 'click', 'auxclick', 'dblclick'])
// The events that end a press. A press can also end unseen (released outside the
// window), which a move with no button held shows.
const PRESS_END_EVENTS = new Set(['click', 'auxclick', 'pointercancel'])
const PRESS_EVENTS = new Set([...PRESS_END_EVENTS, 'pointerup', 'mousedown', 'mouseup', 'contextmenu'])

/**
 * Whether the node an event comes from would still get pointer events with
 * `pointer-events: none` on the body: the nearest inline `pointer-events` value
 * up to the body decides, as with the inherited style. Layers set theirs inline
 * (`auto`, or `none` under a higher blocking layer). Walks the composed path, so
 * open shadow roots and slots are crossed.
 */
function acceptsPointerEvents(event: Event, doc: Document) {
  for (const node of event.composedPath()) {
    if (node === doc.body)
      return false
    const value = (node as HTMLElement).style?.pointerEvents
    if (value === 'none')
      return false
    if (value && value !== 'inherit' && value !== 'unset')
      return true
  }
  // Outside the body: the root element, or the document itself.
  return true
}

function copyOf(event: Event) {
  if (TOUCH_EVENTS.includes(event.type)) {
    const touchEvent = event as TouchEvent
    const TouchEventCtor = event.constructor as typeof TouchEvent
    return new TouchEventCtor(event.type, {
      bubbles: event.bubbles,
      cancelable: event.cancelable,
      composed: event.composed,
      altKey: touchEvent.altKey,
      ctrlKey: touchEvent.ctrlKey,
      metaKey: touchEvent.metaKey,
      shiftKey: touchEvent.shiftKey,
      // WebKit's TouchList is array-like and may have no iterator.
      touches: Array.from(touchEvent.touches),
      targetTouches: Array.from(touchEvent.targetTouches),
      changedTouches: Array.from(touchEvent.changedTouches),
    })
  }
  const EventCtor = event.constructor as typeof Event
  return new EventCtor(event.type, event)
}

interface Guard {
  /** Whether a lock still asks for the guard. */
  wanted: boolean
  /** Whether a press that started on the page while guarded is still in flight. */
  pressing: boolean
  awaitingContextClick: boolean
  remove: () => void
}

const guards = new WeakMap<Document, Guard>()

// A blocked press can dismiss the layer on pointerdown. Keep that press's
// release and click away from the page even if the target becomes eligible.
// A context menu ends the press for hover purposes, but some browsers still
// send an auxclick afterwards. Suppress that click, or reset on the next press.
function setGuard(doc: Document, wanted: boolean) {
  let guard = guards.get(doc)
  if (guard) {
    guard.wanted = wanted
    if (!wanted && !guard.pressing && !guard.awaitingContextClick)
      guard.remove()
    return
  }
  const win = doc.defaultView
  if (!wanted || !win)
    return

  const types = [...RETARGETED_EVENTS, ...STOPPED_EVENTS]
  let touchStart: { identifier: number, x: number, y: number } | undefined
  let touchMovePrevented = false
  const handle = (event: Event) => {
    const current = guard!
    // Keyboard and programmatic activation, and the copies sent to the root,
    // are not pointer input: the body style lets them through too.
    if (!event.isTrusted || (event.type === 'click' && (event as MouseEvent).detail === 0))
      return
    if (event.type === 'pointerdown' || (event.type === 'pointermove' && (event as PointerEvent).buttons === 0)) {
      current.pressing = false
      if (event.type === 'pointerdown')
        current.awaitingContextClick = false
      if (!current.wanted && !current.awaitingContextClick) {
        current.remove()
        return
      }
    }
    const continuation = current.pressing && PRESS_EVENTS.has(event.type)
    const contextClick = current.awaitingContextClick && PRESS_END_EVENTS.has(event.type)
    if (!current.wanted && !current.pressing && !contextClick)
      return

    let touchPressEnded = false
    if (continuation || contextClick || !acceptsPointerEvents(event, doc)) {
      if (event.type === 'pointerdown')
        current.pressing = true
      event.stopImmediatePropagation()
      if (RETARGETED_EVENTS.has(event.type)) {
        const copy = copyOf(event)
        doc.documentElement.dispatchEvent(copy)
        if (copy.defaultPrevented && event.cancelable)
          event.preventDefault()
      }
      if (PREVENTED_EVENTS.has(event.type) && event.cancelable)
        event.preventDefault()

      if (TOUCH_EVENTS.includes(event.type)) {
        const { touches } = event as TouchEvent
        const touch = touches[0]
        if (event.type === 'touchstart') {
          touchMovePrevented = false
          touchStart = touches.length === 1
            ? { identifier: touch.identifier, x: touch.clientX, y: touch.clientY }
            : undefined
        }
        else if (event.type === 'touchmove' && touches.length === 1) {
          // Retargeting alone cannot stop native scrolling of the original target.
          // Allow subpixel touch noise so WebKit still generates a tap's click.
          if (!touchStart || touch.identifier !== touchStart.identifier
            || Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) > 0.01) {
            touchStart = undefined
            if (event.cancelable)
              event.preventDefault()
            touchMovePrevented ||= event.defaultPrevented
          }
        }
        else {
          touchStart = undefined
          // A cancelled move suppresses the compatibility click.
          touchPressEnded = event.type === 'touchcancel'
            || (event.type === 'touchend' && touches.length === 0 && touchMovePrevented)
        }
      }
    }
    if (event.type === 'contextmenu' && current.pressing) {
      current.pressing = false
      current.awaitingContextClick = true
    }
    if (touchPressEnded || PRESS_END_EVENTS.has(event.type)) {
      current.pressing = false
      current.awaitingContextClick = false
      if (!current.wanted)
        current.remove()
    }
  }
  guard = {
    wanted,
    pressing: false,
    awaitingContextClick: false,
    remove: () => {
      types.forEach(type => win.removeEventListener(type, handle, { capture: true }))
      guards.delete(doc)
    },
  }
  guards.set(doc, guard)
  types.forEach(type => win.addEventListener(type, handle, { capture: true, passive: false }))
}

function apply(doc: Document, lock: BodyPointerEventsLock) {
  const owners = [...lock.owners.values()]
  // Written only on change: a guard-only lock must not touch the body's style.
  const styled = owners.includes(true)
  const { style } = doc.body
  if (styled && !lock.original) {
    lock.original = {
      value: style.getPropertyValue('pointer-events'),
      priority: style.getPropertyPriority('pointer-events'),
    }
    style.setProperty('pointer-events', 'none')
  }
  else if (!styled && lock.original) {
    style.setProperty('pointer-events', lock.original.value, lock.original.priority)
    lock.original = undefined
  }
  setGuard(doc, owners.includes(false))
}

/**
 * Adds `owner` to the body `pointer-events` lock of `doc` and sets it to `none`.
 * The first styled owner saves the body's current inline declaration.
 * With `useBodyStyle: false` the owner blocks outside pointer events with the
 * guard instead, leaving the body's style alone.
 */
export function acquireBodyPointerEvents(doc: Document, owner: unknown, useBodyStyle = true) {
  let lock = locks.get(doc)
  if (!lock) {
    lock = { owners: new Map() }
    locks.set(doc, lock)
  }
  lock.owners.set(owner, useBodyStyle)
  apply(doc, lock)
}

/**
 * Removes `owner` from the lock of `doc`; the last styled owner out restores
 * the saved declaration. Releasing an owner that never acquired is a no-op.
 */
export function releaseBodyPointerEvents(doc: Document, owner: unknown) {
  const lock = locks.get(doc)
  if (!lock?.owners.delete(owner))
    return
  apply(doc, lock)
  if (lock.owners.size === 0)
    locks.delete(doc)
}
